/**
 * Orçamentos do protótipo: prévia, versões e envio por link (WhatsApp e e-mail).
 * A "caixa na nuvem" é simulada no próprio navegador (localStorage), para o link abrir em outra aba.
 */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';
import { mockOrderList } from './orders';
import { productStore } from './products';
import { mockCustomerById } from './customers';
import { buildQuote, defaultSettings, LINK_DAYS, METHODS, quoteKey, type QuoteSettings } from '../lib/quote/build';
import { quoteTotals, type QuoteData } from '../lib/quote/html';
import { paymentRule } from '../lib/payment';

export interface PublishedQuote { data: QuoteData; expiresAt: string; openedAt: string | null; createdAt: string }
interface Version { version: number; at: string; by: string; totalCents: number; key: string; token: string; expiresAt: string }
interface Send { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; version: number; token: string; status: 'ENVIADO' | 'NA_FILA' }
interface Rec { settings: QuoteSettings; versions: Version[]; sends: Send[] }

const KEY = 'crm-mock-orcamentos';
export const LINKS_KEY = 'crm-mock-links';
const SHOP_PHONE = '5598981572897';

function store(scenario: Scenario): Record<string, Rec> {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v[scenario] ?? {}; } catch { return {}; }
}
function saveStore(scenario: Scenario, data: Record<string, Rec>) {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); v[scenario] = data; localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignora */ }
}
export function readLinks(): Record<string, PublishedQuote> {
  try { return JSON.parse(localStorage.getItem(LINKS_KEY) ?? '{}'); } catch { return {}; }
}
export function writeLinks(l: Record<string, PublishedQuote>) {
  try { localStorage.setItem(LINKS_KEY, JSON.stringify(l)); } catch { /* ignora */ }
}

function token() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = new Uint8Array(22);
  crypto.getRandomValues(b);
  return [...b].map((x) => abc[x % abc.length]).join('');
}
export const linkFor = (t: string) => `${location.origin}${location.pathname}#/o/${t}`;
const dBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;

function cleanSettings(b: Partial<QuoteSettings> | undefined, base: QuoteSettings): QuoteSettings {
  const s = { ...base, ...(b ?? {}) };
  if (![7, 15, 30].includes(Number(s.validDays))) throw new ApiError(400, 'Validade inválida.');
  if (!METHODS.includes(s.method)) throw new ApiError(400, 'Forma de pagamento inválida.');
  if (s.condition !== '50' && s.condition !== '100') throw new ApiError(400, 'Condição de pagamento inválida.');
  const ship = Math.round(Number(s.shippingCents));
  if (!Number.isFinite(ship) || ship < 0 || ship > 10_000_00) throw new ApiError(400, 'Valor da entrega inválido.');
  const deadline = String(s.deadline ?? '').trim();
  if (deadline.length > 60) throw new ApiError(400, 'Prazo de entrega muito longo (até 60 letras).');
  const notes = (s.notes ?? []).map((n) => String(n).trim()).filter(Boolean);
  if (notes.length > 12) throw new ApiError(400, 'Use no máximo 12 observações.');
  if (notes.some((n) => n.length > 240)) throw new ApiError(400, 'Cada observação pode ter até 240 letras.');
  return { validDays: Number(s.validDays), deadline, condition: s.condition, method: s.method, shippingCents: ship, notes };
}
/** Regra da gráfica: abaixo de R$ 150 é tudo adiantado; o servidor corrige mesmo se a tela mandar 50%. */
function applyRule(s: QuoteSettings, o: { items: { quantity: number; unitPriceCents: number }[]; discountCents: number }): QuoteSettings {
  const t = o.items.reduce((a, i) => a + i.quantity * i.unitPriceCents, 0) - o.discountCents + s.shippingCents;
  return paymentRule(t).condition === '100' ? { ...s, condition: '100' } : s;
}

export function quotesApi(route: string, method: string, body: Record<string, unknown>, scenario: Scenario, perms: string[], userName: string) {
  if (!perms.includes('pedidos:editar')) throw new ApiError(403, 'Seu perfil não tem acesso a orçamentos.');
  const m = route.match(/^\/api\/orders\/([^/]+)\/quote(\/send)?$/);
  const found = m && mockOrderList(scenario).find((o) => o.id === m[1]);
  if (!m || !found) throw new ApiError(404, 'Pedido não encontrado.');
  // Unidade e descrição padrão vêm do cadastro do produto.
  const prods = productStore();
  const order = { ...found, items: found.items.map((i) => { const p = prods.find((x) => x.id === i.productId); return { ...i, product: { name: i.product.name, unit: p?.unit ?? 'UN', description: p?.description ?? null } }; }) };
  const c = mockCustomerById(scenario, order.customer.id);
  if (!c) throw new ApiError(404, 'Cliente do pedido não encontrado.');
  if (c.anonymized) throw new ApiError(409, 'Este cliente foi anonimizado (LGPD). Não dá para gerar orçamento.');
  if (order.status === 'CANCELADO') throw new ApiError(409, 'Pedido cancelado não gera orçamento.');

  const all = store(scenario);
  const rec: Rec = all[order.id] ?? { settings: defaultSettings(order), versions: [], sends: [] };
  const customer = { name: c.name, type: c.type, document: c.document, city: c.city, email: c.email };
  const view = () => {
    const links = readLinks();
    return {
      order: { id: order.id, number: order.number, status: order.status, dueDate: order.dueDate, discountCents: order.discountCents, items: order.items },
      customer: { ...customer, phone: c.phone ? maskPhone(c.phone) : null, hasPhone: !!c.phone },
      settings: rec.settings,
      versions: rec.versions.map(({ key, ...v }) => ({ ...v, key })),
      sends: [...rec.sends].reverse().map((s) => ({ ...s, link: linkFor(s.token), openedAt: links[s.token]?.openedAt ?? null, expiresAt: rec.versions.find((v) => v.token === s.token)?.expiresAt ?? null })),
      internet: scenario !== 'sem-internet',
    };
  };

  if (!m[2] && method === 'GET') { seedExpiredExample(buildQuote(order, customer, rec.settings, 1, new Date().toISOString())); return view(); }
  if (!m[2] && method === 'PUT') {
    rec.settings = applyRule(cleanSettings(body as Partial<QuoteSettings>, rec.settings), order);
    all[order.id] = rec; saveStore(scenario, all);
    return view();
  }
  if (m[2] && method === 'POST') {
    const channel = body.channel === 'email' ? 'email' : body.channel === 'whatsapp' ? 'whatsapp' : null;
    if (!channel) throw new ApiError(400, 'Escolha WhatsApp ou e-mail.');
    if (channel === 'whatsapp' && !c.phone) throw new ApiError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
    if (channel === 'email' && !c.email) throw new ApiError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
    rec.settings = applyRule(cleanSettings(body.settings as Partial<QuoteSettings>, rec.settings), order);
    const now = new Date().toISOString();
    const last = rec.versions.at(-1);
    const draft = buildQuote(order, customer, rec.settings, (last?.version ?? 0) + 1, now);
    const key = quoteKey(draft, rec.settings.validDays);
    let v = last && last.key === key && new Date(last.expiresAt) > new Date() ? last : null;
    const online = scenario !== 'sem-internet';
    if (!v) {
      v = { version: draft.version, at: now, by: userName, totalCents: quoteTotals(draft).total, key, token: token(), expiresAt: new Date(Date.now() + LINK_DAYS * 86400000).toISOString() };
      rec.versions.push(v);
    }
    // Sem internet o envio fica na fila; ao tentar de novo com internet, o PDF sobe para a nuvem.
    if (online && !readLinks()[v.token]) {
      const l = readLinks();
      l[v.token] = { data: buildQuote(order, customer, rec.settings, v.version, v.at), expiresAt: v.expiresAt, openedAt: null, createdAt: now };
      writeLinks(l);
    }
    if (online) rec.sends.forEach((s) => { if (s.token === v!.token && s.status === 'NA_FILA') s.status = 'ENVIADO'; });
    const to = channel === 'whatsapp' ? maskPhone(c.phone!) : c.email!;
    rec.sends.push({ at: now, by: userName, channel, to, version: v.version, token: v.token, status: online ? 'ENVIADO' : 'NA_FILA' });
    all[order.id] = rec; saveStore(scenario, all);
    const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
    const link = linkFor(v.token);
    const message = `Olá, ${first}! Segue o orçamento nº ${order.number}${v.version > 1 ? ` (versão ${v.version})` : ''} da ClubGraf, no valor de ${brl(v.totalCents)}: ${link}\nVálido até ${dBR(new Date(new Date(v.at).getTime() + rec.settings.validDays * 86400000).toISOString())}. Qualquer dúvida, é só responder aqui.`;
    return {
      ...view(), status: online ? 'ENVIADO' : 'NA_FILA', version: v.version, link, message, to,
      waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${c.phone}?text=${encodeURIComponent(message)}` : null,
    };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}

/** Link de exemplo já vencido, para ver a tela que o cliente recebe depois de 30 dias. */
export function seedExpiredExample(data: QuoteData) {
  const l = readLinks();
  if (l['exemplo-vencido']) return;
  const old = new Date(Date.now() - 40 * 86400000).toISOString();
  l['exemplo-vencido'] = { data: { ...data, date: old }, expiresAt: new Date(Date.now() - 10 * 86400000).toISOString(), openedAt: null, createdAt: old };
  writeLinks(l);
}
export { SHOP_PHONE };
