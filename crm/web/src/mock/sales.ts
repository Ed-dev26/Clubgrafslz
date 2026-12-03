/**
 * Pacote Vendas do protótipo: funil de orçamentos, cobrança de resposta (2, 5 e 10 dias) e motivo de perda.
 * O funil sai dos pedidos em Orçamento e dos envios de orçamento. O que o protótipo inventa para dar exemplo
 * (data de envio dos orçamentos antigos, cobranças já feitas e perdas antigas) fica só nesta aba.
 */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';
import { mockOrderList, ordersApi, type MockOrder } from './orders';
import { mockCustomerById, mockCustomerList } from './customers';
import { paymentRule } from '../lib/payment';
import { FOLLOW_STEPS, LOSS_REASONS, type LossReason } from '../lib/sales';

interface Follow { step: number; at: string; by: string }
interface Rec { sentAt?: string; talkingAt?: string; follows: Follow[]; lost?: { reason: LossReason; note: string | null; at: string; by: string } }
interface Example { id: string; customer: string; totalCents: number; reason: LossReason; at: string }
interface Store { scenario: Scenario; recs: Record<string, Rec>; examples: Example[] }

const KEY = 'crm-mock-vendas';
const DAY = 86400000;
const ymd = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(t));
const daysSince = (iso: string) => Math.max(0, Math.round((Date.parse(ymd(Date.now()) + 'T12:00:00Z') - Date.parse(ymd(Date.parse(iso)) + 'T12:00:00Z')) / DAY));
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function readQuotes(scenario: Scenario): Record<string, { settings?: { validDays?: number }; sends?: { at: string }[] }> {
  try { return JSON.parse(localStorage.getItem('crm-mock-orcamentos') ?? '{}')[scenario] ?? {}; } catch { return {}; }
}

/** Exemplo: [dias desde o envio, cobranças já feitas, cliente já respondeu]. null = ainda não enviado. */
const SEED: ([number, number, boolean] | null)[] = [null, [3, 0, false], [5, 1, false], [11, 2, false], [1, 0, false], [6, 1, true], [2, 0, false], null, [14, 3, false], [8, 2, true]];
const EX_REASONS: LossReason[] = ['Preço', 'Preço', 'Sem resposta', 'Prazo', 'Preço', 'Comprou em outro lugar', 'Sem resposta', 'Desistiu'];

function load(scenario: Scenario): Store {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Store | null;
    if (v && v.scenario === scenario) return v;
  } catch { /* começa de novo */ }
  const recs: Record<string, Rec> = {};
  const open = mockOrderList(scenario).filter((o) => o.status === 'ORCAMENTO' && !/^o\d{10,}$/.test(o.id));
  open.forEach((o, i) => {
    const s = SEED[i % SEED.length];
    if (!s) return;
    const [d, done, talking] = s;
    const sentAt = new Date(Date.now() - d * DAY - 2 * 3600000).toISOString();
    const follows = FOLLOW_STEPS.slice(0, done).map((f) => ({ step: f.step, at: new Date(Date.parse(sentAt) + f.days * DAY).toISOString(), by: 'Pedro Atendimento' }));
    recs[o.id] = { sentAt, follows, talkingAt: talking ? new Date(Date.now() - DAY).toISOString() : undefined };
  });
  const customers = mockCustomerList(scenario);
  const examples: Example[] = customers.length ? EX_REASONS.map((reason, i) => ({
    id: `ex${i + 1}`, customer: customers[(i * 7 + 3) % customers.length]!.name, totalCents: [18990, 42000, 9500, 76000, 31500, 128000, 15800, 22400][i]!, reason,
    at: new Date(Date.now() - (2 + i * 3) * DAY).toISOString(),
  })) : [];
  const st = { scenario, recs, examples };
  save(st);
  return st;
}
function save(s: Store) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignora */ } }

export type Stage = 'A_ENVIAR' | 'AGUARDANDO' | 'CONVERSA' | 'APROVADO' | 'PERDIDO';

function firstName(c: { type: string; name: string }) { return c.type === 'PF' ? c.name.split(' ')[0]! : c.name; }

export function followMessage(step: number, c: { type: string; name: string }, number: number, totalCents: number) {
  const n = firstName(c);
  if (step === 1) return `Olá, ${n}! Tudo bem? Passando para saber se deu para ver o orçamento nº ${number} da ClubGraf, de ${brl(totalCents)}. Posso ajudar com alguma dúvida?`;
  if (step === 2) return `Olá, ${n}! O orçamento nº ${number} continua separado para você. Se precisar, ajusto a quantidade ou o prazo para caber no que você precisa.`;
  return `Olá, ${n}! Vou encerrar o orçamento nº ${number} por aqui. Se ainda precisar, é só me chamar que faço um novo na hora.`;
}

function cardOf(o: MockOrder, rec: Rec | undefined, scenario: Scenario, quotes: ReturnType<typeof readQuotes>) {
  const c = mockCustomerById(scenario, o.customer.id);
  const q = quotes[o.id];
  const realSend = q?.sends?.[0]?.at;
  const sentAt = realSend ?? rec?.sentAt ?? null;
  const validDays = q?.settings?.validDays ?? 7;
  const days = sentAt ? daysSince(sentAt) : null;
  const follows = rec?.follows ?? [];
  const nextStep = FOLLOW_STEPS.find((f) => !follows.some((x) => x.step === f.step)) ?? null;
  const due = sentAt && nextStep && !rec?.talkingAt && days! >= nextStep.days ? nextStep.step : null;
  const validUntil = sentAt ? new Date(Date.parse(sentAt) + validDays * DAY).toISOString() : null;
  return {
    id: o.id, number: o.number, customer: o.customer.name, totalCents: o.totalCents,
    stage: (!sentAt ? 'A_ENVIAR' : rec?.talkingAt ? 'CONVERSA' : 'AGUARDANDO') as Stage,
    sentAt, days, validUntil, expired: !!validUntil && Date.parse(validUntil) < Date.now(),
    follows, dueStep: due, allFollowsDone: !nextStep, hasPhone: !!c?.phone,
    message: due && c ? followMessage(due, c, o.number, o.totalCents) : null,
    payment: paymentRule(o.totalCents).short,
  };
}

export function salesApi(route: string, method: string, body: Record<string, unknown>, scenario: Scenario, perms: string[], userName: string) {
  if (!perms.includes('pedidos:editar')) throw new ApiError(403, 'Seu perfil não tem acesso às vendas.');
  const st = load(scenario);
  const orders = mockOrderList(scenario);
  const since = Date.now() - 30 * DAY;

  if (route === '/api/sales' && method === 'GET') {
    const quotes = readQuotes(scenario);
    const open = orders.filter((o) => o.status === 'ORCAMENTO').map((o) => cardOf(o, st.recs[o.id], scenario, quotes));
    // Aprovados: saíram de Orçamento para Arte nos últimos 30 dias.
    const approved = orders.flatMap((o) => {
      const h = o.history.find((x) => x.from === 'ORCAMENTO' && x.to === 'ARTE');
      return h && Date.parse(h.at) >= since && o.status !== 'CANCELADO' ? [{ id: o.id, number: o.number, customer: o.customer.name, totalCents: o.totalCents, at: h.at, payment: paymentRule(o.totalCents).short }] : [];
    }).sort((a, b) => b.at.localeCompare(a.at));
    const lost = [
      ...orders.flatMap((o) => {
        const h = o.history.find((x) => x.from === 'ORCAMENTO' && x.to === 'CANCELADO');
        if (!h || Date.parse(h.at) < since) return [];
        const r = st.recs[o.id]?.lost;
        return [{ id: o.id, number: o.number as number | null, customer: o.customer.name, totalCents: o.totalCents, at: h.at, reason: r?.reason ?? ('Desistiu' as LossReason), note: r?.note ?? null, example: false }];
      }),
      ...st.examples.map((e) => ({ id: e.id, number: null, customer: e.customer, totalCents: e.totalCents, at: e.at, reason: e.reason, note: null, example: true })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const reasons = LOSS_REASONS.map((r) => ({ reason: r, count: lost.filter((l) => l.reason === r).length, cents: lost.filter((l) => l.reason === r).reduce((t, l) => t + l.totalCents, 0) })).filter((r) => r.count);
    const waiting = open.filter((c) => c.stage !== 'A_ENVIAR');
    return {
      open, approved, lost, reasons,
      totals: {
        waitingCents: waiting.reduce((t, c) => t + c.totalCents, 0), waitingCount: waiting.length,
        approvedCents: approved.reduce((t, c) => t + c.totalCents, 0), approvedCount: approved.length,
        lostCents: lost.reduce((t, c) => t + c.totalCents, 0), lostCount: lost.length,
        rate: approved.length + lost.length ? approved.length / (approved.length + lost.length) : null,
        dueCount: open.filter((c) => c.dueStep).length,
        // Descontos dos pedidos criados nos últimos 30 dias (mostra quanto se dá por mês).
        discountCents: orders.filter((o) => Date.parse(o.createdAt) >= since && o.status !== 'CANCELADO').reduce((t, o) => t + o.discountCents, 0),
        discountCount: orders.filter((o) => Date.parse(o.createdAt) >= since && o.status !== 'CANCELADO' && o.discountCents > 0).length,
      },
    };
  }

  const m = route.match(/^\/api\/sales\/([^/]+)\/(follow|talking|lost|approve)$/);
  const o = m && orders.find((x) => x.id === m[1]);
  if (!m || !o || method !== 'POST') throw new ApiError(404, 'Orçamento não encontrado.');
  if (o.status !== 'ORCAMENTO') throw new ApiError(409, `O pedido #${o.number} já saiu de Orçamento.`);
  const rec: Rec = st.recs[o.id] ?? { follows: [] };
  const now = new Date().toISOString();
  const c = mockCustomerById(scenario, o.customer.id);

  if (m[2] === 'follow') {
    const step = Number(body.step);
    if (!FOLLOW_STEPS.some((f) => f.step === step)) throw new ApiError(400, 'Cobrança inválida.');
    if (rec.follows.some((f) => f.step === step)) throw new ApiError(409, 'Essa cobrança já foi feita.');
    if (!c?.phone) throw new ApiError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
    const message = String(body.message ?? '').trim() || followMessage(step, c, o.number, o.totalCents);
    if (message.length > 600) throw new ApiError(400, 'A mensagem pode ter até 600 letras.');
    rec.follows.push({ step, at: now, by: userName });
    st.recs[o.id] = rec; save(st);
    return { ok: true, waUrl: `https://wa.me/55${c.phone}?text=${encodeURIComponent(message)}`, text: `Cobrança ${step} de 3 registrada para o orçamento #${o.number}.` };
  }
  if (m[2] === 'talking') {
    rec.talkingAt = now; st.recs[o.id] = rec; save(st);
    return { ok: true, text: `Orçamento #${o.number} foi para Em conversa. As cobranças automáticas param.` };
  }
  if (m[2] === 'lost') {
    const reason = String(body.reason ?? '') as LossReason;
    if (!LOSS_REASONS.includes(reason)) throw new ApiError(400, 'Escolha o motivo da perda.');
    const note = String(body.note ?? '').trim().slice(0, 200) || null;
    if (reason === 'Outro' && !note) throw new ApiError(400, 'Conte em poucas palavras o motivo.');
    ordersApi(`/api/orders/${o.id}/status`, 'PATCH', new URLSearchParams(), { status: 'CANCELADO', reason: `Orçamento perdido: ${reason}${note ? ` (${note})` : ''}` }, scenario, perms, userName);
    rec.lost = { reason, note, at: now, by: userName }; st.recs[o.id] = rec; save(st);
    return { ok: true, text: `Orçamento #${o.number} marcado como perdido (${reason}).` };
  }
  // Aprovado: o pedido vai para Arte e a tela lembra de cobrar o sinal.
  ordersApi(`/api/orders/${o.id}/status`, 'PATCH', new URLSearchParams(), { status: 'ARTE' }, scenario, perms, userName);
  const rule = paymentRule(o.totalCents);
  return {
    ok: true, number: o.number,
    text: rule.condition === '100'
      ? `Pedido #${o.number} aprovado e foi para Arte. Cobre o valor todo adiantado: ${brl(rule.depositCents)} (pedido abaixo de R$ 150).`
      : `Pedido #${o.number} aprovado e foi para Arte. Cobre o sinal de ${brl(rule.depositCents)} (50%). O restante, ${brl(rule.restCents)}, fica para a retirada.`,
  };
}
