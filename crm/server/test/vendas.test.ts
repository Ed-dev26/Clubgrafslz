/**
 * Pacote Vendas no banco real (aprovado no protótipo em 03/12): funil de orçamentos, cobrança aos 2/5/10 dias,
 * motivo de perda, regra de pagamento (50% + 50%, ou 100% abaixo de R$ 150) e trava do sinal antes da Produção.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

type Who = 'adm' | 'at' | 'prod';
let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
let customerId = '';
let product = ''; // R$ 50,00
let userId = '';
const DAY = 86400000;

const call = (who: Who, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'ADMIN' | 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@vendas.local`;
  const u = await prisma.user.create({ data: { name: `${who} Vendas`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  if (who === 'at') userId = u.id;
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.12.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}

/** Pedido criado pela tela (preço do cadastro). qty × R$ 50. */
async function novo(qty: number, cust = customerId) {
  const r = await call('at', 'POST', '/api/orders', { customerId: cust, items: [{ productId: product, quantity: qty }] });
  expect(r.statusCode).toBe(200);
  return r.json() as { id: string; number: number; totalCents: number };
}
/** Simula o envio do orçamento N dias atrás (o envio de verdade já é testado em orcamento.test.ts). */
async function enviado(orderId: string, daysAgo: number) {
  const at = new Date(Date.now() - daysAgo * DAY - 3600000);
  const v = await prisma.quoteVersion.create({
    data: { orderId, version: 1, at, byName: 'Teste', totalCents: 0, contentKey: 'k', validDays: 7, data: {}, token: randomBytes(16).toString('base64url'), expiresAt: new Date(at.getTime() + 30 * DAY) },
  });
  await prisma.quoteSend.create({ data: { versionId: v.id, at, userName: 'Teste', channel: 'whatsapp', to: '(98) 9 ••••-0000', status: 'ENVIADO' } });
}
const funil = async () => (await call('at', 'GET', '/api/sales')).json();
const card = async (id: string) => (await funil()).open.find((c: { id: string }) => c.id === id);
const mover = (who: Who, id: string, status: string, extra: object = {}) => call(who, 'PATCH', `/api/orders/${id}/status`, { status, ...extra });
async function ate(id: string, status: 'APROVACAO') {
  for (const s of ['ARTE', 'APROVACAO']) { expect((await mover('at', id, s)).statusCode).toBe(200); if (s === status) break; }
}
const pagar = (orderId: string, cents: number) =>
  prisma.financialEntry.create({ data: { kind: 'RECEITA', status: 'PAGO', description: 'Sinal', category: 'Sinal de pedido', amountCents: cents, method: 'PIX', dueDate: new Date(), paidAt: new Date(), orderId, createdById: userId } });

beforeAll(async () => {
  app = await buildApp();
  await login('adm', 'ADMIN', 1);
  await login('at', 'ATENDIMENTO', 2);
  await login('prod', 'PRODUCAO', 3);
  product = (await prisma.product.create({ data: { name: `Adesivo Vendas ${tag}`, category: 'Teste', priceCents: 5000, leadDays: 2 } })).id;
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Bruna Vendas ${tag}`, phone: '98984443322', legalBasis: 'CONTRATO' });
  expect(c.statusCode).toBe(200);
  customerId = c.json().id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('regra de pagamento no orçamento', () => {
  it('abaixo de R$ 150 a condição é 100% adiantado, mesmo se a tela mandar 50%', async () => {
    const o = await novo(2); // R$ 100
    const q = (await call('at', 'GET', `/api/orders/${o.id}/quote`)).json();
    expect(q.settings.condition).toBe('100');
    const base = { ...q.settings, condition: '50' };
    expect((await call('at', 'PUT', `/api/orders/${o.id}/quote`, base)).json().settings.condition).toBe('100');
    // Com a entrega o total passa de R$ 150: aí vale 50% + 50%.
    expect((await call('at', 'PUT', `/api/orders/${o.id}/quote`, { ...base, shippingCents: 6000 })).json().settings.condition).toBe('50');
  });
  it('a partir de R$ 150 o padrão é 50% na encomenda e 50% na retirada', async () => {
    const o = await novo(3); // R$ 150
    expect((await call('at', 'GET', `/api/orders/${o.id}/quote`)).json().settings.condition).toBe('50');
  });
});

describe('funil de orçamentos', () => {
  it('A enviar, Aguardando com a cobrança certa pelos dias, Em conversa para as cobranças', async () => {
    const a = await novo(1);
    const b = await novo(4);
    await enviado(b.id, 3);
    expect(await card(a.id)).toMatchObject({ stage: 'A_ENVIAR', sentAt: null, dueStep: null, payment: '100% adiantado' });
    const cb = await card(b.id);
    expect(cb).toMatchObject({ stage: 'AGUARDANDO', days: 3, dueStep: 1, hasPhone: true, payment: '50% + 50%' });
    expect(cb.message).toContain(`orçamento nº ${b.number} da ClubGraf`);
    expect(cb.message).toMatch(/^Olá, Bruna!/);
    // Sem envio não dá para cobrar.
    expect((await call('at', 'POST', `/api/sales/${a.id}/follow`, { step: 1 })).json().erro).toBe('Envie o orçamento ao cliente antes de cobrar a resposta.');

    const f = await call('at', 'POST', `/api/sales/${b.id}/follow`, { step: 1 });
    expect(f.statusCode).toBe(200);
    expect(f.json().waUrl).toMatch(/^https:\/\/wa\.me\/5598984443322\?text=/);
    expect((await call('at', 'POST', `/api/sales/${b.id}/follow`, { step: 1 })).statusCode).toBe(409);
    expect((await call('at', 'POST', `/api/sales/${b.id}/follow`, { step: 4 })).json().erro).toBe('Cobrança inválida.');
    // 3 dias: a 2ª cobrança (5 dias) ainda não chegou.
    expect(await card(b.id)).toMatchObject({ dueStep: null, follows: [expect.objectContaining({ step: 1, by: 'at Vendas' })] });

    const c = await novo(5);
    await enviado(c.id, 6);
    expect((await card(c.id)).dueStep).toBe(1);
    expect((await call('at', 'POST', `/api/sales/${c.id}/talking`)).statusCode).toBe(200);
    expect(await card(c.id)).toMatchObject({ stage: 'CONVERSA', dueStep: null });
    expect(await prisma.auditLog.count({ where: { entityId: c.id, action: 'orcamento_em_conversa' } })).toBe(1);
  });

  it('perdido exige motivo, cancela o pedido e entra na conta dos motivos', async () => {
    const o = await novo(6);
    expect((await call('at', 'POST', `/api/sales/${o.id}/lost`, {})).json().erro).toBe('Escolha o motivo da perda.');
    expect((await call('at', 'POST', `/api/sales/${o.id}/lost`, { reason: 'Outro' })).json().erro).toBe('Conte em poucas palavras o motivo.');
    const r = await call('at', 'POST', `/api/sales/${o.id}/lost`, { reason: 'Preço', note: 'Achou caro, vai pensar' });
    expect(r.json().text).toBe(`Orçamento #${o.number} marcado como perdido (Preço).`);
    const d = (await call('at', 'GET', `/api/orders/${o.id}`)).json();
    expect(d.status).toBe('CANCELADO');
    // No histórico (que não pode ser apagado) vai só o motivo escolhido, sem o texto livre.
    expect(d.history.at(-1)).toMatchObject({ from: 'ORCAMENTO', to: 'CANCELADO', note: 'Orçamento perdido: Preço' });
    const s = await funil();
    expect(s.lost.find((l: { id: string }) => l.id === o.id)).toMatchObject({ reason: 'Preço', note: 'Achou caro, vai pensar', example: false });
    expect(s.reasons.find((x: { reason: string }) => x.reason === 'Preço').count).toBeGreaterThanOrEqual(1);
    expect((await call('at', 'POST', `/api/sales/${o.id}/talking`)).statusCode).toBe(409);
  });

  it('aprovado vai para Arte, lembra do sinal e conta na taxa de fechamento', async () => {
    const o = await novo(4); // R$ 200
    const r = (await call('at', 'POST', `/api/sales/${o.id}/approve`)).json();
    expect(r.text).toMatch(/foi para Arte\. Cobre o sinal de R\$\s?100,00 \(50%\)\. O restante, R\$\s?100,00, fica para a retirada\./);
    const s = await funil();
    expect(s.approved.find((a: { id: string }) => a.id === o.id)).toMatchObject({ payment: '50% + 50%' });
    expect(s.totals.rate).toBeGreaterThan(0);
    expect((await call('at', 'POST', `/api/sales/${o.id}/approve`)).json().erro).toBe(`O pedido #${o.number} já saiu de Orçamento.`);
  });

  it('cancelado pela tela de pedidos aparece como perdido com o motivo escrito', async () => {
    const o = await novo(1);
    await mover('at', o.id, 'CANCELADO', { reason: 'Cliente sumiu' });
    expect((await funil()).lost.find((l: { id: string }) => l.id === o.id)).toMatchObject({ reason: 'Outro', note: 'Cliente sumiu' });
  });

  it('Produção não vê o funil; LGPD apaga o texto livre do motivo', async () => {
    expect((await call('prod', 'GET', '/api/sales')).statusCode).toBe(403);
    const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Some Vendas ${tag}`, phone: '98987772222', legalBasis: 'CONTRATO' });
    const o = await novo(2, c.json().id);
    await call('at', 'POST', `/api/sales/${o.id}/lost`, { reason: 'Outro', note: `A Some Vendas ${tag} mudou de cidade` });
    expect((await call('adm', 'POST', `/api/customers/${c.json().id}/anonymize`)).statusCode).toBe(200);
    expect(await prisma.salesLead.findUniqueOrThrow({ where: { orderId: o.id } })).toMatchObject({ lostReason: 'Outro', lostNote: null });
  });
});

describe('trava do sinal antes da Produção', () => {
  it('sem sinal não produz; só o gerente libera, com motivo, e fica no histórico', async () => {
    const o = await novo(4); // R$ 200: sinal de R$ 100
    await ate(o.id, 'APROVACAO');
    const d = (await call('at', 'GET', `/api/orders/${o.id}`)).json();
    expect(d.deposit).toMatchObject({ paidCents: 0, missingCents: 10000, rule: { short: '50% + 50%' } });
    expect((await call('prod', 'GET', `/api/orders/${o.id}`)).json().deposit).toBeUndefined();

    const at = await mover('at', o.id, 'PRODUCAO');
    expect(at.statusCode).toBe(409);
    expect(at.json().erro).toMatch(/^Falta receber o sinal: R\$\s?100,00 \(50% \+ 50%\)\. .*peça ao gerente para liberar\.$/);
    expect((await mover('at', o.id, 'PRODUCAO', { release: 'cliente antigo' })).json().erro).toBe('Só o gerente (Administrador) pode liberar a produção sem o sinal.');
    expect((await mover('adm', o.id, 'PRODUCAO')).json().erro).toMatch(/ou libere sem sinal informando o motivo\.$/);
    expect((await mover('adm', o.id, 'PRODUCAO', { release: 'ok' })).json().erro).toBe('Informe o motivo para liberar sem o sinal.');
    expect((await mover('adm', o.id, 'PRODUCAO', { release: 'Cliente antigo, paga na retirada' })).statusCode).toBe(200);
    const h = (await call('at', 'GET', `/api/orders/${o.id}`)).json().history.at(-1);
    expect(h).toMatchObject({ from: 'APROVACAO', to: 'PRODUCAO', note: 'Liberado sem sinal: Cliente antigo, paga na retirada', userName: 'adm Vendas' });
    const a = await prisma.auditLog.findFirstOrThrow({ where: { entityId: o.id, action: 'pedido_etapa' }, orderBy: { at: 'desc' } });
    expect(JSON.stringify(a.after)).toContain('Cliente antigo, paga na retirada');
  });

  it('com o sinal pago passa direto; estorno volta a travar', async () => {
    const o = await novo(4);
    await ate(o.id, 'APROVACAO');
    const e = await pagar(o.id, 10000);
    expect((await call('at', 'GET', `/api/orders/${o.id}`)).json().deposit.missingCents).toBe(0);
    // Estorno: o lançamento original fica, mas não conta como pago.
    await prisma.financialEntry.create({ data: { kind: 'DESPESA', status: 'PAGO', description: 'Estorno', category: 'Estorno', amountCents: 10000, dueDate: new Date(), paidAt: new Date(), reversalOfId: e.id, createdById: userId } });
    expect((await mover('at', o.id, 'PRODUCAO')).statusCode).toBe(409);
    await pagar(o.id, 10000);
    expect((await mover('at', o.id, 'PRODUCAO')).statusCode).toBe(200);
  });
});
