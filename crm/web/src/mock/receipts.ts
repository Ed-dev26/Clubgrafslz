/**
 * Recibos de pagamento do protótipo. Saem do pedido entregue, com os pagamentos lançados no Financeiro.
 * Numeração própria e sequencial (0001, 0002...). Se os pagamentos do pedido mudarem, o próximo recibo
 * ganha número novo e diz qual substitui. O link para o cliente usa a mesma "caixa na nuvem" do orçamento.
 */
import { ApiError } from '../lib/api';
import { METHOD_LABEL } from '../lib/format';
import type { Scenario } from './config';
import { mockOrderList } from './orders';
import { productStore } from './products';
import { mockCustomerById } from './customers';
import { orderPaidEntries, receiveOrderRest } from './finance';
import { docForQuote, LINK_DAYS, SHOP_ADDRESS } from '../lib/quote/build';
import { receiptNo, receiptTotals, type ReceiptData } from '../lib/receipt/html';

export interface PublishedReceipt { data: ReceiptData; expiresAt: string; openedAt: string | null; createdAt: string }
interface Issued { number: number; at: string; by: string; key: string; token: string; expiresAt: string; paidCents: number }
interface Send { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; number: number; token: string; status: 'ENVIADO' | 'NA_FILA' }
interface Rec { issued: Issued[]; sends: Send[] }
interface Store { seq: number; orders: Record<string, Rec> }

const KEY = 'crm-mock-recibos';
export const RECEIPT_LINKS_KEY = 'crm-mock-recibos-links';

function store(scenario: Scenario): Store {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v[scenario] ?? { seq: 0, orders: {} }; } catch { return { seq: 0, orders: {} }; }
}
function saveStore(scenario: Scenario, data: Store) {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); v[scenario] = data; localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignora */ }
}
export function readReceiptLinks(): Record<string, PublishedReceipt> {
  try { return JSON.parse(localStorage.getItem(RECEIPT_LINKS_KEY) ?? '{}'); } catch { return {}; }
}
export function writeReceiptLinks(l: Record<string, PublishedReceipt>) {
  try { localStorage.setItem(RECEIPT_LINKS_KEY, JSON.stringify(l)); } catch { /* ignora */ }
}
function token() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = new Uint8Array(22);
  crypto.getRandomValues(b);
  return [...b].map((x) => abc[x % abc.length]).join('');
}
export const receiptLinkFor = (t: string) => `${location.origin}${location.pathname}#/r/${t}`;
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;

export function receiptsApi(route: string, method: string, body: Record<string, unknown>, scenario: Scenario, perms: string[], userName: string) {
  if (!perms.includes('recibos:emitir')) throw new ApiError(403, 'Seu perfil não emite recibos.');
  const m = route.match(/^\/api\/orders\/([^/]+)\/receipt(\/send|\/receive)?$/);
  const order = m && mockOrderList(scenario).find((o) => o.id === m[1]);
  if (!m || !order) throw new ApiError(404, 'Pedido não encontrado.');
  if (order.status !== 'ENTREGUE') throw new ApiError(409, 'O recibo sai depois que o pedido é finalizado (Entregue).');
  const c = mockCustomerById(scenario, order.customer.id);
  if (!c) throw new ApiError(404, 'Cliente do pedido não encontrado.');
  if (c.anonymized) throw new ApiError(409, 'Este cliente foi anonimizado (LGPD). Não dá para emitir recibo.');

  if (m[2] === '/receive' && method === 'POST') {
    // Só quem lança no Financeiro pode dar baixa; fica registrado no Financeiro com o nome de quem recebeu.
    if (!perms.includes('financeiro:editar')) throw new ApiError(403, 'Só o Financeiro ou o Administrador dão baixa no pagamento.');
    receiveOrderRest(scenario, order, String(body.method ?? ''), userName);
  }

  const st = store(scenario);
  const rec: Rec = st.orders[order.id] ?? { issued: [], sends: [] };
  const prods = productStore();
  const payments = orderPaidEntries(scenario, order.id).map((e) => ({ date: e.paidAt!, method: METHOD_LABEL[e.method ?? ''] ?? e.method ?? '—', description: e.description, amountCents: e.amountCents }));
  const key = JSON.stringify({ payments, total: order.totalCents });
  const build = (number: number, at: string, by: string, replaces: number | null): ReceiptData => ({
    number, date: at, orderNumber: order.number, replaces,
    customer: { name: c.name, ...docForQuote(c), city: c.city },
    items: order.items.map((i) => ({ name: i.product.name, unit: prods.find((p) => p.id === i.productId)?.unit ?? 'UN', quantity: i.quantity, unitPriceCents: i.unitPriceCents })),
    discountCents: order.discountCents, orderTotalCents: order.totalCents, payments, issuedBy: by, shopAddress: SHOP_ADDRESS,
  });

  // Sem pagamento lançado não há recibo: mostra o que falta.
  let current = rec.issued.at(-1) ?? null;
  if (payments.length && (!current || current.key !== key)) {
    const now = new Date().toISOString();
    st.seq += 1;
    current = { number: st.seq, at: now, by: userName, key, token: token(), expiresAt: new Date(Date.now() + LINK_DAYS * 86400000).toISOString(), paidCents: payments.reduce((s, p) => s + p.amountCents, 0) };
    rec.issued.push(current);
    st.orders[order.id] = rec; saveStore(scenario, st);
  }
  const prev = current ? rec.issued[rec.issued.length - 2] : undefined;
  const data = current && current.key === key ? build(current.number, current.at, current.by, prev?.number ?? null) : null;
  const online = scenario !== 'sem-internet';
  const view = () => {
    const links = readReceiptLinks();
    return {
      order: { id: order.id, number: order.number, totalCents: order.totalCents },
      customer: { name: c.name, phone: c.phone ? maskPhone(c.phone) : null, hasPhone: !!c.phone, email: c.email },
      receipt: data, totals: receiptTotals({ payments, orderTotalCents: order.totalCents }),
      canReceive: perms.includes('financeiro:editar'),
      issued: [...rec.issued].reverse().map(({ key: _k, token: _t, ...x }) => ({ ...x, replacedBy: rec.issued.find((y) => y.number > x.number)?.number ?? null })),
      sends: [...rec.sends].reverse().map((s) => ({ ...s, link: receiptLinkFor(s.token), openedAt: links[s.token]?.openedAt ?? null })),
      internet: online,
    };
  };

  if (!m[2] && method === 'GET') return view();
  if (m[2] === '/receive' && method === 'POST') return view();
  if (m[2] === '/send' && method === 'POST') {
    if (!data || !current) throw new ApiError(409, 'Nenhum pagamento lançado neste pedido. Dê baixa no pagamento antes de enviar o recibo.');
    const channel = body.channel === 'email' ? 'email' : body.channel === 'whatsapp' ? 'whatsapp' : null;
    if (!channel) throw new ApiError(400, 'Escolha WhatsApp ou e-mail.');
    if (channel === 'whatsapp' && !c.phone) throw new ApiError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
    if (channel === 'email' && !c.email) throw new ApiError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
    const now = new Date().toISOString();
    if (online && !readReceiptLinks()[current.token]) {
      const l = readReceiptLinks();
      l[current.token] = { data, expiresAt: current.expiresAt, openedAt: null, createdAt: now };
      writeReceiptLinks(l);
    }
    if (online) rec.sends.forEach((s) => { if (s.token === current!.token && s.status === 'NA_FILA') s.status = 'ENVIADO'; });
    const to = channel === 'whatsapp' ? maskPhone(c.phone!) : c.email!;
    rec.sends.push({ at: now, by: userName, channel, to, number: current.number, token: current.token, status: online ? 'ENVIADO' : 'NA_FILA' });
    st.orders[order.id] = rec; saveStore(scenario, st);
    const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
    const link = receiptLinkFor(current.token);
    const t = receiptTotals(data);
    const message = `Olá, ${first}! Segue o recibo nº ${receiptNo(current.number)} da ClubGraf, do pedido nº ${order.number}: recebemos ${brl(t.paid)}${t.settled ? ' (pedido quitado)' : `, falta ${brl(t.open)}`}. ${link}\nObrigado pela preferência!`;
    return {
      ...view(), status: online ? 'ENVIADO' : 'NA_FILA', link, message, to,
      waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${c.phone}?text=${encodeURIComponent(message)}` : null,
    };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}
