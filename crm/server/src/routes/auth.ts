import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { newToken, sha256 } from '../lib/crypto.js';
import { hashPassword, passwordProblems, verifyPassword } from '../lib/password.js';
import { AppError } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { permissionsOf, ROLE_LABEL } from '../lib/permissions.js';
import { requireAuth, SESSION_COOKIE, SESSION_MAX_HOURS } from '../auth.js';
import { isProd } from '../env.js';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
// Hash fixo para gastar o mesmo tempo quando o e-mail não existe (não revela quais e-mails existem).
let dummyHash: Promise<string> | null = null;

export async function authRoutes(app: FastifyInstance) {
  app.post(
    '/api/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) }).parse(req.body);
      const user = await prisma.user.findUnique({ where: { email: body.email } });
      const generic = new AppError(401, 'E-mail ou senha incorretos.');

      if (!user) {
        dummyHash ??= hashPassword('senha-que-nao-existe-123');
        await verifyPassword(await dummyHash, body.password);
        await audit(prisma, req, 'login_falhou', 'user', null, undefined, { email: body.email });
        throw generic;
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        const min = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
        throw new AppError(423, `Muitas tentativas. Tente de novo em ${min} min.`);
      }

      const ok = await verifyPassword(user.passwordHash, body.password);
      if (!ok) {
        const failed = user.failedLogins + 1;
        const lock = failed >= MAX_ATTEMPTS;
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
        });
        await audit(prisma, req, lock ? 'usuario_bloqueado' : 'login_falhou', 'user', user.id);
        throw lock ? new AppError(423, `Muitas tentativas. Acesso bloqueado por ${LOCK_MINUTES} min.`) : generic;
      }
      // Só depois da senha certa: assim ninguém descobre quais e-mails existem testando senhas erradas.
      if (!user.active) throw new AppError(403, 'Usuário desativado. Fale com o administrador.');

      const token = newToken();
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
        await tx.session.create({
          data: {
            tokenHash: sha256(token),
            userId: user.id,
            ip: req.ip,
            userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
            expiresAt: new Date(Date.now() + SESSION_MAX_HOURS * 3600_000),
          },
        });
        req.user = { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword, sessionId: '' };
        await audit(tx, req, 'login', 'user', user.id);
      });

      reply.setCookie(SESSION_COOKIE, token, {
        path: '/',
        httpOnly: true,
        sameSite: 'strict',
        secure: isProd,
        maxAge: SESSION_MAX_HOURS * 3600,
      });
      return { ok: true, mustChangePassword: user.mustChangePassword };
    },
  );

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.user) {
      await prisma.session.delete({ where: { id: req.user.sessionId } }).catch(() => {});
      await audit(prisma, req, 'logout', 'user', req.user.id);
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: requireAuth({ allowPasswordChange: true }) }, async (req) => {
    const u = req.user!;
    return { id: u.id, name: u.name, email: u.email, role: u.role, roleLabel: ROLE_LABEL[u.role], mustChangePassword: u.mustChangePassword, permissions: permissionsOf(u.role) };
  });

  app.post(
    '/api/auth/change-password',
    { preHandler: requireAuth({ allowPasswordChange: true }), config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req) => {
      const body = z.object({ current: z.string().max(200), next: z.string().max(200) }).parse(req.body);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
      if (!(await verifyPassword(user.passwordHash, body.current))) throw new AppError(400, 'Senha atual incorreta.');
      if (body.current === body.next) throw new AppError(400, 'A nova senha precisa ser diferente da atual.');
      const problems = passwordProblems(body.next, user.email);
      if (problems.length) throw new AppError(400, problems.join(' '), { problems });

      const passwordHash = await hashPassword(body.next);
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
        // Encerra todas as outras sessões deste usuário.
        await tx.session.deleteMany({ where: { userId: user.id, id: { not: req.user!.sessionId } } });
        await audit(tx, req, 'senha_alterada', 'user', user.id);
      });
      return { ok: true };
    },
  );
}
