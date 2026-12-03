/**
 * Lembrete de recompra do protótipo. Para cada cliente e produto comprado 2 vezes ou mais, o CRM calcula
 * o intervalo médio entre as compras e avisa quando está chegando a hora de oferecer de novo.
 * Os pedidos do quadro são recentes (últimas semanas); por isso o exemplo traz também compras antigas
 * de alguns clientes (no sistema real, isso sai do histórico de pedidos).
 */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';
import { mockOrderList } from './orders';
import { mockCustomersFull } from './customers';
import { productStore } from './products';

interface Purchase { customerId: string; productId: string; date: string; quantity: number; orderNumber: number | null }
interface Mark { action: 'ofereci' | 'nao'; until: string | null; at: string; by: string }

const DAY = 86400000;
const ymd = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(t));
const today = () => ymd(Date.now());
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY);
const addDays = (d: string, n: number) => ymd(Date.parse(d + 'T12:00:00Z') + n * DAY);
const KEY = 'crm-mock-recompra';
const SHOP_NAME = 'ClubGraf';

/** Compras antigas de exemplo: [ordem do cliente, produto, intervalo em dias, vence daqui a N dias, quantidade].
 *  Os 7 primeiros vão para clientes que autorizaram promoções; os 2 últimos para quem não autorizou (mostra a regra da LGPD). */
const SEED: [number, string, number, number, number][] = [
  [0, 'Bloco 10x14 cm sulfite 75g impressão p/b 100 lâminas', 90, -3, 10],
  [1, 'Cartão de visita couchê 300g', 120, 0, 1000],
  [2, 'Adesivo vinil com impressão', 60, 2, 4],
  [3, 'Rótulo adesivo vinil com recorte eletrônico', 45, -8, 500],
  [4, 'Panfleto couchê 90g 14x20 cm', 30, 5, 2000],
  [5, 'Impressão colorida A4 sulfite 75g', 30, -1, 200],
  [6, 'Caneta plástica personalizada', 180, 6, 300],
  [7, 'Bloco 14x20 cm sulfite 75g impressão p/b 100 lâminas', 90, 25, 5],
  [8, 'Banner em Lona com acabamento', 365, -40, 1],
];

function marks(): Record<string, Mark> { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}'); } catch { return {}; } }
function saveMarks(m: Record<string, Mark>) { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignora */ } }

function purchases(scenario: Scenario, all: ReturnType<typeof mockCustomersFull>): Purchase[] {
  const prods = productStore();
  const out: Purchase[] = [];
  for (const o of mockOrderList(scenario)) {
    if (o.status !== 'ENTREGUE') continue;
    for (const i of o.items) out.push({ customerId: o.customer.id, productId: i.productId, date: ymd(new Date(o.createdAt).getTime()), quantity: i.quantity, orderNumber: o.number });
  }
  const live = all.filter((c) => !c.anonymized);
  const yes = live.filter((c) => c.marketingConsent && c.phone);
  const no = live.filter((c) => !c.marketingConsent);
  const t = today();
  for (const [ci, name, interval, dueIn, qty] of SEED) {
    const c = ci < 7 ? yes[ci] : no[ci - 7];
    const p = prods.find((x) => x.name === name);
    if (!c || !p) continue;
    const last = addDays(t, dueIn - interval);
    for (let k = 2; k >= 0; k--) out.push({ customerId: c.id, productId: p.id, date: addDays(last, -k * interval + (k === 1 ? 3 : 0)), quantity: qty, orderNumber: null });
  }
  return out;
}

export function repurchaseApi(route: string, method: string, scenario: Scenario, perms: string[], userName: string) {
  if (!perms.includes('clientes:ver')) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.');
  const t = today();
  const m = marks();
  const prods = productStore();
  const customers = mockCustomersFull(scenario);
  const byId = new Map(customers.map((c) => [c.id, c]));
  const groups = new Map<string, Purchase[]>();
  for (const p of purchases(scenario, customers)) {
    const k = `${p.customerId}:${p.productId}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const rows = [...groups.entries()].flatMap(([key, ps]) => {
    const dates = [...new Set(ps.map((p) => p.date))].sort();
    if (dates.length < 2) return []; // com uma compra só, ainda não dá para saber o ritmo do cliente
    const gaps = dates.slice(1).map((d, i) => days(dates[i]!, d));
    const interval = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
    if (interval < 7) return [];
    const last = dates.at(-1)!;
    const next = addDays(last, interval);
    const lateBy = days(next, t); // positivo = já passou da hora
    if (lateBy < -7 || lateBy > 60) return [];
    const mark = m[key];
    if (mark && (mark.action === 'nao' || (mark.until && mark.until > t))) return [];
    const c = byId.get(ps[0]!.customerId);
    const p = prods.find((x) => x.id === ps[0]!.productId);
    if (!c || c.anonymized || !p || !p.active) return [];
    const lastP = ps.filter((x) => x.date === last).at(-1)!;
    return [{
      key, interval, lastDate: last, nextDate: next, lateBy, times: dates.length, lastQuantity: lastP.quantity, lastOrderNumber: lastP.orderNumber,
      customer: { id: c.id, name: c.name, hasPhone: !!c.phone, consent: c.marketingConsent },
      product: { id: p.id, name: p.name, priceCents: p.priceCents },
      offeredAt: mark?.action === 'ofereci' ? mark.at : null,
    }];
  }).sort((a, b) => b.lateBy - a.lateBy);

  if (route === '/api/repurchase' && method === 'GET') return { total: rows.length, rows };

  const mm = route.match(/^\/api\/repurchase\/([^/]+)\/(offer|dismiss)$/);
  if (!mm || method !== 'POST') throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
  if (!perms.includes('clientes:editar')) throw new ApiError(403, 'Seu perfil não pode registrar contato com o cliente.');
  const key = decodeURIComponent(mm[1]!);
  const row = rows.find((r) => r.key === key);
  if (!row) throw new ApiError(404, 'Lembrete não encontrado. Atualize a tela.');
  if (mm[2] === 'dismiss') {
    m[key] = { action: 'nao', until: null, at: new Date().toISOString(), by: userName };
    saveMarks(m);
    return { ok: true };
  }
  // Oferecer: LGPD, só com autorização de promoções e WhatsApp no cadastro.
  const c = byId.get(row.customer.id)!;
  if (!c.marketingConsent) throw new ApiError(409, `${c.name} não autorizou receber promoções. Ofereça quando o cliente entrar em contato.`);
  if (!c.phone) throw new ApiError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
  m[key] = { action: 'ofereci', until: addDays(t, 15), at: new Date().toISOString(), by: userName };
  saveMarks(m);
  const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
  const months = Math.max(1, Math.round(row.interval / 30));
  const message = `Olá, ${first}! Aqui é da ${SHOP_NAME}. Faz uns ${row.interval < 60 ? `${row.interval} dias` : `${months} meses`} que você levou ${row.product.name} (${row.lastQuantity.toLocaleString('pt-BR')} un.). Quer que a gente prepare de novo, igual da última vez? Se preferir não receber esse tipo de aviso, é só responder SAIR.`;
  return { ok: true, message, waUrl: `https://wa.me/55${c.phone}?text=${encodeURIComponent(message)}` };
}
