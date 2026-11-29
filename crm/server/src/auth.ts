import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Role } from '@prisma/client';
import { prisma } from './lib/db.js';
import { sha256 } from './lib/crypto.js';
import { AppError, forbidden } from './lib/errors.js';
import { can, type Permission } from './lib/permissions.js';

export const SESSION_COOKIE = 'crm_sessao';
export const SESSION_MAX_HOURS = 8;
export const SESSION_IDLE_MINUTES = 30;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: SessionUser;
  }
}

export async function loadSession(req: FastifyRequest) {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return;
  const session = await prisma.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!session) return;
  const now = Date.now();
  const idle = now - session.lastSeenAt.getTime() > SESSION_IDLE_MINUTES * 60_000;
  if (session.expiresAt.getTime() < now || idle || !session.user.active) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return;
  }
  // Atualiza "visto por último" no máximo a cada minuto.
  if (now - session.lastSeenAt.getTime() > 60_000) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  const u = session.user;
  req.user = { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: u.mustChangePassword, sessionId: session.id };
}

export function registerAuthHooks(app: FastifyInstance) {
  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    // Proteção CSRF: alterações exigem cabeçalho próprio (navegadores não enviam de outros sites sem permissão).
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers['x-crm'] !== '1') {
      throw new AppError(403, 'Requisição bloqueada por segurança.');
    }
    await loadSession(req);
  });
}

/** Exige login (e troca de senha concluída). */
export function requireAuth(opts: { allowPasswordChange?: boolean } = {}) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw new AppError(401, 'Faça login para continuar.');
    if (req.user.mustChangePassword && !opts.allowPasswordChange) {
      throw new AppError(403, 'Troque sua senha antes de continuar.', { mustChangePassword: true });
    }
  };
}

/** Exige login + permissão. O servidor confere sempre, não só a tela. */
export function requirePermission(permission: Permission) {
  const base = requireAuth();
  return async (req: FastifyRequest, reply: FastifyReply) => {
    await base(req, reply);
    if (!can(req.user!.role, permission)) throw forbidden();
  };
}
