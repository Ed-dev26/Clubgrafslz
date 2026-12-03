/**
 * Fase 3 (pedidos) no banco real: o mesmo comportamento aprovado no protótipo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
let customerId = '';
let banner = ''; // R$ 59,90, 2 dias
let agenda = ''; // R$ 69,90, 7 dias

const call = (who: 'at' | 'prod', method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

const ymd = (offsetDays: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(Date.now() + offsetDays * 86400000));

async function login(who: 'at' | 'prod', role: 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@fase3.local`;
  await prisma.user.create({ data: { name: who === 'at' ? 'Pedro F3' : 'Rita F3', email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.3.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}

beforeAll(async () => {
  app = await buildApp();
  await login('at', 'ATENDIMENTO', 1);
  await login('prod', 'PRODUCAO', 2);
  banner = (await prisma.product.create({ data: { name: `Banner F3 ${tag}`, category: 'Teste', priceCents: 5990, leadDays: 2 } })).id;
  agenda = (await prisma.product.create({ data: { name: `Agenda F3 ${tag}`, category: 'Teste', priceCents: 6990, leadDays: 7 } })).id;
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Cliente F3 ${tag}`, phone: '98988887777', legalBasis: 'CONTRATO', marketingConsent: false });
  expect(c.statusCode).toBe(200);
  customerId = c.json().id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const novo = (extra: object = {}) =>
  call('at', 'POST', '/api/orders', { customerId, items: [{ productId: banner, quantity: 2 }], dueDate: ymd(2), ...extra });

describe('criar pedido', () => {
  it('guarda subtotal, desconto, motivo, total, prazo e observações; histórico começa em Orçamento', async () => {
    const r = await novo({ discountCents: 1980, discountReason: 'Cliente fiel', notes: '  Retirar na loja  ' });
    expect(r.statusCode).toBe(200);
    const o = r.json();
    expect(o).toMatchObject({ status: 'ORCAMENTO', subtotalCents: 11980, discountCents: 1980, discountReason: 'Cliente fiel', totalCents: 10000, notes: 'Retirar na loja' });
    expect(o.items[0]).toMatchObject({ quantity: 2, unitPriceCents: 5990, product: { name: `Banner F3 ${tag}` } });
    expect(o.createdById).toBeUndefined();
    const d = (await call('at', 'GET', `/api/orders/${o.id}`)).json();
    expect(d.history).toEqual([expect.objectContaining({ userName: 'Pedro F3', from: null, to: 'ORCAMENTO' })]);
    // O prazo é o dia escolhido no horário da loja, sem "pular" um dia.
    expect(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(d.dueDate))).toBe(ymd(2));
  });

  it('preço vem do cadastro, não da tela', async () => {
    const r = await call('at', 'POST', '/api/orders', { customerId, items: [{ productId: agenda, quantity: 1, unitPriceCents: 1 }] });
    expect(r.json().totalCents).toBe(6990);
  });

  it('recusa desconto maior que o pedido, desconto sem motivo e prazo no passado', async () => {
    expect((await novo({ discountCents: 20000, discountReason: 'x' })).json().erro).toBe('O desconto não pode ser maior que o valor do pedido.');
    expect((await novo({ discountCents: 100 })).json().erro).toBe('Informe o motivo do desconto.');
    expect((await novo({ discountCents: 100, discountReason: '   ' })).json().erro).toBe('Informe o motivo do desconto.');
    expect((await novo({ dueDate: ymd(-1) })).json().erro).toBe('O prazo não pode ser uma data que já passou.');
    expect((await novo({ dueDate: ymd(0) })).statusCode).toBe(200);
  });

  it('recusa cliente inexistente ou anonimizado e pedido sem produto', async () => {
    expect((await novo({ customerId: '00000000-0000-4000-8000-000000000000' })).json().erro).toBe('Escolha o cliente.');
    const anon = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Anon F3 ${tag}`, legalBasis: 'CONTRATO', marketingConsent: false });
    await prisma.customer.update({ where: { id: anon.json().id }, data: { anonymizedAt: new Date() } });
    expect((await novo({ customerId: anon.json().id })).json().erro).toBe('Escolha o cliente.');
    expect((await novo({ items: [] })).statusCode).toBe(400);
  });

  it('Produção não cria pedido', async () => {
    const r = await call('prod', 'POST', '/api/orders', { customerId, items: [{ productId: banner, quantity: 1 }] });
    expect(r.statusCode).toBe(403);
  });
});

describe('etapas', () => {
  let id = '';
  const mover = (who: 'at' | 'prod', status: string, reason?: string) => call(who, 'PATCH', `/api/orders/${id}/status`, { status, reason });

  beforeAll(async () => { id = (await novo()).json().id; });

  it('uma etapa por vez: não pula de Orçamento para Entregue', async () => {
    const r = await mover('at', 'ENTREGUE');
    expect(r.statusCode).toBe(400);
    expect(r.json().erro).toBe('Não dá para ir de Orçamento direto para Entregue. Avance uma etapa por vez.');
  });

  it('Produção não tira pedido do Orçamento', async () => {
    const r = await mover('prod', 'PRODUCAO');
    expect(r.statusCode).toBe(403);
  });

  it('voltar etapa exige motivo e fica no histórico', async () => {
    expect((await mover('at', 'ARTE')).statusCode).toBe(200);
    expect((await mover('at', 'APROVACAO')).statusCode).toBe(200);
    expect((await mover('at', 'ARTE')).json().erro).toBe('Informe por que o pedido está voltando de etapa.');
    expect((await mover('at', 'ARTE', 'Cliente pediu outra cor')).statusCode).toBe(200);
    const d = (await call('at', 'GET', `/api/orders/${id}`)).json();
    expect(d.history.at(-1)).toMatchObject({ from: 'APROVACAO', to: 'ARTE', note: 'Cliente pediu outra cor', userName: 'Pedro F3' });
    expect(d.history.map((h: { to: string }) => h.to)).toEqual(['ORCAMENTO', 'ARTE', 'APROVACAO', 'ARTE']);
  });

  it('Produção começa, termina e volta para produção, mas não entrega nem cancela', async () => {
    await mover('at', 'APROVACAO');
    // Pacote Vendas: sem o sinal pago o pedido não entra em Produção (abaixo de R$ 150 é tudo adiantado).
    const travado = await mover('prod', 'PRODUCAO');
    expect(travado.statusCode).toBe(409);
    expect(travado.json().erro).toMatch(/^Falta receber o sinal: R\$\s?119,80 \(100% adiantado\).*peça ao gerente/);
    const by = (await prisma.user.findFirstOrThrow({ where: { email: `at-${tag}@fase3.local` } })).id;
    await prisma.financialEntry.create({ data: { kind: 'RECEITA', status: 'PAGO', description: 'Pedido adiantado', category: 'Vendas', amountCents: 11980, method: 'PIX', dueDate: new Date(), paidAt: new Date(), orderId: id, createdById: by } });
    expect((await mover('prod', 'PRODUCAO')).statusCode).toBe(200);
    expect((await mover('prod', 'PRONTO')).statusCode).toBe(200);
    expect((await mover('prod', 'ENTREGUE')).statusCode).toBe(403);
    expect((await mover('prod', 'CANCELADO', 'teste')).statusCode).toBe(403);
    expect((await mover('prod', 'PRODUCAO')).json().erro).toBe('Informe por que o pedido está voltando de etapa.');
    expect((await mover('prod', 'PRODUCAO', 'Cor saiu errada')).statusCode).toBe(200);
    expect((await mover('prod', 'PRONTO')).statusCode).toBe(200);
  });

  it('cancelar exige motivo; pedido encerrado não muda mais', async () => {
    expect((await mover('at', 'CANCELADO')).json().erro).toBe('Informe o motivo do cancelamento.');
    expect((await mover('at', 'CANCELADO', 'Cliente desistiu')).statusCode).toBe(200);
    const r = await mover('at', 'PRONTO');
    expect(r.statusCode).toBe(409);
  });

  it('o histórico não pode ser alterado pelo sistema', async () => {
    const r = prisma.$executeRawUnsafe(`UPDATE order_events SET note = 'x' WHERE "orderId" = '${id}'`);
    const app = new URL(process.env.DATABASE_URL!).username;
    const owner = new URL(process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL!).username;
    if (app === owner) await r; // mesmo usuário em desenvolvimento: só confere que roda
    else await expect(r).rejects.toThrow();
  });
});

describe('Produção não vê valores', () => {
  it('nem no quadro nem no pedido aberto', async () => {
    const id = (await novo({ discountCents: 100, discountReason: 'teste' })).json().id;
    const quadro = (await call('prod', 'GET', '/api/orders?quadro=1')).json();
    const row = quadro.rows.find((o: { id: string }) => o.id === id);
    expect(row).toBeDefined();
    for (const k of ['totalCents', 'subtotalCents', 'discountCents', 'discountReason']) expect(row).not.toHaveProperty(k);
    expect(row.items[0]).not.toHaveProperty('unitPriceCents');
    const d = (await call('prod', 'GET', `/api/orders/${id}`)).json();
    expect(d).not.toHaveProperty('totalCents');
    expect(d.items[0]).not.toHaveProperty('unitPriceCents');
    expect(d.history.length).toBe(1);
    // Atendimento vê.
    expect((await call('at', 'GET', `/api/orders/${id}`)).json().totalCents).toBe(11880);
  });
});
