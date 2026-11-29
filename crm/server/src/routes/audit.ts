import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { requirePermission } from '../auth.js';

export async function auditRoutes(app: FastifyInstance) {
  app.get('/api/audit', { preHandler: requirePermission('auditoria:ver') }, async (req) => {
    const q = z.object({ entidade: z.string().max(40).optional(), pagina: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    const where = q.entidade ? { entity: q.entidade } : {};
    const [total, rows] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip: (q.pagina - 1) * 50, take: 50 }),
    ]);
    return { total, rows: rows.map((r) => ({ ...r, id: r.id.toString() })) };
  });

  app.get('/api/system/backup', { preHandler: requirePermission('sistema:backup') }, async () => {
    const [last, history] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'backup:last' } }),
      prisma.setting.findUnique({ where: { key: 'backup:verify' } }),
    ]);
    return { last: last?.value ?? null, verify: history?.value ?? null };
  });
}
