import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { notFound } from '../lib/errors.js';
import { requirePermission } from '../auth.js';
import { changesOf, groupWhere, labelsFor, searchIds } from '../lib/auditView.js';

const PAGE = 30;
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');
/** Início do dia em São Luís (UTC-3, sem horário de verão). */
const dayStart = (d: string) => new Date(`${d}T00:00:00-03:00`);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

export async function auditRoutes(app: FastifyInstance) {
  const guard = { preHandler: requirePermission('auditoria:ver') };

  app.get('/api/audit', guard, async (req) => {
    const q = z.object({
      grupo: z.enum(['', 'seguranca', 'acessos', 'clientes', 'pedidos', 'financeiro', 'sistema']).default(''),
      quem: z.string().trim().max(100).optional(),
      de: ymd.optional(),
      ate: ymd.optional(),
      busca: z.string().trim().max(100).optional(),
      pagina: z.coerce.number().int().min(1).max(100000).default(1),
    }).parse(req.query);

    const and: Prisma.AuditLogWhereInput[] = [groupWhere(q.grupo)];
    if (q.quem) and.push({ userName: q.quem });
    if (q.de || q.ate) and.push({ at: { ...(q.de && { gte: dayStart(q.de) }), ...(q.ate && { lt: new Date(dayStart(q.ate).getTime() + 86400_000) }) } });
    if (q.busca) {
      const like = { contains: q.busca, mode: 'insensitive' as const };
      and.push({ OR: [
        { userName: like },
        { ip: { contains: q.busca } },
        { entityId: { in: await searchIds(q.busca) } },
        { action: 'login_falhou', after: { path: ['email'], string_contains: q.busca.toLowerCase() } },
      ] });
    }
    const where = { AND: and };

    const [total, rows, falhas24h, bloqueios7d, lgpd30d, estornos30d] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: [{ at: 'desc' }, { id: 'desc' }], skip: (q.pagina - 1) * PAGE, take: PAGE }),
      prisma.auditLog.count({ where: { action: 'login_falhou', at: { gte: hoursAgo(24) } } }),
      prisma.auditLog.count({ where: { action: 'usuario_bloqueado', at: { gte: hoursAgo(24 * 7) } } }),
      prisma.auditLog.count({ where: { action: { startsWith: 'lgpd' }, at: { gte: hoursAgo(24 * 30) } } }),
      prisma.auditLog.count({ where: { action: { in: ['lancamento_estornado', 'lancamento_cancelado'] }, at: { gte: hoursAgo(24 * 30) } } }),
    ]);
    const { label, anonymized } = await labelsFor(rows);
    return {
      total,
      pageSize: PAGE,
      rows: rows.map((r) => ({
        id: r.id.toString(), at: r.at, userName: r.userName, action: r.action, entity: r.entity, label: label(r), ip: r.ip,
        hasDetails: changesOf(r, anonymized.has(r.entityId ?? '')).length > 0,
      })),
      resumo: { falhas24h, bloqueios7d, lgpd30d, estornos30d },
    };
  });

  app.get('/api/audit/pessoas', guard, async () => {
    const rows = await prisma.auditLog.findMany({ where: { userName: { not: null } }, distinct: ['userName'], select: { userName: true }, orderBy: { userName: 'asc' } });
    return rows.map((r) => r.userName!);
  });

  app.get('/api/audit/:id', guard, async (req) => {
    const { id } = z.object({ id: z.string().regex(/^\d{1,18}$/, 'Registro não encontrado.') }).parse(req.params);
    const r = await prisma.auditLog.findUnique({ where: { id: BigInt(id) } });
    if (!r) throw notFound('Registro');
    const { label, anonymized } = await labelsFor([r]);
    return {
      id: r.id.toString(), at: r.at, userName: r.userName, action: r.action, entity: r.entity, label: label(r), ip: r.ip,
      changes: changesOf(r, anonymized.has(r.entityId ?? '')),
    };
  });

  app.get('/api/system/backup', { preHandler: requirePermission('sistema:backup') }, async () => {
    const [last, history] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'backup:last' } }),
      prisma.setting.findUnique({ where: { key: 'backup:verify' } }),
    ]);
    return { last: last?.value ?? null, verify: history?.value ?? null };
  });
}
