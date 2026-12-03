/**
 * Documentos do pedido no protótipo (Leva 1): ordem de serviço, pedido confirmado (com link para o cliente)
 * e comprovante de entrega. E a resposta LGPD do cliente. Tudo fica só neste navegador.
 */
import { ApiError } from '../lib/api';
import { METHOD_LABEL, STATUS_LABEL } from '../lib/format';
import type { Scenario } from './config';
import { mockOrderList, ordersApi, type MockOrder } from './orders';
import { productStore } from './products';
import { customersApi, mockCustomerById } from './customers';
import { orderPaidEntries } from './finance';
import { lgpdInfo } from './system';
import { docForQuote, LINK_DAYS, SHOP_ADDRESS } from '../lib/quote/build';
import type { ConfirmationData, DeliveryData, DocItem, LgpdData, WorkOrderData } from '../lib/orderdocs/html';

interface Sheet { specs: (string | null)[]; notes: string | null; savedBy: string | null; savedAt: string | null }
interface Delivery { at: string; receiverName: string; receiverDoc: string | null; isCustomer: boolean; registeredBy: string }
interface Send { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; token: string; status: 'ENVIADO' | 'NA_FILA' }
interface Rec { sheet?: Sheet; delivery?: Delivery; sends: Send[] }
export interface PublishedConfirmation { data: ConfirmationData; expiresAt: string; openedAt: string | null; createdAt: string }

const KEY = 'crm-mock-docs-pedido';
export const CONFIRM_LINKS_KEY = 'crm-mock-confirmacoes-links';
const SHOP_PHONE = '5598981572897';

function store(scenario: Scenario): Record<string, Rec> {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v[scenario] ?? {}; } catch { return {}; }
}
function saveStore(scenario: Scenario, data: Record<string, Rec>) {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); v[scenario] = data; localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignora */ }
}
export function readConfirmLinks(): Record<string, PublishedConfirmation> {
  try { return JSON.parse(localStorage.getItem(CONFIRM_LINKS_KEY) ?? '{}'); } catch { return {}; }
}
export function writeConfirmLinks(l: Record<string, PublishedConfirmation>) {
  try { localStorage.setItem(CONFIRM_LINKS_KEY, JSON.stringify(l)); } catch { /* ignora */ }
}
function token() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = new Uint8Array(22);
  crypto.getRandomValues(b);
  return [...b].map((x) => abc[x % abc.length]).join('');
}
export const confirmLinkFor = (t: string) => `${location.origin}${location.pathname}#/c/${t}`;
const dBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;

const STAGES_OS = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'];
const STAGES_CONFIRM = ['APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'];
const STAGES_DELIVERY = ['PRONTO', 'ENTREGUE'];

/** Data em que a arte foi aprovada = quando o pedido saiu de Aprovação para Produção (a última vez). */
const artApproved = (o: MockOrder) => [...o.history].reverse().find((h) => h.from === 'APROVACAO' && h.to === 'PRODUCAO')?.at ?? null;
const deliveredAt = (o: MockOrder) => [...o.history].reverse().find((h) => h.to === 'ENTREGUE')?.at ?? null;

function items(o: MockOrder, sheet: Sheet | undefined, withPrice: boolean): DocItem[] {
  const prods = productStore();
  return o.items.map((i, k) => {
    const p = prods.find((x) => x.id === i.productId);
    const spec = sheet ? sheet.specs[k] ?? null : p?.description ?? null;
    return { name: i.product.name, unit: p?.unit ?? 'UN', quantity: i.quantity, spec, ...(withPrice ? { unitPriceCents: i.unitPriceCents } : {}) };
  });
}

export function orderDocsApi(route: string, method: string, body: Record<string, unknown>, scenario: Scenario, perms: string[], userName: string) {
  const m = route.match(/^\/api\/orders\/([^/]+)\/docs(\/sheet|\/delivery|\/confirmation\/send)?$/);
  const order = m && mockOrderList(scenario).find((o) => o.id === m[1]);
  if (!m || !order) throw new ApiError(404, 'Pedido não encontrado.');
  if (!perms.includes('pedidos:ver')) throw new ApiError(403, 'Seu perfil não tem acesso a pedidos.');
  const edit = perms.includes('pedidos:editar');
  const need = () => { if (!edit) throw new ApiError(403, 'Só o Atendimento ou o Administrador alteram os documentos do pedido.'); };
  if (order.status === 'CANCELADO') throw new ApiError(409, 'Pedido cancelado não tem documentos.');
  const c = mockCustomerById(scenario, order.customer.id);
  const st = store(scenario);
  const rec: Rec = st[order.id] ?? { sends: [] };
  const now = new Date().toISOString();
  const online = scenario !== 'sem-internet';

  if (m[1] && m[2] === '/sheet' && method === 'PUT') {
    need();
    const specs = Array.isArray(body.specs) ? (body.specs as unknown[]).map((s) => String(s ?? '').trim()) : [];
    if (specs.length !== order.items.length) throw new ApiError(400, 'A ficha não bate com os itens do pedido. Atualize a tela.');
    if (specs.some((s) => s.length > 300)) throw new ApiError(400, 'Especificação muito longa (até 300 letras por item).');
    const notes = String(body.notes ?? '').trim();
    if (notes.length > 600) throw new ApiError(400, 'Observações muito longas (até 600 letras).');
    rec.sheet = { specs: specs.map((s) => s || null), notes: notes || null, savedBy: userName, savedAt: now };
    st[order.id] = rec; saveStore(scenario, st);
  }

  if (m[2] === '/delivery' && method === 'POST') {
    need();
    if (!STAGES_DELIVERY.includes(order.status)) throw new ApiError(409, 'O comprovante de entrega sai quando o pedido está Pronto ou Entregue.');
    if (rec.delivery) throw new ApiError(409, 'A entrega deste pedido já foi registrada. Imprima o comprovante.');
    if (!c || c.anonymized) throw new ApiError(409, 'Cliente anonimizado (LGPD). Não dá para registrar a entrega com nome.');
    const isCustomer = body.isCustomer !== false;
    const name = isCustomer ? c.name : String(body.receiverName ?? '').trim();
    if (name.length < 3) throw new ApiError(400, 'Escreva o nome de quem está retirando.');
    const docDigits = String(body.receiverDoc ?? '').replace(/\D/g, '');
    if (!isCustomer && docDigits && docDigits.length !== 11) throw new ApiError(400, 'CPF de quem retira incompleto. Deixe em branco se não tiver.');
    // Só guarda o CPF mascarado de quem retira: é suficiente para identificar e não expõe o número inteiro.
    const receiverDoc = !isCustomer && docDigits ? docForQuote({ type: 'PF', document: docDigits }).doc : null;
    if (order.status === 'PRONTO') ordersApi(`/api/orders/${order.id}/status`, 'PATCH', new URLSearchParams(), { status: 'ENTREGUE' }, scenario, perms, userName);
    rec.delivery = { at: order.status === 'PRONTO' ? now : deliveredAt(order) ?? now, receiverName: name, receiverDoc, isCustomer, registeredBy: userName };
    st[order.id] = rec; saveStore(scenario, st);
  }

  // Lê o pedido de novo (a entrega pode ter mudado a etapa).
  const o = mockOrderList(scenario).find((x) => x.id === order.id)!;
  const sheet = rec.sheet;
  const paid = orderPaidEntries(scenario, o.id).reduce((s, e) => s + e.amountCents, 0);
  const cust = c && !c.anonymized ? { name: c.name, ...docForQuote(c), city: c.city } : { name: o.customer.name, doc: null, docLabel: 'CPF', city: null };

  const workOrder: WorkOrderData = {
    orderNumber: o.number, createdAt: o.createdAt, dueDate: o.dueDate, stage: STATUS_LABEL[o.status] ?? o.status, customerName: cust.name,
    items: items(o, sheet, false), notes: sheet ? sheet.notes : o.notes, artApprovedAt: artApproved(o), printedBy: userName, printedAt: now,
  };
  const confirmation: ConfirmationData | null = STAGES_CONFIRM.includes(o.status) && edit ? {
    orderNumber: o.number, date: now, customer: cust, items: items(o, sheet, true), discountCents: o.discountCents, totalCents: o.totalCents,
    paidCents: paid, dueDate: o.dueDate, artApprovedAt: artApproved(o), notes: sheet ? sheet.notes : o.notes, issuedBy: userName, shopAddress: SHOP_ADDRESS,
  } : null;
  const d = rec.delivery;
  const delivery: DeliveryData | null = d ? {
    orderNumber: o.number, customer: cust, items: items(o, sheet, false), deliveredAt: d.at,
    receiver: { name: d.receiverName, doc: d.receiverDoc, isCustomer: d.isCustomer },
    totalCents: edit ? o.totalCents : null, paidCents: edit ? paid : null, registeredBy: d.registeredBy, shopAddress: SHOP_ADDRESS,
  } : null;

  const view = () => {
    const links = readConfirmLinks();
    return {
      order: { id: o.id, number: o.number, status: o.status, items: o.items.map((i) => ({ name: i.product.name, quantity: i.quantity })) },
      customer: c && !c.anonymized ? { name: c.name, hasPhone: !!c.phone, email: c.email } : { name: o.customer.name, hasPhone: false, email: null },
      canEdit: edit,
      sheet: { specs: workOrder.items.map((i) => i.spec), notes: workOrder.notes, savedBy: sheet?.savedBy ?? null, savedAt: sheet?.savedAt ?? null, fromProduct: !sheet },
      workOrder: STAGES_OS.includes(o.status) ? workOrder : null,
      confirmation,
      confirmationWhy: confirmation ? null : !edit ? 'Só o Atendimento envia a confirmação ao cliente.' : 'A confirmação sai quando o pedido chega em Aprovação (arte pronta para o cliente aprovar).',
      delivery,
      deliveryWhy: delivery ? null : STAGES_DELIVERY.includes(o.status) ? null : 'O comprovante sai quando o pedido estiver Pronto.',
      canDeliver: edit && !delivery && STAGES_DELIVERY.includes(o.status),
      sends: [...rec.sends].reverse().map((s) => ({ ...s, link: confirmLinkFor(s.token), openedAt: links[s.token]?.openedAt ?? null })),
      internet: online,
    };
  };

  if (!m[2] && method === 'GET') return view();
  if (m[2] === '/sheet' || m[2] === '/delivery') return view();
  if (m[2] === '/confirmation/send' && method === 'POST') {
    if (!confirmation || !c) throw new ApiError(409, view().confirmationWhy ?? 'Não dá para enviar agora.');
    const channel = body.channel === 'email' ? 'email' : body.channel === 'whatsapp' ? 'whatsapp' : null;
    if (!channel) throw new ApiError(400, 'Escolha WhatsApp ou e-mail.');
    if (channel === 'whatsapp' && !c.phone) throw new ApiError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
    if (channel === 'email' && !c.email) throw new ApiError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
    const t = token();
    if (online) {
      const l = readConfirmLinks();
      l[t] = { data: confirmation, expiresAt: new Date(Date.now() + LINK_DAYS * 86400000).toISOString(), openedAt: null, createdAt: now };
      writeConfirmLinks(l);
    }
    const to = channel === 'whatsapp' ? maskPhone(c.phone!) : c.email!;
    rec.sends.push({ at: now, by: userName, channel, to, token: t, status: online ? 'ENVIADO' : 'NA_FILA' });
    st[o.id] = rec; saveStore(scenario, st);
    const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
    const link = confirmLinkFor(t);
    const message = `Olá, ${first}! Seu pedido nº ${o.number} na ClubGraf está confirmado. Confira o que vamos produzir (medidas, quantidade e prazo${o.dueDate ? `: entrega até ${dBR(o.dueDate)}` : ''}): ${link}\nSe algo estiver diferente, é só responder esta mensagem.`;
    return {
      ...view(), status: online ? 'ENVIADO' : 'NA_FILA', link, message, to,
      waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${c.phone}?text=${encodeURIComponent(message)}` : null,
    };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}

/** Resposta LGPD: junta cadastro, pedidos, pagamentos e links enviados do cliente. Só para quem cuida da LGPD. */
export function lgpdReportApi(route: string, method: string, body: Record<string, unknown>, scenario: Scenario, perms: string[], userName: string) {
  if (!perms.includes('clientes:lgpd')) throw new ApiError(403, 'Só o Administrador responde pedidos LGPD.');
  const m = route.match(/^\/api\/customers\/([^/]+)\/lgpd-report$/);
  const c = m && mockCustomerById(scenario, m[1]!);
  if (!m || !c) throw new ApiError(404, 'Cliente não encontrado.');
  if (c.anonymized) throw new ApiError(409, 'Este cliente já foi anonimizado: não há mais dados pessoais para mostrar.');
  const info = lgpdInfo(scenario, c.id);
  const CANAL: Record<string, string> = { WHATSAPP: 'WhatsApp', BALCAO: 'balcão', EMAIL: 'e-mail', TELEFONE: 'telefone' };
  const requestedAt = typeof body.requestedAt === 'string' && body.requestedAt ? new Date(body.requestedAt + 'T00:00:00-03:00').toISOString() : info.request?.abertoEm ?? new Date().toISOString();
  if (new Date(requestedAt) > new Date()) throw new ApiError(400, 'A data do pedido não pode ser no futuro.');
  const channel = CANAL[String(body.channel ?? info.request?.canal ?? 'BALCAO')] ?? 'balcão';

  // Pedidos: os do quadro (com itens) e o histórico antigo do exemplo.
  const full = customersApi(`/api/customers/${c.id}`, 'GET', new URLSearchParams(), {}, scenario, perms) as { orders: { id: string; number: number; status: string; totalCents: number; createdAt: string; items?: { name: string; quantity: number }[] }[] };
  const orders = full.orders.map((o) => ({ number: o.number, date: o.createdAt, status: o.status, items: o.items ? o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ') : '—', totalCents: o.totalCents }));
  const boardIds = mockOrderList(scenario).filter((o) => o.customer.id === c.id).map((o) => o.id);
  const payments = boardIds.flatMap((id) => orderPaidEntries(scenario, id)).map((e) => ({ date: e.paidAt!, method: METHOD_LABEL[e.method ?? ''] ?? e.method ?? '—', description: e.description, amountCents: e.amountCents }));

  // Links enviados: orçamentos, recibos e confirmações (situação do link na nuvem).
  const links: LgpdData['links'] = [];
  const state = (exp: string) => (new Date(exp) > new Date() ? `Ativo até ${dBR(exp)}` : 'Vencido e apagado');
  const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? '{}')[scenario] ?? {}; } catch { return {}; } };
  const q = read('crm-mock-orcamentos') as Record<string, { sends?: { at: string; channel: string; version: number }[] }>;
  const r = read('crm-mock-recibos') as { orders?: Record<string, { sends?: { at: string; channel: string; number: number }[] }> };
  const ch = (x: string) => (x === 'email' ? 'E-mail' : 'WhatsApp');
  const plus30 = (at: string) => new Date(new Date(at).getTime() + LINK_DAYS * 86400000).toISOString();
  for (const id of boardIds) {
    const n = mockOrderList(scenario).find((o) => o.id === id)!.number;
    q[id]?.sends?.forEach((s) => links.push({ date: s.at, what: `Orçamento nº ${n}${s.version > 1 ? ` (v${s.version})` : ''}`, channel: ch(s.channel), expiresAt: plus30(s.at), state: state(plus30(s.at)) }));
    r.orders?.[id]?.sends?.forEach((s) => links.push({ date: s.at, what: `Recibo nº ${String(s.number).padStart(4, '0')}`, channel: ch(s.channel), expiresAt: plus30(s.at), state: state(plus30(s.at)) }));
    store(scenario)[id]?.sends.forEach((s) => links.push({ date: s.at, what: `Pedido confirmado nº ${n}`, channel: ch(s.channel), expiresAt: plus30(s.at), state: state(plus30(s.at)) }));
  }
  links.sort((a, b) => b.date.localeCompare(a.date));

  const fmtDoc = (d: string | null) => (!d ? null : d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5'));
  const fmtPhone = (p: string | null) => (p ? p.replace(/(\d{2})(\d{4,5})(\d{4})/, '($1) $2-$3') : null);
  const data: LgpdData = {
    protocol: info.request?.protocolo ?? null, requestedAt, answeredAt: new Date().toISOString(), answeredBy: userName, channel,
    customer: { name: c.name, type: c.type, document: fmtDoc(c.document), phone: fmtPhone(c.phone), email: c.email, city: c.city, origin: c.origin, createdAt: c.createdAt },
    legalBasis: c.legalBasis, marketingConsent: c.marketingConsent, orders, payments, links, encarregado: info.encarregado,
  };
  void method;
  return { data, request: info.request, shop: SHOP_PHONE };
}
