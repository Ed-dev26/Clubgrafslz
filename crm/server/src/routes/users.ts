import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma, User } from '@prisma/client';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { hashPassword } from '../lib/password.js';
import { ROLE_LABEL } from '../lib/permissions.js';
import { requirePermission, SESSION_COOKIE, SESSION_IDLE_MINUTES } from '../auth.js';

const ROLES = ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO', 'PRODUCAO'] as const;
type Tx = Prisma.TransactionClient;

/** Senha provisória legível (sem 0/O, 1/l). O usuário troca no primeiro acesso. */
function tempPassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += chars[randomInt(chars.length)];
  return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8) + randomInt(10);
}

const liveSession = () => ({ expiresAt: { gt: new Date() }, lastSeenAt: { gt: new Date(Date.now() - SESSION_IDLE_MINUTES * 60_000) } });

const publicUser = (u: User, extra: { sessions?: number; lastLoginIp?: string | null } = {}) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, roleLabel: ROLE_LABEL[u.role], active: u.active,
  lastLoginAt: u.lastLoginAt, lastLoginIp: extra.lastLoginIp ?? null, mustChangePassword: u.mustChangePassword,
  locked: !!u.lockedUntil && u.lockedUntil > new Date(), sessions: extra.sessions ?? 0, createdAt: u.createdAt,
});

/**
 * Trava a mudança de administradores: duas pessoas não conseguem, ao mesmo tempo,
 * tirar os dois últimos administradores (cada uma achando que sobrou o outro).
 */
async function assertAnotherAdmin(tx: Tx, excludeId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('crm:admins'))`;
  const admins = await tx.user.count({ where: { role: 'ADMIN', active: true, id: { not: excludeId } } });
  if (admins === 0) throw new AppError(409, 'O sistema precisa ter pelo menos um administrador ativo.');
}

const isSelf = (req: FastifyRequest, id: string) => req.user!.id === id;
const idParam = z.object({ id: z.string().uuid('Usuário não encontrado.') });
const nameSchema = z.string().trim().min(2, 'Escreva o nome da pessoa.').max(100, 'Nome muito longo.');
const emailSchema = z.string().trim().toLowerCase().max(160, 'E-mail muito longo.').email('E-mail inválido.');

async function emailTaken(email: string, exceptId?: string) {
  const u = await prisma.user.findUnique({ where: { email } });
  if (u && u.id !== exceptId) throw new AppError(409, 'Já existe um usuário com esse e-mail.');
}

export async function userRoutes(app: FastifyInstance) {
  const guard = { preHandler: requirePermission('usuarios:gerenciar') };

  app.get('/api/users', guard, async () => {
    const [users, sessions, logins] = await Promise.all([
      prisma.user.findMany({ orderBy: { name: 'asc' } }),
      prisma.session.groupBy({ by: ['userId'], where: liveSession(), _count: { _all: true } }),
      // Último computador de onde cada pessoa entrou (vem da auditoria, que não pode ser alterada).
      prisma.auditLog.findMany({ where: { action: 'login', userId: { not: null } }, orderBy: { at: 'desc' }, distinct: ['userId'], select: { userId: true, ip: true } }),
    ]);
    const count = new Map(sessions.map((s) => [s.userId, s._count._all]));
    const ip = new Map(logins.map((l) => [l.userId, l.ip]));
    return users.map((u) => publicUser(u, { sessions: u.active ? count.get(u.id) ?? 0 : 0, lastLoginIp: ip.get(u.id) ?? null }));
  });

  app.post('/api/users', guard, async (req) => {
    const b = z.object({ name: nameSchema, email: emailSchema, role: z.enum(ROLES, 'Escolha o perfil.') }).parse(req.body);
    await emailTaken(b.email);
    const password = tempPassword();
    const passwordHash = await hashPassword(password);
    const u = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { ...b, passwordHash, mustChangePassword: true } });
      await audit(tx, req, 'usuario_criado', 'user', u.id, undefined, { name: u.name, email: u.email, role: u.role });
      return u;
    });
    return { user: publicUser(u), temporaryPassword: password };
  });

  app.patch('/api/users/:id', guard, async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({ name: nameSchema.optional(), email: emailSchema.optional(), role: z.enum(ROLES, 'Escolha o perfil.').optional(), active: z.boolean().optional() }).parse(req.body);
    const current = await prisma.user.findUnique({ where: { id } });
    if (!current) throw notFound('Usuário');
    const roleChange = b.role !== undefined && b.role !== current.role;
    const activeChange = b.active !== undefined && b.active !== current.active;
    if (roleChange && isSelf(req, id)) throw new AppError(409, 'Você não pode mudar o seu próprio perfil. Peça a outro administrador.');
    if (activeChange && isSelf(req, id)) throw new AppError(409, 'Você não pode desativar o seu próprio usuário.');
    if (b.email && b.email !== current.email) await emailTaken(b.email, id);

    return prisma.$transaction(async (tx) => {
      const losingAdmin = current.role === 'ADMIN' && ((roleChange && b.role !== 'ADMIN') || (activeChange && b.active === false));
      if (losingAdmin) await assertAnotherAdmin(tx, id);
      const before = await tx.user.findUniqueOrThrow({ where: { id } });
      const data = {
        ...(b.name !== undefined && { name: b.name }),
        ...(b.email !== undefined && { email: b.email }),
        ...(roleChange && { role: b.role }),
        ...(activeChange && { active: b.active }),
      };
      const u = await tx.user.update({ where: { id }, data });
      // Perfil trocado ou acesso desativado: a pessoa precisa entrar de novo com as novas permissões.
      if (roleChange || (activeChange && b.active === false)) await tx.session.deleteMany({ where: { userId: id } });
      const pick = (x: User) => ({ name: x.name, email: x.email, role: x.role, active: x.active });
      if (JSON.stringify(pick(before)) !== JSON.stringify(pick(u))) await audit(tx, req, 'usuario_alterado', 'user', id, pick(before), pick(u));
      return publicUser(u);
    });
  });

  app.post('/api/users/:id/reset-password', guard, async (req) => {
    const { id } = idParam.parse(req.params);
    if (isSelf(req, id)) throw new AppError(409, 'Para a sua própria senha, use "Trocar minha senha".');
    if (!(await prisma.user.findUnique({ where: { id } }))) throw notFound('Usuário');
    const password = tempPassword();
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null } });
      await tx.session.deleteMany({ where: { userId: id } });
      await audit(tx, req, 'senha_redefinida', 'user', id);
    });
    return { temporaryPassword: password };
  });

  app.post('/api/users/:id/unlock', guard, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => {
      // Só desbloqueia quem ainda está bloqueado (evita registro falso se o bloqueio já venceu).
      const r = await tx.user.updateMany({ where: { id, lockedUntil: { gt: new Date() } }, data: { lockedUntil: null, failedLogins: 0 } });
      if (!r.count) {
        if (!(await tx.user.findUnique({ where: { id } }))) throw notFound('Usuário');
        throw new AppError(409, 'Este usuário não está bloqueado.');
      }
      await audit(tx, req, 'usuario_desbloqueado', 'user', id);
      return publicUser(await tx.user.findUniqueOrThrow({ where: { id } }));
    });
  });

  app.post('/api/users/:id/logout-all', guard, async (req, reply) => {
    const { id } = idParam.parse(req.params);
    if (!(await prisma.user.findUnique({ where: { id } }))) throw notFound('Usuário');
    const n = await prisma.$transaction(async (tx) => {
      const live = await tx.session.count({ where: { userId: id, ...liveSession() } });
      await tx.session.deleteMany({ where: { userId: id } });
      await audit(tx, req, 'sessoes_encerradas', 'user', id, { sessions: live }, { sessions: 0 });
      return live;
    });
    const self = isSelf(req, id);
    if (self) reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { encerradas: n, self };
  });
}
