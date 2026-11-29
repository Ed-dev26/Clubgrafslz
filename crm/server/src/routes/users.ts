import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { hashPassword } from '../lib/password.js';
import { ROLE_LABEL } from '../lib/permissions.js';
import { requirePermission } from '../auth.js';

const ROLES = ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO', 'PRODUCAO'] as const;

/** Senha provisória legível (sem 0/O, 1/l). O usuário troca no primeiro acesso. */
function tempPassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += chars[randomInt(chars.length)];
  return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8) + randomInt(10);
}

const publicUser = (u: { id: string; name: string; email: string; role: (typeof ROLES)[number]; active: boolean; lastLoginAt: Date | null; mustChangePassword: boolean; lockedUntil: Date | null }) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, roleLabel: ROLE_LABEL[u.role], active: u.active,
  lastLoginAt: u.lastLoginAt, mustChangePassword: u.mustChangePassword, locked: !!u.lockedUntil && u.lockedUntil > new Date(),
});

async function assertAnotherAdmin(excludeId: string) {
  const admins = await prisma.user.count({ where: { role: 'ADMIN', active: true, id: { not: excludeId } } });
  if (admins === 0) throw new AppError(409, 'O sistema precisa ter pelo menos um administrador ativo.');
}

export async function userRoutes(app: FastifyInstance) {
  const guard = { preHandler: requirePermission('usuarios:gerenciar') };

  app.get('/api/users', guard, async () => (await prisma.user.findMany({ orderBy: { name: 'asc' } })).map(publicUser));

  app.post('/api/users', guard, async (req) => {
    const b = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email().max(160), role: z.enum(ROLES) }).parse(req.body);
    if (await prisma.user.findUnique({ where: { email: b.email } })) throw new AppError(409, 'Já existe um usuário com esse e-mail.');
    const password = tempPassword();
    const u = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { ...b, passwordHash: await hashPassword(password), mustChangePassword: true } });
      await audit(tx, req, 'usuario_criado', 'user', u.id, undefined, u);
      return u;
    });
    return { user: publicUser(u), temporaryPassword: password };
  });

  app.patch('/api/users/:id', guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ role: z.enum(ROLES).optional(), active: z.boolean().optional() }).parse(req.body);
    const before = await prisma.user.findUnique({ where: { id } });
    if (!before) throw notFound('Usuário');
    if (before.role === 'ADMIN' && (b.active === false || (b.role && b.role !== 'ADMIN'))) await assertAnotherAdmin(id);
    return prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id }, data: b });
      if (b.active === false || b.role) await tx.session.deleteMany({ where: { userId: id } });
      await audit(tx, req, 'usuario_alterado', 'user', id, before, u);
      return publicUser(u);
    });
  });

  app.post('/api/users/:id/reset-password', guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    if (!(await prisma.user.findUnique({ where: { id } }))) throw notFound('Usuário');
    const password = tempPassword();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLogins: 0, lockedUntil: null } });
      await tx.session.deleteMany({ where: { userId: id } });
      await audit(tx, req, 'senha_redefinida', 'user', id);
    });
    return { temporaryPassword: password };
  });
}
