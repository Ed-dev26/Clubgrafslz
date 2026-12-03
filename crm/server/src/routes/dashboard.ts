import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/db.js';
import { can } from '../lib/permissions.js';
import { requirePermission } from '../auth.js';

const monthStart = (d: Date, offset = 0) => new Date(d.getFullYear(), d.getMonth() + offset, 1);

export async function dashboardRoutes(app: FastifyInstance) {
  app.get('/api/dashboard', { preHandler: requirePermission('dashboard:ver') }, async (req) => {
    const now = new Date();
    const start = monthStart(now);
    const next = monthStart(now, 1);
    const prevStart = monthStart(now, -1);
    // Compara com o MESMO PERÍODO do mês passado (dia 1 até hoje), senão no começo do mês sempre parece queda.
    const prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
    const prevUntil = prevEnd < start ? prevEnd : start;

    const byStatus = await prisma.order.groupBy({ by: ['status'], _count: true, where: { status: { notIn: ['ENTREGUE', 'CANCELADO'] } } });
    const late = await prisma.order.count({ where: { dueDate: { lt: now }, status: { notIn: ['ENTREGUE', 'CANCELADO'] } } });
    const ordersMonth = await prisma.order.count({ where: { createdAt: { gte: start, lt: next }, status: { not: 'CANCELADO' } } });
    const base = { ordersByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])), lateOrders: late, ordersMonth };

    if (!can(req.user!.role, 'dashboard:financeiro')) return base;

    const sumPaid = async (kind: 'RECEITA' | 'DESPESA', from: Date, to: Date) =>
      (await prisma.financialEntry.aggregate({ _sum: { amountCents: true }, where: { kind, status: 'PAGO', paidAt: { gte: from, lt: to } } }))._sum.amountCents ?? 0;
    const sumOpen = async (kind: 'RECEITA' | 'DESPESA') =>
      (await prisma.financialEntry.aggregate({ _sum: { amountCents: true }, where: { kind, status: 'PENDENTE' } }))._sum.amountCents ?? 0;

    const [revenue, expenses, prevRevenue, receivable, payable] = await Promise.all([
      sumPaid('RECEITA', start, next), sumPaid('DESPESA', start, next), sumPaid('RECEITA', prevStart, prevUntil), sumOpen('RECEITA'), sumOpen('DESPESA'),
    ]);

    const months = [];
    for (let i = -5; i <= 0; i++) {
      const a = monthStart(now, i), b = monthStart(now, i + 1);
      const [r, d] = await Promise.all([sumPaid('RECEITA', a, b), sumPaid('DESPESA', a, b)]);
      months.push({ month: a.toISOString().slice(0, 7), revenue: r, expenses: d });
    }

    const byMethod = await prisma.financialEntry.groupBy({
      by: ['method'], _sum: { amountCents: true },
      where: { kind: 'RECEITA', status: 'PAGO', paidAt: { gte: start, lt: next }, reversalOfId: null },
    });

    const top = await prisma.order.groupBy({
      by: ['customerId'], _sum: { totalCents: true }, _count: true,
      where: { status: { not: 'CANCELADO' }, createdAt: { gte: monthStart(now, -5) } },
      orderBy: { _sum: { totalCents: 'desc' } }, take: 5,
    });
    const names = await prisma.customer.findMany({ where: { id: { in: top.map((t) => t.customerId) } }, select: { id: true, name: true } });
    const nameOf = new Map(names.map((n) => [n.id, n.name]));

    const upcoming = await prisma.financialEntry.findMany({
      where: { status: 'PENDENTE' }, orderBy: { dueDate: 'asc' }, take: 6,
      select: { id: true, kind: true, description: true, amountCents: true, dueDate: true },
    });

    const backup = await prisma.backupRun.findFirst({ where: { ok: true }, orderBy: { at: 'desc' }, select: { at: true, ok: true } });

    return {
      ...base,
      revenue, expenses, prevRevenue, receivable, payable, balance: revenue - expenses,
      months,
      byMethod: byMethod.map((m) => ({ method: m.method ?? 'OUTRO', amountCents: m._sum.amountCents ?? 0 })),
      topCustomers: top.map((t) => ({ name: nameOf.get(t.customerId) ?? '-', totalCents: t._sum.totalCents ?? 0, orders: t._count })),
      upcoming,
      backup: backup ?? null,
    };
  });
}
