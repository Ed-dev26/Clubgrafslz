import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { requirePermission } from '../auth.js';
import { buildMonthSheet } from '../lib/planilha.js';
import { atNoon, CATEGORIES, METHODS, monthRange, sameDayIn, todayYmd, ymdOf } from '../lib/finance.js';

const PAGE = 20;
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data inválida.' });

const include = {
  customer: { select: { name: true } },
  order: { select: { id: true, number: true } },
  reversedBy: { select: { id: true } },
} satisfies Prisma.FinancialEntryInclude;
type Row = Prisma.FinancialEntryGetPayload<{ include: typeof include }>;

/** Datas saem como AAAA-MM-DD (horário de São Luís), iguais às que a tela mostra. */
const view = (e: Row) => ({
  id: e.id, kind: e.kind, status: e.status, description: e.description, category: e.category, amountCents: e.amountCents,
  method: e.method, dueDate: ymdOf(e.dueDate), paidAt: e.paidAt ? ymdOf(e.paidAt) : null,
  customer: e.customer, order: e.order, reversalOfId: e.reversalOfId, reversalNote: e.reversalNote, reversedBy: e.reversedBy,
});

/** Quanto do pedido já foi recebido, quanto está agendado e quanto falta. */
async function orderBalance(tx: Prisma.TransactionClient | typeof prisma, orderIds: string[]) {
  const rows = await tx.financialEntry.groupBy({
    by: ['orderId', 'status'],
    where: { orderId: { in: orderIds }, kind: 'RECEITA', status: { in: ['PAGO', 'PENDENTE'] }, reversedBy: { is: null } },
    _sum: { amountCents: true },
  });
  const m = new Map<string, { received: number; scheduled: number }>();
  for (const r of rows) {
    const b = m.get(r.orderId!) ?? { received: 0, scheduled: 0 };
    if (r.status === 'PAGO') b.received += r._sum.amountCents ?? 0; else b.scheduled += r._sum.amountCents ?? 0;
    m.set(r.orderId!, b);
  }
  return (id: string) => m.get(id) ?? { received: 0, scheduled: 0 };
}

export async function financeRoutes(app: FastifyInstance) {
  app.get('/api/finance/entries', { preHandler: requirePermission('financeiro:ver') }, async (req) => {
    const q = z
      .object({
        mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Mês inválido.' }).optional(),
        tipo: z.enum(['RECEITA', 'DESPESA']).optional(),
        situacao: z.enum(['PENDENTE', 'PAGO', 'ESTORNADO', 'VENCIDO']).optional(),
        busca: z.string().trim().max(80).optional(),
        pagina: z.coerce.number().int().min(1).default(1),
        todos: z.literal('1').optional(),
      })
      .parse(req.query);
    const today = todayYmd();
    const mes = q.mes ?? today.slice(0, 7);
    const month = monthRange(mes);
    const startOfToday = new Date(`${today}T00:00:00-03:00`);
    const late = { status: 'PENDENTE' as const, dueDate: { lt: startOfToday } };

    const and: Prisma.FinancialEntryWhereInput[] = [q.situacao === 'VENCIDO' ? late : { dueDate: month }];
    if (q.tipo) and.push({ kind: q.tipo });
    if (q.situacao === 'PENDENTE' || q.situacao === 'PAGO') and.push({ status: q.situacao });
    if (q.situacao === 'ESTORNADO') and.push({ OR: [{ status: 'ESTORNADO' }, { reversalOfId: { not: null } }, { reversedBy: { isNot: null } }] });
    if (q.busca) {
      const num = q.busca.match(/^#?(\d{1,9})$/);
      and.push({
        OR: [
          { description: { contains: q.busca, mode: 'insensitive' } },
          { category: { contains: q.busca, mode: 'insensitive' } },
          { customer: { name: { contains: q.busca, mode: 'insensitive' } } },
          ...(num ? [{ order: { number: Number(num[1]) } }] : []),
        ],
      });
    }
    const where = { AND: and };
    const sum = async (w: Prisma.FinancialEntryWhereInput) =>
      Object.fromEntries((await prisma.financialEntry.groupBy({ by: ['kind'], where: w, _sum: { amountCents: true }, _count: true })).map((g) => [g.kind, { cents: g._sum.amountCents ?? 0, count: g._count }]));

    const [total, rows, paid, pending, overdue] = await Promise.all([
      prisma.financialEntry.count({ where }),
      prisma.financialEntry.findMany({
        where, include, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
        skip: q.todos ? 0 : (q.pagina - 1) * PAGE, take: q.todos ? 5000 : PAGE,
      }),
      // Resumo pelo dinheiro que entrou e saiu de verdade no mês (data do pagamento).
      sum({ status: 'PAGO', paidAt: month }),
      sum({ status: 'PENDENTE', dueDate: month }),
      sum(late),
    ]);
    return {
      total, pageSize: PAGE, rows: rows.map(view),
      resumo: {
        recebidoCents: paid.RECEITA?.cents ?? 0,
        pagoCents: paid.DESPESA?.cents ?? 0,
        aReceberCents: pending.RECEITA?.cents ?? 0,
        aPagarCents: pending.DESPESA?.cents ?? 0,
        vencidos: { total: (overdue.RECEITA?.count ?? 0) + (overdue.DESPESA?.count ?? 0), receberCents: overdue.RECEITA?.cents ?? 0, pagarCents: overdue.DESPESA?.cents ?? 0 },
      },
    };
  });

  // Planilha do mês no modelo da ClubGraf (.xlsx).
  app.get('/api/finance/planilha', { preHandler: requirePermission('financeiro:ver') }, async (req, reply) => {
    const { mes } = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Mês inválido.' }) }).parse(req.query);
    const today = todayYmd();
    const rows = await prisma.financialEntry.findMany({ where: { dueDate: monthRange(mes) }, include, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }], take: 20000 });
    const situation = (e: Row) => {
      if (e.reversedBy) return 'Estornado';
      if (e.reversalOfId) return 'Estorno';
      if (e.status === 'ESTORNADO') return 'Cancelado';
      if (e.status === 'PAGO') return e.kind === 'RECEITA' ? 'Recebido' : 'Pago';
      return ymdOf(e.dueDate) < today ? 'Vencido' : 'Pendente';
    };
    const [y, m] = mes.split('-').map(Number) as [number, number];
    const monthName = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const buf = await buildMonthSheet({
      monthName: monthName.charAt(0).toUpperCase() + monthName.slice(1),
      generatedBy: req.user!.name,
      generatedAt: today.split('-').reverse().join('/'),
      rows: rows.map((e) => ({
        dueDate: ymdOf(e.dueDate), paidAt: e.paidAt ? ymdOf(e.paidAt) : null, kind: e.kind, description: e.description, category: e.category,
        customer: e.customer?.name ?? null, order: e.order?.number ?? null, method: e.method, situation: situation(e), amountCents: e.amountCents,
      })),
    });
    await audit(prisma, req, 'planilha_exportada', 'financial_entry', null, undefined, { mes, linhas: rows.length });
    return reply
      .header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('content-disposition', `attachment; filename="financeiro-clubgraf-${mes}.xlsx"`)
      .send(buf);
  });

  // Pedidos para ligar a um recebimento: busca por número ou cliente e mostra quanto falta receber.
  app.get('/api/finance/pedidos', { preHandler: requirePermission('financeiro:ver') }, async (req) => {
    const { busca } = z.object({ busca: z.string().trim().max(80).default('') }).parse(req.query);
    const b = busca.replace(/^#/, '');
    if (!b) return [];
    const num = /^\d{1,9}$/.test(b) ? Number(b) : null;
    const orders = await prisma.order.findMany({
      where: { status: { not: 'CANCELADO' }, OR: [...(num !== null ? [{ number: num }] : []), { customer: { name: { contains: b, mode: 'insensitive' as const } } }] },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    const bal = await orderBalance(prisma, orders.map((o) => o.id));
    return orders.map((o) => {
      const { received, scheduled } = bal(o.id);
      return { id: o.id, number: o.number, customer: o.customer, status: o.status, totalCents: o.totalCents, receivedCents: received, scheduledCents: scheduled, openCents: Math.max(0, o.totalCents - received - scheduled) };
    });
  });

  app.post('/api/finance/entries', { preHandler: requirePermission('financeiro:editar') }, async (req) => {
    const b = z
      .object({
        kind: z.enum(['RECEITA', 'DESPESA'], { message: 'Escolha receita ou despesa.' }),
        description: z.string().trim().min(2, { message: 'Escreva a descrição (ex.: Conta de luz).' }).max(200),
        category: z.string(),
        amountCents: z.number({ message: 'Informe o valor.' }).int().positive({ message: 'O valor precisa ser maior que zero.' }).max(100_000_000, { message: 'Valor alto demais. Confira se não digitou zeros a mais.' }),
        dueDate: ymd,
        repeatMonths: z.number().int().min(1).max(12, { message: 'Repetir de 1 a 12 meses.' }).default(1),
        paid: z.boolean().default(false),
        method: z.enum(METHODS).optional(),
        paidAt: ymd.optional(),
        orderId: z.string().uuid().optional(),
      })
      .parse(req.body);
    if (!(CATEGORIES[b.kind] as readonly string[]).includes(b.category)) throw new AppError(400, 'Escolha a categoria.');
    const today = todayYmd();
    if (b.paid && !b.method) throw new AppError(400, 'Informe a forma de pagamento.');
    const paidAt = b.paid ? (b.paidAt ?? today) : null;
    if (paidAt && paidAt > today) throw new AppError(400, 'A data do pagamento não pode ser no futuro.');
    if (b.orderId && b.kind !== 'RECEITA') throw new AppError(400, 'Só receitas podem ser ligadas a um pedido.');
    if (b.orderId && b.repeatMonths > 1) throw new AppError(400, 'Recebimento de pedido não se repete.');

    return prisma.$transaction(async (tx) => {
      let customerId: string | null = null;
      if (b.orderId) {
        // Trava o pedido: dois recebimentos ao mesmo tempo não passam do valor do pedido.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${b.orderId} FOR UPDATE`;
        const o = await tx.order.findUnique({ where: { id: b.orderId } });
        if (!o || o.status === 'CANCELADO') throw new AppError(400, 'Pedido não encontrado ou cancelado.');
        const { received, scheduled } = (await orderBalance(tx, [o.id]))(o.id);
        const open = Math.max(0, o.totalCents - received - scheduled);
        if (b.amountCents > open) throw new AppError(400, open ? `Falta receber só R$ ${(open / 100).toFixed(2).replace('.', ',')} deste pedido.` : 'Este pedido já está todo recebido ou agendado.');
        customerId = o.customerId;
      }
      const created = [];
      for (let i = 0; i < b.repeatMonths; i++) {
        const isPaid = !!paidAt && i === 0;
        const e = await tx.financialEntry.create({
          data: {
            kind: b.kind, category: b.category, amountCents: b.amountCents,
            description: b.repeatMonths > 1 ? `${b.description} (${i + 1}/${b.repeatMonths})` : b.description,
            dueDate: atNoon(sameDayIn(b.dueDate, i)), status: isPaid ? 'PAGO' : 'PENDENTE', paidAt: isPaid ? atNoon(paidAt!) : null,
            method: isPaid ? b.method : null, orderId: b.orderId ?? null, customerId, createdById: req.user!.id,
          },
          include,
        });
        await audit(tx, req, 'lancamento_criado', 'financial_entry', e.id, undefined, e);
        created.push(view(e));
      }
      return { criados: created.length, rows: created };
    });
  });

  // Dar baixa: marca como pago, com a forma e a data em que o dinheiro entrou ou saiu.
  app.post('/api/finance/entries/:id/pay', { preHandler: requirePermission('financeiro:editar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Lançamento não encontrado.' }) }).parse(req.params);
    const body = z.object({ method: z.enum(METHODS, { message: 'Informe a forma de pagamento.' }), paidAt: ymd.optional() }).parse(req.body);
    const paidAt = body.paidAt ?? todayYmd();
    if (paidAt > todayYmd()) throw new AppError(400, 'A data do pagamento não pode ser no futuro.');
    return prisma.$transaction(async (tx) => {
      const before = await tx.financialEntry.findUnique({ where: { id } });
      if (!before) throw notFound('Lançamento');
      // Só muda se ainda estiver pendente: dois cliques ou dois PCs não dão baixa duas vezes.
      const r = await tx.financialEntry.updateMany({ where: { id, status: 'PENDENTE' }, data: { status: 'PAGO', paidAt: atNoon(paidAt), method: body.method } });
      if (!r.count) throw new AppError(409, 'Este lançamento já foi pago ou cancelado. Atualize a tela.');
      const e = await tx.financialEntry.findUniqueOrThrow({ where: { id }, include });
      await audit(tx, req, 'lancamento_pago', 'financial_entry', id, before, e);
      return view(e);
    });
  });

  // Pendente: cancela (nenhum dinheiro mudou de mão). Pago: cria lançamento contrário (estorno).
  app.post('/api/finance/entries/:id/reverse', { preHandler: requirePermission('financeiro:estornar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Lançamento não encontrado.' }) }).parse(req.params);
    const { reason } = z.object({ reason: z.string().trim().min(5, 'Explique o motivo (mínimo 5 letras).').max(300) }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM financial_entries WHERE id = ${id} FOR UPDATE`;
      const before = await tx.financialEntry.findUnique({ where: { id }, include: { reversedBy: true } });
      if (!before) throw notFound('Lançamento');
      if (before.reversalOfId) throw new AppError(409, 'Um estorno não pode ser estornado.');
      if (before.status === 'ESTORNADO' || before.reversedBy) throw new AppError(409, 'Lançamento já cancelado ou estornado.');
      if (before.status === 'PENDENTE') {
        await tx.financialEntry.update({ where: { id }, data: { status: 'ESTORNADO', reversalNote: reason } });
        const e = await tx.financialEntry.findUniqueOrThrow({ where: { id }, include });
        await audit(tx, req, 'lancamento_cancelado', 'financial_entry', id, before, e);
        return view(e);
      }
      const today = todayYmd();
      const counter = await tx.financialEntry.create({
        data: {
          kind: before.kind === 'RECEITA' ? 'DESPESA' : 'RECEITA', status: 'PAGO',
          description: `Estorno: ${before.description}`.slice(0, 200), category: 'Estorno', amountCents: before.amountCents,
          method: before.method, dueDate: atNoon(today), paidAt: atNoon(today), customerId: before.customerId, orderId: before.orderId,
          reversalOfId: before.id, reversalNote: reason, createdById: req.user!.id,
        },
        include,
      });
      await audit(tx, req, 'lancamento_estornado', 'financial_entry', id, before, counter);
      return view(counter);
    });
  });
}
