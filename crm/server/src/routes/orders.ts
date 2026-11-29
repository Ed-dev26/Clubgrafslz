import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { can } from '../lib/permissions.js';
import { requirePermission } from '../auth.js';

const STATUSES = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE', 'CANCELADO'] as const;

export async function orderRoutes(app: FastifyInstance) {
  app.get('/api/products', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const showCost = can(req.user!.role, 'financeiro:ver');
    const rows = await prisma.product.findMany({ where: { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
    return rows.map(({ costCents, ...p }) => (showCost ? { ...p, costCents } : p));
  });

  app.get('/api/orders', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const q = z
      .object({ status: z.enum(STATUSES).optional(), quadro: z.coerce.boolean().optional(), pagina: z.coerce.number().int().min(1).default(1) })
      .parse(req.query);
    // Produção vê só o nome do cliente, sem contato nem documento.
    const include = { customer: { select: { id: true, name: true } }, items: { include: { product: { select: { name: true } } } } };
    if (q.quadro) {
      // Quadro: todos os pedidos em andamento + os últimos entregues.
      const [open, delivered] = await Promise.all([
        prisma.order.findMany({ where: { status: { notIn: ['ENTREGUE', 'CANCELADO'] } }, orderBy: { createdAt: 'asc' }, take: 500, include }),
        prisma.order.findMany({ where: { status: 'ENTREGUE' }, orderBy: { updatedAt: 'desc' }, take: 12, include }),
      ]);
      return { total: open.length + delivered.length, rows: [...open, ...delivered] };
    }
    const where = q.status ? { status: q.status } : {};
    const [total, rows] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.pagina - 1) * 30, take: 30, include }),
    ]);
    return { total, rows };
  });

  app.post('/api/orders', { preHandler: requirePermission('pedidos:editar') }, async (req) => {
    const body = z
      .object({
        customerId: z.string().uuid(),
        dueDate: z.coerce.date().optional(),
        notes: z.string().max(1000).optional(),
        items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(1_000_000) })).min(1).max(50),
      })
      .parse(req.body);
    const products = await prisma.product.findMany({ where: { id: { in: body.items.map((i) => i.productId) }, active: true } });
    const price = new Map(products.map((p) => [p.id, p.priceCents]));
    if (body.items.some((i) => !price.has(i.productId))) throw new AppError(400, 'Produto inválido ou inativo.');
    // O preço vem sempre do cadastro, nunca da tela.
    const items = body.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPriceCents: price.get(i.productId)! }));
    const totalCents = items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0);
    return prisma.$transaction(async (tx) => {
      const o = await tx.order.create({
        data: { customerId: body.customerId, dueDate: body.dueDate, notes: body.notes, totalCents, createdById: req.user!.id, items: { create: items } },
      });
      await audit(tx, req, 'pedido_criado', 'order', o.id, undefined, { ...o, items });
      return o;
    });
  });

  app.patch('/api/orders/:id/status', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { status } = z.object({ status: z.enum(STATUSES) }).parse(req.body);
    const role = req.user!.role;
    // Produção só move pedidos entre as etapas de produção.
    const productionSteps = ['PRODUCAO', 'PRONTO'];
    if (!can(role, 'pedidos:editar') && !productionSteps.includes(status)) throw new AppError(403, 'Seu perfil só pode mover pedidos para Produção ou Pronto.');
    const before = await prisma.order.findUnique({ where: { id } });
    if (!before) throw notFound('Pedido');
    if (before.status === 'CANCELADO' || before.status === 'ENTREGUE') throw new AppError(409, 'Pedido encerrado não muda de etapa.');
    return prisma.$transaction(async (tx) => {
      const o = await tx.order.update({ where: { id }, data: { status } });
      await audit(tx, req, 'pedido_etapa', 'order', id, { status: before.status }, { status });
      return o;
    });
  });
}
