/** Financeiro falso do protótipo (fase 4). Fica só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import { CATEGORIES, METHODS, sameDayIn, todayYmd } from '../lib/finance';
import type { Scenario } from './config';
import { paymentRule } from '../lib/payment';
import { mockOrderList } from './orders';

export interface MockEntry {
  id: string; kind: 'RECEITA' | 'DESPESA'; status: 'PENDENTE' | 'PAGO' | 'ESTORNADO';
  description: string; category: string; amountCents: number; method: string | null;
  dueDate: string; paidAt: string | null; customer: { name: string } | null; order: { id: string; number: number } | null;
  reversalOfId: string | null; reversalNote: string | null; reversedBy: { id: string } | null; createdByName: string; createdAt: string;
}

const DAY = 86400000;
const ymdOf = (d: Date | string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(d));
const shift = (ymd: string, days: number) => new Date(Date.parse(ymd + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
function rand(seed: number) { let x = seed; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); }

function generate(scenario: Scenario): MockEntry[] {
  if (scenario === 'sem-dados') return [];
  const r = rand(77);
  const today = todayYmd();
  const weak = scenario === 'mes-fraco';
  const list: MockEntry[] = [];
  let n = 0;
  const add = (e: Partial<MockEntry> & Pick<MockEntry, 'kind' | 'description' | 'category' | 'amountCents' | 'dueDate'>) => {
    const paid = e.status === 'PAGO';
    list.push({
      id: `f${++n}`, status: 'PENDENTE', method: paid ? 'PIX' : null, paidAt: null, customer: null, order: null,
      reversalOfId: null, reversalNote: null, reversedBy: null, createdByName: 'Joana Financeiro', createdAt: e.dueDate + 'T12:00:00-03:00', ...e,
    } as MockEntry);
  };
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;

  // Receitas que vêm dos pedidos: entregue = pago; em andamento = sinal de 50% pago + restante a receber no prazo.
  for (const o of mockOrderList(scenario)) {
    if (o.status === 'CANCELADO' || o.status === 'ORCAMENTO') continue;
    // Pedido criado na tela (id com data e hora) não ganha pagamento inventado: quem dá baixa é a pessoa.
    if (/^o\d{10,}$/.test(o.id)) continue;
    const created = ymdOf(o.createdAt);
    const base = { customer: { name: o.customer.name }, order: { id: o.id, number: o.number } };
    if (o.status === 'ENTREGUE' && r() < 0.6) {
      add({ ...base, kind: 'RECEITA', status: 'PAGO', description: `Pedido #${o.number}`, category: 'Vendas', amountCents: o.totalCents, dueDate: created, paidAt: ymdOf(o.updatedAt), method: pick(METHODS) });
      continue;
    }
    // Regra da gráfica: abaixo de R$ 150 é tudo adiantado. Metade dos pedidos em Aprovação ainda não pagou o sinal (mostra a trava da Produção).
    const rule = paymentRule(o.totalCents);
    const noDeposit = o.status === 'APROVACAO' && o.number % 2 === 0;
    if (rule.condition === '100' && !noDeposit) {
      add({ ...base, kind: 'RECEITA', status: 'PAGO', description: `Pedido #${o.number} (adiantado)`, category: 'Vendas', amountCents: o.totalCents, dueDate: created, paidAt: created, method: pick(METHODS) });
      continue;
    }
    const half = rule.condition === '100' ? o.totalCents : rule.depositCents;
    add({ ...base, kind: 'RECEITA', status: noDeposit ? 'PENDENTE' : 'PAGO', description: rule.condition === '100' ? `Pedido #${o.number} (adiantado)` : `Sinal 50% pedido #${o.number}`, category: rule.condition === '100' ? 'Vendas' : 'Sinal de pedido', amountCents: half, dueDate: created, paidAt: noDeposit ? null : created, method: noDeposit ? null : pick(METHODS) });
    if (half >= o.totalCents) continue;
    const due = o.dueDate ? ymdOf(o.dueDate) : shift(created, 5);
    const paidRest = o.status === 'ENTREGUE';
    add({ ...base, kind: 'RECEITA', status: paidRest ? 'PAGO' : 'PENDENTE', description: `Restante pedido #${o.number}`, category: 'Vendas', amountCents: o.totalCents - half, dueDate: due, paidAt: paidRest ? due : null, method: paidRest ? pick(METHODS) : null });
  }

  // Vendas de balcão e despesas fixas: mês atual e os dois anteriores.
  const month0 = today.slice(0, 8) + '01';
  for (let m = -2; m <= 0; m++) {
    const first = sameDayIn(month0, m);
    const days = m < 0 ? 28 : Number(today.slice(8));
    for (let d = 0; d < days; d += weak ? 4 : 1) {
      const day = shift(first, d);
      add({ kind: 'RECEITA', status: 'PAGO', description: pick(['Impressões no balcão', 'Fotos 10x15', 'Xerox e encadernação', 'Plastificação']), category: 'Serviços avulsos', amountCents: Math.round((weak ? 40 : 120) + r() * (weak ? 160 : 260)) * 100, dueDate: day, paidAt: day, method: pick(['PIX', 'DINHEIRO', 'CARTAO_DEBITO']), createdByName: 'Pedro Atendimento' });
    }
    // Meses anteriores: pedidos maiores já recebidos (o protótipo só guarda os pedidos das últimas semanas).
    if (m < 0) {
      for (let k = 0; k < (weak ? 3 : 9); k++) {
        const day = shift(first, Math.floor(r() * 27));
        add({ kind: 'RECEITA', status: 'PAGO', description: pick(['Camisetas do time', 'Banners da loja', 'Cartões de visita', 'Cardápios', 'Agendas personalizadas']), category: 'Vendas', amountCents: Math.round(300 + r() * 1200) * 100, dueDate: day, paidAt: day, method: pick(METHODS), customer: { name: pick(['Padaria Pão Quente', 'Academia Força Total', 'Clínica Sorriso', 'Colégio Dom Bosco', 'Ótica Visão', 'Pet Shop Amigo']) } });
      }
    }
    const fixed: [string, string, number, number][] = [
      ['Aluguel da loja', 'Aluguel', 180000, 5], ['Salário Pedro', 'Salários', 160000, 5], ['Salário Rita', 'Salários', 160000, 5],
      ['Conta de luz (Equatorial)', 'Energia', weak ? 98000 : 42000, 10], ['Internet fibra', 'Internet e telefone', 11990, 15], ['DAS MEI', 'Impostos (DAS/MEI)', 7600, 20],
    ];
    for (const [desc, cat, cents, dd] of fixed) {
      const due = sameDayIn(first.slice(0, 8) + String(dd).padStart(2, '0'), 0);
      const late = due < today;
      // Normal: a internet deste mês está vencida (para mostrar o aviso). Mês fraco: luz e aluguel também.
      const overdue = m === 0 && late && (desc === 'Internet fibra' || (weak && (cat === 'Energia' || cat === 'Aluguel')));
      add({ kind: 'DESPESA', status: late && !overdue ? 'PAGO' : 'PENDENTE', description: desc, category: cat, amountCents: cents, dueDate: due, paidAt: late && !overdue ? due : null, method: late && !overdue ? pick(['PIX', 'BOLETO']) : null });
    }
    for (let k = 0; k < (weak ? 6 : 3); k++) {
      const due = shift(first, 3 + Math.floor(r() * 24));
      const late = due < today;
      add({ kind: 'DESPESA', status: late ? 'PAGO' : 'PENDENTE', description: pick(['Papel couché e sulfite', 'Tinta sublimática', 'Lona para banner', 'Camisetas lisas (lote)', 'Vinil adesivo']), category: 'Insumos (papel, tinta, lona)', amountCents: Math.round((weak ? 900 : 300) + r() * 600) * 100, dueDate: due, paidAt: late ? due : null, method: late ? pick(['PIX', 'BOLETO', 'CARTAO_CREDITO']) : null });
    }
  }
  // Uma conta antiga esquecida: vencida no mês passado (aparece no aviso mesmo olhando outro mês).
  add({ kind: 'RECEITA', status: 'PENDENTE', description: 'Restante: faixas de formatura', category: 'Vendas', amountCents: 38000, dueDate: shift(today, -19), customer: { name: 'Colégio Dom Bosco' } });
  // Um estorno de exemplo.
  const est = list.find((e) => e.kind === 'RECEITA' && e.status === 'PAGO' && e.paidAt! < today);
  if (est) {
    est.reversedBy = { id: `f${n + 1}` };
    add({ kind: 'DESPESA', status: 'PAGO', description: `Estorno: ${est.description}`, category: 'Estorno', amountCents: est.amountCents, dueDate: est.paidAt!, paidAt: est.paidAt!, method: est.method, reversalOfId: est.id, reversalNote: 'Pix recebido em duplicidade, devolvido ao cliente.', customer: est.customer });
  }
  return list;
}

const KEY = 'crm-mock-financeiro';
function load(scenario: Scenario): MockEntry[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as { scenario: string; list: MockEntry[] }; if (v.scenario === scenario) return v.list; }
  } catch { /* começa de novo */ }
  return generate(scenario);
}
function save(scenario: Scenario, list: MockEntry[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ scenario, list })); } catch { /* ignora */ }
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isLate = (e: MockEntry, today: string) => e.status === 'PENDENTE' && e.dueDate < today;
const PAGE = 20;

interface Body { kind?: string; description?: string; category?: string; amountCents?: number; dueDate?: string; paid?: boolean; method?: string; paidAt?: string; orderId?: string; repeatMonths?: number; reason?: string }

export function financeApi(route: string, method: string, q: URLSearchParams, body: Body, scenario: Scenario, perms: string[], userName: string) {
  const need = (p: string) => { if (!perms.includes(p)) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.'); };
  need('financeiro:ver');
  const list = load(scenario);
  const today = todayYmd();

  if (route === '/api/finance/entries' && method === 'GET') {
    const mes = q.get('mes') ?? today.slice(0, 7);
    const situacao = q.get('situacao') ?? '';
    const tipo = q.get('tipo') ?? '';
    const busca = norm((q.get('busca') ?? '').trim());
    const ofMonth = list.filter((e) => e.dueDate.startsWith(mes));
    let rows = situacao === 'VENCIDO' ? list.filter((e) => isLate(e, today)) : ofMonth;
    if (tipo) rows = rows.filter((e) => e.kind === tipo);
    if (situacao === 'PENDENTE') rows = rows.filter((e) => e.status === 'PENDENTE');
    if (situacao === 'PAGO') rows = rows.filter((e) => e.status === 'PAGO');
    if (situacao === 'ESTORNADO') rows = rows.filter((e) => e.status === 'ESTORNADO' || e.reversedBy || e.reversalOfId);
    if (busca) rows = rows.filter((e) => norm(`${e.description} ${e.category} ${e.customer?.name ?? ''} ${e.order ? '#' + e.order.number : ''}`).includes(busca));
    rows = [...rows].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id, undefined, { numeric: true }));
    // Resumo do mês pelo dinheiro que entrou e saiu de verdade (data do pagamento).
    const paidIn = list.filter((e) => e.status === 'PAGO' && e.paidAt?.startsWith(mes));
    const sum = (a: MockEntry[]) => a.reduce((s, e) => s + e.amountCents, 0);
    const late = list.filter((e) => isLate(e, today));
    const resumo = {
      recebidoCents: sum(paidIn.filter((e) => e.kind === 'RECEITA')),
      pagoCents: sum(paidIn.filter((e) => e.kind === 'DESPESA')),
      aReceberCents: sum(ofMonth.filter((e) => e.kind === 'RECEITA' && e.status === 'PENDENTE')),
      aPagarCents: sum(ofMonth.filter((e) => e.kind === 'DESPESA' && e.status === 'PENDENTE')),
      vencidos: { total: late.length, receberCents: sum(late.filter((e) => e.kind === 'RECEITA')), pagarCents: sum(late.filter((e) => e.kind === 'DESPESA')) },
    };
    const todos = q.get('todos') === '1';
    const pagina = Math.max(1, Number(q.get('pagina') ?? 1));
    return { total: rows.length, pageSize: PAGE, rows: todos ? rows : rows.slice((pagina - 1) * PAGE, pagina * PAGE), resumo };
  }

  if (route === '/api/finance/pedidos' && method === 'GET') {
    // Pedidos para ligar a um recebimento: busca por número ou cliente e mostra quanto falta receber.
    const busca = norm((q.get('busca') ?? '').replace('#', '').trim());
    if (!busca) return [];
    return mockOrderList(scenario)
      .filter((o) => o.status !== 'CANCELADO' && (String(o.number).startsWith(busca) || norm(o.customer.name).includes(busca)))
      .slice(0, 6)
      .map((o) => {
        const linked = list.filter((e) => e.order?.id === o.id && e.kind === 'RECEITA' && !e.reversedBy && e.status !== 'ESTORNADO');
        const received = linked.filter((e) => e.status === 'PAGO').reduce((s, e) => s + e.amountCents, 0);
        const scheduled = linked.filter((e) => e.status === 'PENDENTE').reduce((s, e) => s + e.amountCents, 0);
        return { id: o.id, number: o.number, customer: o.customer, status: o.status, totalCents: o.totalCents, receivedCents: received, scheduledCents: scheduled, openCents: Math.max(0, o.totalCents - received - scheduled) };
      });
  }

  if (route === '/api/finance/entries' && method === 'POST') {
    need('financeiro:editar');
    const kind = body.kind === 'DESPESA' ? 'DESPESA' : 'RECEITA';
    const description = (body.description ?? '').trim();
    if (description.length < 2) throw new ApiError(400, 'Escreva a descrição (ex.: Conta de luz).');
    if (!(CATEGORIES[kind] as readonly string[]).includes(body.category ?? '')) throw new ApiError(400, 'Escolha a categoria.');
    const amount = body.amountCents ?? 0;
    if (!Number.isInteger(amount) || amount <= 0) throw new ApiError(400, 'Informe um valor maior que zero.');
    if (amount > 100_000_000) throw new ApiError(400, 'Valor alto demais. Confira se não digitou zeros a mais.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate ?? '')) throw new ApiError(400, 'Informe o vencimento.');
    const repeat = Math.floor(body.repeatMonths ?? 1);
    if (repeat < 1 || repeat > 12) throw new ApiError(400, 'Repetir de 1 a 12 meses.');
    if (body.paid) {
      if (!body.method || !(METHODS as readonly string[]).includes(body.method)) throw new ApiError(400, 'Informe a forma de pagamento.');
      if (!body.paidAt || body.paidAt > today) throw new ApiError(400, 'A data do pagamento não pode ser no futuro.');
    }
    let order: MockEntry['order'] = null; let customer: MockEntry['customer'] = null;
    if (body.orderId) {
      const o = mockOrderList(scenario).find((x) => x.id === body.orderId);
      if (!o || o.status === 'CANCELADO') throw new ApiError(400, 'Pedido não encontrado ou cancelado.');
      if (kind !== 'RECEITA') throw new ApiError(400, 'Só receitas podem ser ligadas a um pedido.');
      order = { id: o.id, number: o.number }; customer = { name: o.customer.name };
    }
    const now = new Date().toISOString();
    const created: MockEntry[] = [];
    for (let i = 0; i < repeat; i++) {
      const paid = !!body.paid && i === 0;
      const e: MockEntry = {
        id: `f${Date.now()}${i}`, kind, status: paid ? 'PAGO' : 'PENDENTE', description: repeat > 1 ? `${description} (${i + 1}/${repeat})` : description,
        category: body.category!, amountCents: amount, method: paid ? body.method! : null, dueDate: sameDayIn(body.dueDate!, i), paidAt: paid ? body.paidAt! : null,
        customer, order, reversalOfId: null, reversalNote: null, reversedBy: null, createdByName: userName, createdAt: now,
      };
      list.push(e); created.push(e);
    }
    save(scenario, list);
    return { criados: created.length, rows: created };
  }

  const m = route.match(/^\/api\/finance\/entries\/([^/]+)\/(pay|reverse)$/);
  const e = m && list.find((x) => x.id === m[1]);
  if (!m || !e) throw new ApiError(404, 'Lançamento não encontrado.');
  if (m[2] === 'pay' && method === 'POST') {
    need('financeiro:editar');
    if (e.status !== 'PENDENTE') throw new ApiError(409, 'Este lançamento já foi pago ou cancelado. Atualize a tela.');
    if (!body.method || !(METHODS as readonly string[]).includes(body.method)) throw new ApiError(400, 'Informe a forma de pagamento.');
    const paidAt = body.paidAt ?? today;
    if (paidAt > today) throw new ApiError(400, 'A data do pagamento não pode ser no futuro.');
    e.status = 'PAGO'; e.method = body.method; e.paidAt = paidAt;
    save(scenario, list);
    return e;
  }
  if (m[2] === 'reverse' && method === 'POST') {
    need('financeiro:estornar');
    const reason = (body.reason ?? '').trim();
    if (reason.length < 5) throw new ApiError(400, 'Explique o motivo (mínimo 5 letras).');
    if (e.reversalOfId) throw new ApiError(409, 'Um estorno não pode ser estornado.');
    if (e.status === 'ESTORNADO' || e.reversedBy) throw new ApiError(409, 'Lançamento já cancelado ou estornado.');
    if (e.status === 'PENDENTE') { e.status = 'ESTORNADO'; e.reversalNote = reason; save(scenario, list); return e; }
    const c: MockEntry = {
      ...e, id: `f${Date.now()}`, kind: e.kind === 'RECEITA' ? 'DESPESA' : 'RECEITA', description: `Estorno: ${e.description}`.slice(0, 200), category: 'Estorno',
      dueDate: today, paidAt: today, reversalOfId: e.id, reversalNote: reason, reversedBy: null, createdByName: userName, createdAt: new Date().toISOString(),
    };
    e.reversedBy = { id: c.id };
    list.push(c); save(scenario, list);
    return c;
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}

/** Recebimentos já pagos de um pedido (sem os estornados). Usado pelo recibo. */
export function orderPaidEntries(scenario: Scenario, orderId: string) {
  return load(scenario).filter((e) => e.kind === 'RECEITA' && e.order?.id === orderId && e.status === 'PAGO' && !e.reversedBy && !e.reversalOfId)
    .sort((a, b) => (a.paidAt ?? '').localeCompare(b.paidAt ?? '') || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** Dá baixa no que falta do pedido: paga os lançamentos pendentes dele e, se ainda faltar, lança a diferença. */
export function receiveOrderRest(scenario: Scenario, order: { id: string; number: number; customer: { name: string }; totalCents: number }, method: string, userName: string) {
  if (!(METHODS as readonly string[]).includes(method)) throw new ApiError(400, 'Informe a forma de pagamento.');
  const list = load(scenario);
  const today = todayYmd();
  const mine = list.filter((e) => e.kind === 'RECEITA' && e.order?.id === order.id && !e.reversedBy && !e.reversalOfId);
  for (const e of mine) if (e.status === 'PENDENTE') { e.status = 'PAGO'; e.method = method; e.paidAt = today; }
  const paid = mine.filter((e) => e.status === 'PAGO').reduce((s, e) => s + e.amountCents, 0);
  const rest = order.totalCents - paid;
  if (rest > 0) {
    list.push({
      id: `f${Date.now()}`, kind: 'RECEITA', status: 'PAGO', description: paid ? `Restante pedido #${order.number}` : `Pedido #${order.number}`, category: 'Vendas',
      amountCents: rest, method, dueDate: today, paidAt: today, customer: { name: order.customer.name }, order: { id: order.id, number: order.number },
      reversalOfId: null, reversalNote: null, reversedBy: null, createdByName: userName, createdAt: new Date().toISOString(),
    });
  }
  save(scenario, list);
}
