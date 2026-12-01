import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { can } from '../lib/permissions.js';
import { requirePermission } from '../auth.js';
import { allowedMoves, isBack, LABEL, STATUSES, type Status } from '../lib/orderFlow.js';

const TZ = 'America/Fortaleza';
/** Data de hoje (AAAA-MM-DD) no horário da loja. */
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
/** Guarda o prazo ao meio-dia de São Luís, para a data não "pular" um dia em nenhum computador. */
const dueFrom = (d: string) => new Date(`${d}T12:00:00-03:00`);

const include = {
  customer: { select: { id: true, name: true } },
  items: { select: { productId: true, quantity: true, unitPriceCents: true, product: { select: { name: true } } } },
} satisfies Prisma.OrderInclude;
type Row = Prisma.OrderGetPayload<{ include: typeof include }>;

/** Produção não vê valores (igual ao painel). */
function view(o: Row, showMoney: boolean) {
  const { createdById, subtotalCents, discountCents, discountReason, totalCents, items, ...rest } = o;
  void createdById;
  if (showMoney) return { ...rest, subtotalCents, discountCents, discountReason, totalCents, items };
  return { ...rest, items: items.map(({ unitPriceCents, ...i }) => { void unitPriceCents; return i; }) };
}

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
    const money = can(req.user!.role, 'pedidos:editar');
    if (q.quadro) {
      // Quadro: todos os pedidos em andamento + os últimos entregues.
      const [open, delivered] = await Promise.all([
        prisma.order.findMany({ where: { status: { notIn: ['ENTREGUE', 'CANCELADO'] } }, orderBy: { createdAt: 'asc' }, take: 500, include }),
        prisma.order.findMany({ where: { status: 'ENTREGUE' }, orderBy: { updatedAt: 'desc' }, take: 12, include }),
      ]);
      return { total: open.length + delivered.length, rows: [...open, ...delivered].map((o) => view(o, money)) };
    }
    const where = q.status ? { status: q.status } : {};
    const [total, rows] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.pagina - 1) * 30, take: 30, include }),
    ]);
    return { total, rows: rows.map((o) => view(o, money)) };
  });

  app.get('/api/orders/:id', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }) }).parse(req.params);
    const o = await prisma.order.findUnique({ where: { id }, include: { ...include, events: { orderBy: { at: 'asc' } } } });
    if (!o) throw notFound('Pedido');
    const { events, ...rest } = o;
    const history = events.map((e) => ({ at: e.at, userName: e.userName ?? 'Sistema', from: e.fromStatus, to: e.toStatus, note: e.note }));
    return { ...view(rest, can(req.user!.role, 'pedidos:editar')), history };
  });

  app.post('/api/orders', { preHandler: requirePermission('pedidos:editar') }, async (req) => {
    const body = z
      .object({
        customerId: z.string({ message: 'Escolha o cliente.' }).uuid({ message: 'Escolha o cliente.' }),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Prazo inválido.' }).optional().or(z.literal('')),
        notes: z.string().max(1000, { message: 'Observações muito longas (máximo 1.000 letras).' }).optional(),
        discountCents: z.number().int().min(0, { message: 'Desconto inválido.' }).default(0),
        discountReason: z.string().max(200).optional(),
        items: z
          .array(z.object({ productId: z.string().uuid({ message: 'Produto inválido ou inativo.' }), quantity: z.number().int().min(1, { message: 'Quantidade precisa ser 1 ou mais.' }).max(100_000) }))
          .min(1, { message: 'Adicione pelo menos um produto.' })
          .max(50),
      })
      .parse(req.body);

    const customer = await prisma.customer.findUnique({ where: { id: body.customerId }, select: { id: true, anonymizedAt: true } });
    if (!customer || customer.anonymizedAt) throw new AppError(400, 'Escolha o cliente.');
    const products = await prisma.product.findMany({ where: { id: { in: body.items.map((i) => i.productId) }, active: true } });
    const price = new Map(products.map((p) => [p.id, p.priceCents]));
    if (body.items.some((i) => !price.has(i.productId))) throw new AppError(400, 'Produto inválido ou inativo.');
    // O preço vem sempre do cadastro, nunca da tela.
    const items = body.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPriceCents: price.get(i.productId)! }));
    const subtotalCents = items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0);
    if (body.discountCents > subtotalCents) throw new AppError(400, 'O desconto não pode ser maior que o valor do pedido.');
    const discountReason = (body.discountReason ?? '').trim();
    if (body.discountCents > 0 && !discountReason) throw new AppError(400, 'Informe o motivo do desconto.');
    if (body.dueDate && body.dueDate < todayStr()) throw new AppError(400, 'O prazo não pode ser uma data que já passou.');

    return prisma.$transaction(async (tx) => {
      const o = await tx.order.create({
        data: {
          customerId: body.customerId, dueDate: body.dueDate ? dueFrom(body.dueDate) : null, notes: (body.notes ?? '').trim() || null,
          subtotalCents, discountCents: body.discountCents, discountReason: body.discountCents ? discountReason : null,
          totalCents: subtotalCents - body.discountCents, createdById: req.user!.id,
          items: { create: items },
          events: { create: { userName: req.user!.name, fromStatus: null, toStatus: 'ORCAMENTO' } },
        },
        include,
      });
      await audit(tx, req, 'pedido_criado', 'order', o.id, undefined, { ...o, items });
      return view(o, true);
    });
  });

  app.patch('/api/orders/:id/status', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }) }).parse(req.params);
    const body = z.object({ status: z.enum(STATUSES, { message: 'Etapa inválida.' }), reason: z.string().max(300).optional() }).parse(req.body);
    const to = body.status as Status;
    const canEdit = can(req.user!.role, 'pedidos:editar');
    const reason = (body.reason ?? '').trim();

    return prisma.$transaction(async (tx) => {
      // Trava a linha: dois computadores movendo o mesmo pedido ao mesmo tempo não causam etapa errada.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
      const before = await tx.order.findUnique({ where: { id } });
      if (!before) throw notFound('Pedido');
      const from = before.status as Status;
      if (from === 'ENTREGUE' || from === 'CANCELADO') throw new AppError(409, 'Pedido encerrado não muda de etapa.');
      if (!allowedMoves(from, canEdit).includes(to)) {
        if (!canEdit) throw new AppError(403, 'Seu perfil só pode começar a produção, marcar como pronto ou voltar para produção.');
        throw new AppError(400, `Não dá para ir de ${LABEL[from]} direto para ${LABEL[to]}. Avance uma etapa por vez.`);
      }
      if (to === 'CANCELADO' && reason.length < 3) throw new AppError(400, 'Informe o motivo do cancelamento.');
      if (isBack(from, to) && reason.length < 3) throw new AppError(400, 'Informe por que o pedido está voltando de etapa.');

      const o = await tx.order.update({ where: { id }, data: { status: to }, include });
      await tx.orderEvent.create({ data: { orderId: id, userName: req.user!.name, fromStatus: from, toStatus: to, note: reason || null } });
      await audit(tx, req, 'pedido_etapa', 'order', id, { status: from }, { status: to, motivo: reason || undefined });
      return view(o, canEdit);
    });
  });
}
