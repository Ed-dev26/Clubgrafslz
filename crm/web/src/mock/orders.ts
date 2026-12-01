/** Pedidos falsos do protótipo (fase 3). Ficam só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';
import { mockCustomerList } from './customers';
import { allowedMoves, FLOW } from '../lib/orderFlow';

export const MOCK_PRODUCTS = [
  ['Camiseta Personalizada', 'Camisas e Bonés', 4990, 2200, 5], ['Nome e Número em Camisa de Clube', 'Camisas e Bonés', 3500, 1200, 3],
  ['Boné Personalizado', 'Camisas e Bonés', 3990, 1800, 5], ['Impressão de Fotos A4 até A1', 'Impressão e Fotos', 990, 300, 1],
  ['Revelação de Fotografias (20 un.)', 'Impressão e Fotos', 2490, 900, 1], ['Cartão de Visita (500 un.)', 'Cartão de Visita', 6990, 2500, 3],
  ['Cartão de Visita (1000 un.)', 'Cartão de Visita', 9990, 3600, 3], ['Adesivos Personalizados (100 un.)', 'Adesivos e Etiquetas', 3990, 1300, 3],
  ['Etiquetas Escolares (cartela)', 'Adesivos e Etiquetas', 2490, 700, 2], ['Banner em Lona', 'Banners e Placas', 5990, 2400, 2],
  ['Placa em PVC/ACM', 'Banners e Placas', 8990, 4000, 4], ['Panfletos e Folders (1000 un.)', 'Blocos e Cardápios', 14990, 6500, 4],
  ['Cardápio (5 un.)', 'Blocos e Cardápios', 7990, 3000, 3], ['Agenda Capa Dura', 'Blocos e Cardápios', 6990, 3100, 7],
].map(([name, category, priceCents, costCents, leadDays], i) => ({ id: `p${i + 1}`, name: name as string, category: category as string, priceCents: priceCents as number, costCents: costCents as number, leadDays: leadDays as number, active: true }));

const LABEL: Record<string, string> = { ORCAMENTO: 'Orçamento', ARTE: 'Arte', APROVACAO: 'Aprovação', PRODUCAO: 'Produção', PRONTO: 'Pronto', ENTREGUE: 'Entregue', CANCELADO: 'Cancelado' };

interface Item { productId: string; quantity: number; unitPriceCents: number; product: { name: string } }
interface History { at: string; userName: string; from: string | null; to: string; note?: string | null }
export interface MockOrder {
  id: string; number: number; status: string; customer: { id: string; name: string }; items: Item[];
  subtotalCents: number; discountCents: number; discountReason: string | null; totalCents: number;
  dueDate: string | null; notes: string | null; createdAt: string; updatedAt: string; history: History[];
}

function rand(seed: number) { let x = seed; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); }
const day = 86400000;
const NOTES = ['Arte enviada pelo WhatsApp.', 'Cliente quer cor azul royal.', 'Retirar na loja.', 'Entregar no centro.', null, null, null];

function generate(count: number, lateMany: boolean, scenario: Scenario): MockOrder[] {
  const r = rand(count + 3);
  const customers = mockCustomerList(scenario);
  if (!customers.length) return [];
  const list: MockOrder[] = [];
  for (let i = 0; i < count; i++) {
    const c = customers[Math.floor(r() * customers.length)]!;
    const items: Item[] = Array.from({ length: 1 + Math.floor(r() * 3) }, () => {
      const p = MOCK_PRODUCTS[Math.floor(r() * MOCK_PRODUCTS.length)]!;
      return { productId: p.id, quantity: 1 + Math.floor(r() * 4), unitPriceCents: p.priceCents, product: { name: p.name } };
    });
    const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPriceCents, 0);
    const discount = r() < 0.15 ? Math.round(subtotal * 0.1) : 0;
    const age = Math.floor(r() * 25);
    const created = new Date(Date.now() - age * day - Math.floor(r() * 8) * 3600000);
    const stageIdx = Math.min(5, Math.floor(r() * 7));
    const status = r() < 0.04 ? 'CANCELADO' : FLOW[stageIdx]!;
    const lead = Math.max(...items.map((it) => MOCK_PRODUCTS.find((p) => p.id === it.productId)!.leadDays));
    // Pedidos em andamento: prazo de hoje até a próxima semana. Entregues: prazo pelo produto.
    let due = status === 'ENTREGUE' || status === 'CANCELADO' ? new Date(created.getTime() + lead * day) : new Date(Date.now() + Math.floor(r() * 7) * day);
    const lateChance = lateMany ? 0.35 : 0.06;
    if (status !== 'ENTREGUE' && status !== 'CANCELADO' && r() < lateChance) due = new Date(Date.now() - (1 + Math.floor(r() * 4)) * day);
    const history: History[] = [{ at: created.toISOString(), userName: 'Pedro Atendimento', from: null, to: 'ORCAMENTO' }];
    for (let k = 1; k <= (status === 'CANCELADO' ? 1 : stageIdx); k++) {
      history.push({ at: new Date(created.getTime() + k * 0.6 * day).toISOString(), userName: k >= 3 ? 'Rita Produção' : 'Pedro Atendimento', from: FLOW[k - 1]!, to: status === 'CANCELADO' ? 'CANCELADO' : FLOW[k]!, note: status === 'CANCELADO' ? 'Cliente desistiu.' : null });
    }
    list.push({
      id: `o${i + 1}`, number: 1001 + i, status, customer: { id: c.id, name: c.name }, items,
      subtotalCents: subtotal, discountCents: discount, discountReason: discount ? 'Cliente fiel (10%)' : null, totalCents: subtotal - discount,
      dueDate: due.toISOString(), notes: NOTES[Math.floor(r() * NOTES.length)]!, createdAt: created.toISOString(),
      updatedAt: history.at(-1)!.at, history,
    });
  }
  return list;
}

const KEY = 'crm-mock-pedidos';
export function mockOrderList(scenario: Scenario): MockOrder[] { return load(scenario); }
function load(scenario: Scenario): MockOrder[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as { scenario: string; list: MockOrder[] }; if (v.scenario === scenario) return v.list; }
  } catch { /* começa de novo */ }
  const count = scenario === 'sem-dados' ? 0 : scenario === 'muitos-clientes' ? 320 : 34;
  return generate(count, scenario === 'mes-fraco', scenario);
}
function save(scenario: Scenario, list: MockOrder[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ scenario, list })); } catch { /* ignora */ }
}

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const summary = ({ history, ...o }: MockOrder) => o;
/** Produção não vê valores (igual ao painel). */
function forRole<T extends Partial<MockOrder>>(o: T, perms: string[]): T {
  if (perms.includes('pedidos:editar')) return o;
  const { totalCents, subtotalCents, discountCents, discountReason, ...rest } = o;
  void totalCents; void subtotalCents; void discountCents; void discountReason;
  return { ...rest, items: (o.items ?? []).map(({ unitPriceCents, ...i }) => { void unitPriceCents; return i; }) } as unknown as T;
}

interface Body { customerId?: string; dueDate?: string; notes?: string; discountCents?: number; discountReason?: string; items?: { productId: string; quantity: number }[]; status?: string; reason?: string }

export function ordersApi(route: string, method: string, query: URLSearchParams, body: Body, scenario: Scenario, perms: string[], userName: string) {
  const need = (p: string) => { if (!perms.includes(p)) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.'); };
  need('pedidos:ver');
  const list = load(scenario);

  if (route === '/api/products' && method === 'GET') {
    const showCost = perms.includes('financeiro:ver');
    return MOCK_PRODUCTS.map(({ costCents, ...p }) => (showCost ? { ...p, costCents } : p));
  }
  if (route === '/api/orders' && method === 'GET') {
    void query;
    const open = list.filter((o) => o.status !== 'ENTREGUE' && o.status !== 'CANCELADO').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const done = list.filter((o) => o.status === 'ENTREGUE').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
    const rows = [...open, ...done].map((o) => forRole(summary(o), perms));
    return { total: rows.length, rows };
  }
  if (route === '/api/orders' && method === 'POST') {
    need('pedidos:editar');
    const c = mockCustomerList(scenario).find((x) => x.id === body.customerId);
    if (!c) throw new ApiError(400, 'Escolha o cliente.');
    const raw = (body.items ?? []).filter((i) => i.productId);
    if (!raw.length) throw new ApiError(400, 'Adicione pelo menos um produto.');
    const items: Item[] = raw.map((i) => {
      const p = MOCK_PRODUCTS.find((x) => x.id === i.productId);
      if (!p) throw new ApiError(400, 'Produto inválido ou inativo.');
      if (!Number.isInteger(i.quantity) || i.quantity < 1) throw new ApiError(400, 'Quantidade precisa ser 1 ou mais.');
      return { productId: p.id, quantity: i.quantity, unitPriceCents: p.priceCents, product: { name: p.name } };
    });
    const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPriceCents, 0);
    const discount = Math.round(body.discountCents ?? 0);
    if (discount < 0 || discount > subtotal) throw new ApiError(400, 'O desconto não pode ser maior que o valor do pedido.');
    if (discount > 0 && !(body.discountReason ?? '').trim()) throw new ApiError(400, 'Informe o motivo do desconto.');
    const today = new Date(new Date().toDateString());
    if (body.dueDate && new Date(body.dueDate + 'T12:00:00') < today) throw new ApiError(400, 'O prazo não pode ser uma data que já passou.');
    const now = new Date().toISOString();
    const o: MockOrder = {
      id: `o${Date.now()}`, number: Math.max(1000, ...list.map((x) => x.number)) + 1, status: 'ORCAMENTO', customer: { id: c.id, name: c.name }, items,
      subtotalCents: subtotal, discountCents: discount, discountReason: discount ? body.discountReason!.trim() : null, totalCents: subtotal - discount,
      dueDate: body.dueDate ? new Date(body.dueDate + 'T12:00:00').toISOString() : null, notes: (body.notes ?? '').trim() || null,
      createdAt: now, updatedAt: now, history: [{ at: now, userName, from: null, to: 'ORCAMENTO' }],
    };
    list.push(o); save(scenario, list);
    return summary(o);
  }
  const m = route.match(/^\/api\/orders\/([^/]+)(\/status)?$/);
  const o = m && list.find((x) => x.id === m[1]);
  if (!m || !o) throw new ApiError(404, 'Pedido não encontrado.');
  if (!m[2] && method === 'GET') return forRole({ ...o }, perms);
  if (m[2] && method === 'PATCH') {
    const to = body.status ?? '';
    if (o.status === 'ENTREGUE' || o.status === 'CANCELADO') throw new ApiError(409, 'Pedido encerrado não muda de etapa.');
    if (!allowedMoves(o.status, perms).includes(to)) {
      throw new ApiError(perms.includes('pedidos:editar') ? 400 : 403, perms.includes('pedidos:editar')
        ? `Não dá para ir de ${LABEL[o.status]} direto para ${LABEL[to] ?? to}. Avance uma etapa por vez.`
        : 'Seu perfil só pode começar a produção, marcar como pronto ou voltar para produção.');
    }
    const reason = (body.reason ?? '').trim();
    if (to === 'CANCELADO' && reason.length < 3) throw new ApiError(400, 'Informe o motivo do cancelamento.');
    const back = FLOW.indexOf(to as (typeof FLOW)[number]) < FLOW.indexOf(o.status as (typeof FLOW)[number]);
    if (back && reason.length < 3) throw new ApiError(400, 'Informe por que o pedido está voltando de etapa.');
    o.history.push({ at: new Date().toISOString(), userName, from: o.status, to, note: reason || null });
    o.status = to; o.updatedAt = new Date().toISOString();
    save(scenario, list);
    return forRole(summary(o), perms);
  }
  void brl;
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}
