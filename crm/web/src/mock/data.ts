import type { Scenario } from './config';

/** Dados falsos do painel, com datas relativas a hoje. */
const iso = (d: Date) => d.toISOString();
const daysFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const monthKey = (offset: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return d.toISOString().slice(0, 7); };

export function dashboardFor(s: Scenario) {
  if (s === 'sem-dados') {
    return {
      ordersByStatus: {}, lateOrders: 0, ordersMonth: 0, revenue: 0, expenses: 0, prevRevenue: 0, receivable: 0, payable: 0, balance: 0,
      months: [-5, -4, -3, -2, -1, 0].map((o) => ({ month: monthKey(o), revenue: 0, expenses: 0 })),
      byMethod: [], topCustomers: [], upcoming: [], backup: { at: iso(daysFromNow(0)), ok: true },
    };
  }
  const weak = s === 'mes-fraco';
  const revenue = weak ? 612490 : 1273275;
  const expenses = weak ? 914300 : 827952;
  const rev = weak ? [1093000, 1014900, 1274990, 1306760, 1200900, revenue] : [1093000, 1014900, 1274990, 1306760, 1200900, revenue];
  const exp = [852940, 828635, 837847, 855050, 906428, expenses];
  return {
    ordersByStatus: weak ? { ORCAMENTO: 5, ARTE: 2, APROVACAO: 3, PRODUCAO: 6, PRONTO: 2 } : { ORCAMENTO: 2, ARTE: 1, APROVACAO: 1, PRODUCAO: 3, PRONTO: 1 },
    lateOrders: weak ? 4 : 0,
    ordersMonth: weak ? 21 : 43,
    revenue, expenses, prevRevenue: 1200900, receivable: weak ? 386420 : 142955, payable: weak ? 412000 : 180000, balance: revenue - expenses,
    months: [-5, -4, -3, -2, -1, 0].map((o, i) => ({ month: monthKey(o), revenue: rev[i]!, expenses: exp[i]! })),
    byMethod: [
      { method: 'PIX', amountCents: Math.round(revenue * 0.41) }, { method: 'DINHEIRO', amountCents: Math.round(revenue * 0.38) },
      { method: 'CARTAO_DEBITO', amountCents: Math.round(revenue * 0.15) }, { method: 'CARTAO_CREDITO', amountCents: Math.round(revenue * 0.06) },
    ],
    topCustomers: [
      { name: 'Thiago Nogueira', totalCents: 586030, orders: 14 }, { name: 'Marcos Vinícius Rocha', totalCents: 526840, orders: 16 },
      { name: 'Patrícia Gomes', totalCents: 524660, orders: 10 }, { name: 'Academia Força Total', totalCents: 480860, orders: 14 },
      { name: 'Camila Ribeiro', totalCents: 402560, orders: 13 },
    ],
    upcoming: [
      { id: 'e1', kind: 'RECEITA', description: 'Restante pedido #212', amountCents: 4335, dueDate: iso(daysFromNow(weak ? -3 : 1)) },
      { id: 'e2', kind: 'DESPESA', description: 'Energia elétrica', amountCents: 51200, dueDate: iso(daysFromNow(weak ? -1 : 2)) },
      { id: 'e3', kind: 'RECEITA', description: 'Restante pedido #214', amountCents: 26465, dueDate: iso(daysFromNow(2)) },
      { id: 'e4', kind: 'RECEITA', description: 'Restante pedido #236', amountCents: 5250, dueDate: iso(daysFromNow(3)) },
      { id: 'e5', kind: 'DESPESA', description: 'Aluguel da loja', amountCents: 180000, dueDate: iso(daysFromNow(5)) },
      { id: 'e6', kind: 'RECEITA', description: 'Restante pedido #233', amountCents: 54460, dueDate: iso(daysFromNow(4)) },
    ],
    backup: s === 'backup-atrasado' ? { at: iso(daysFromNow(-3)), ok: true } : { at: iso(new Date(Date.now() - 14 * 3600000)), ok: true },
  };
}
