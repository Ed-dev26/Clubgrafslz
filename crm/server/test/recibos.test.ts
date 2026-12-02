/**
 * Recibo de pagamento no banco real (aprovado no protótipo): número sequencial sem buracos,
 * mesmo número se nada mudou, recibo novo que substitui quando os pagamentos mudam,
 * baixa só pelo Financeiro, envio por link (fila sem a caixa na nuvem) e auditoria.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { env } from '../src/env.js';
import { hashPassword } from '../src/lib/password.js';

type Who = 'fin' | 'at' | 'prod';
let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
let customerId = '';
let product = '';

const call = (who: Who, method: 'GET' | 'POST', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'FINANCEIRO' | 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@recibo.local`;
  await prisma.user.create({ data: { name: `${who} Recibo`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.9.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}

async function order(status: 'ENTREGUE' | 'PRONTO' = 'ENTREGUE', cust = customerId) {
  return (await prisma.order.create({
    data: { customerId: cust, status, subtotalCents: 20000, discountCents: 0, totalCents: 20000, items: { create: [{ productId: product, quantity: 2, unitPriceCents: 10000 }] } },
  })).id;
}
/** CPF válido e diferente a cada execução (o cadastro não aceita CPF repetido). */
function cpf() {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const k of [10, 11]) { const s = d.reduce((t, v, i) => t + v * (k - i), 0); d.push(((s * 10) % 11) % 10); }
  return d.join('');
}
const CPF = cpf();
const CPF_FMT = CPF.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
const receipt = (who: Who, id: string) => call(who, 'GET', `/api/orders/${id}/receipt`);

beforeAll(async () => {
  app = await buildApp();
  await login('fin', 'FINANCEIRO', 1);
  await login('at', 'ATENDIMENTO', 2);
  await login('prod', 'PRODUCAO', 3);
  product = (await prisma.product.create({ data: { name: `Adesivo Recibo ${tag}`, category: 'Teste', unit: 'M²', priceCents: 10000, leadDays: 2 } })).id;
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Joana Recibo ${tag}`, document: CPF, phone: '98981112233', legalBasis: 'CONTRATO' });
  expect(c.statusCode).toBe(200);
  customerId = c.json().id;
});
afterAll(async () => {
  env.CLOUD_BOX_URL = ''; env.CLOUD_BOX_KEY = '';
  await app.close();
  await prisma.$disconnect();
});

describe('emitir recibo', () => {
  it('só sai com o pedido entregue; produção não emite', async () => {
    const id = await order('PRONTO');
    const r = await receipt('at', id);
    expect(r.statusCode).toBe(409);
    expect(r.json().erro).toContain('depois que o pedido é finalizado');
    expect((await receipt('prod', await order())).statusCode).toBe(403);
  });

  it('sem pagamento lançado: mostra quanto falta e não gasta número', async () => {
    const id = await order();
    const r = (await receipt('at', id)).json();
    expect(r.receipt).toBeNull();
    expect(r.totals).toEqual({ paid: 0, open: 20000, settled: false });
    expect(r.issued).toEqual([]);
    expect(r.canReceive).toBe(false);
  });

  it('atendimento não dá baixa; financeiro dá baixa e o recibo sai quitado, com itens, unidade e CPF', async () => {
    const id = await order();
    expect((await call('at', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'PIX' })).statusCode).toBe(403);
    const r = await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'PIX' });
    expect(r.statusCode).toBe(200);
    const x = r.json();
    expect(x.totals).toEqual({ paid: 20000, open: 0, settled: true });
    expect(x.receipt).toMatchObject({ orderTotalCents: 20000, replaces: null, customer: { name: `Joana Recibo ${tag}`, doc: CPF_FMT, docLabel: 'CPF' } });
    expect(x.receipt.items).toEqual([{ name: `Adesivo Recibo ${tag}`, unit: 'M²', quantity: 2, unitPriceCents: 10000 }]);
    expect(x.receipt.payments).toEqual([expect.objectContaining({ method: 'Pix', amountCents: 20000 })]);
    const e = await prisma.financialEntry.findMany({ where: { orderId: id } });
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ status: 'PAGO', category: 'Vendas', method: 'PIX', amountCents: 20000 });
    // Abrir de novo sem mudança: mesmo número.
    expect((await receipt('at', id)).json().receipt.number).toBe(x.receipt.number);
    // Dar baixa de novo: recusa.
    expect((await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'PIX' })).statusCode).toBe(409);
    // O CPF não fica guardado no recibo (vem do cadastro criptografado).
    expect(JSON.stringify(await prisma.receipt.findFirst({ where: { orderId: id } }))).not.toContain(CPF);
  });

  it('pagamento parcial: baixa paga o pendente e lança só a diferença', async () => {
    const id = await order();
    const fin = await prisma.user.findFirstOrThrow({ where: { email: `fin-${tag}@recibo.local` } });
    await prisma.financialEntry.create({ data: { kind: 'RECEITA', status: 'PAGO', category: 'Sinal de pedido', description: 'Sinal', amountCents: 5000, method: 'DINHEIRO', dueDate: new Date(), paidAt: new Date(Date.now() - 86400000), orderId: id, customerId, createdById: fin.id } });
    await prisma.financialEntry.create({ data: { kind: 'RECEITA', status: 'PENDENTE', category: 'Vendas', description: 'Parcela', amountCents: 8000, dueDate: new Date(), orderId: id, customerId, createdById: fin.id } });
    const first = (await receipt('at', id)).json();
    expect(first.totals).toEqual({ paid: 5000, open: 15000, settled: false });
    const x = (await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'CARTAO_DEBITO' })).json();
    expect(x.totals.settled).toBe(true);
    expect(x.receipt.payments.map((p: { amountCents: number }) => p.amountCents)).toEqual([5000, 8000, 7000]);
    expect(x.receipt.replaces).toBe(first.receipt.number);
    expect(x.issued.map((i: { number: number; replacedBy: number | null }) => [i.number, i.replacedBy])).toEqual([[x.receipt.number, null], [first.receipt.number, x.receipt.number]]);
  });

  it('estorno no Financeiro gera recibo novo que substitui o anterior', async () => {
    const id = await order();
    const before = (await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'PIX' })).json();
    const e = await prisma.financialEntry.findFirstOrThrow({ where: { orderId: id } });
    expect((await call('fin', 'POST', `/api/finance/entries/${e.id}/reverse`, { reason: 'Pix devolvido' })).statusCode).toBe(200);
    const after = (await receipt('at', id)).json();
    expect(after.receipt).toBeNull(); // nada pago agora
    expect(after.totals.open).toBe(20000);
    const again = (await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'DINHEIRO' })).json();
    expect(again.receipt.replaces).toBe(before.receipt.number);
  });

  it('dois PCs abrindo ao mesmo tempo: um número só; numeração sem buracos', async () => {
    const id = await order();
    const fin = await prisma.user.findFirstOrThrow({ where: { email: `fin-${tag}@recibo.local` } });
    await prisma.financialEntry.create({ data: { kind: 'RECEITA', status: 'PAGO', category: 'Vendas', description: 'Pago', amountCents: 20000, method: 'PIX', dueDate: new Date(), paidAt: new Date(), orderId: id, customerId, createdById: fin.id } });
    const rs = await Promise.all([receipt('at', id), receipt('fin', id), receipt('at', id)]);
    expect(new Set(rs.map((r) => r.json().receipt.number)).size).toBe(1);
    expect(await prisma.receipt.count({ where: { orderId: id } })).toBe(1);
    const all = (await prisma.receipt.findMany({ select: { number: true }, orderBy: { number: 'asc' } })).map((r) => r.number);
    expect(all).toEqual(all.map((_, i) => all[0]! + i));
  });

  it('recibo emitido não pode ser alterado no banco; cliente anonimizado não recebe recibo', async () => {
    const rows = await prisma.$queryRawUnsafe<{ ok: boolean }[]>("SELECT has_table_privilege('clubgraf_app', 'receipts', 'UPDATE') AS ok");
    expect(rows[0]!.ok).toBe(false);
    const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Anon Recibo ${tag}`, legalBasis: 'CONTRATO' });
    const id = await order('ENTREGUE', c.json().id);
    await prisma.customer.update({ where: { id: c.json().id }, data: { anonymizedAt: new Date() } });
    expect((await receipt('at', id)).statusCode).toBe(409);
  });
});

describe('enviar recibo', () => {
  let id = '';
  beforeAll(async () => {
    id = await order();
    await call('fin', 'POST', `/api/orders/${id}/receipt/receive`, { method: 'PIX' });
  });

  it('sem a caixa na nuvem: fica na fila, mensagem pronta e auditoria', async () => {
    const r = await call('at', 'POST', `/api/orders/${id}/receipt/send`, { channel: 'whatsapp' });
    expect(r.statusCode).toBe(200);
    const x = r.json();
    expect(x).toMatchObject({ status: 'NA_FILA', waUrl: null, to: '(98) 9 ••••-2233', internet: false });
    expect(x.message).toContain('(pedido quitado)');
    expect(x.sends[0]).toMatchObject({ channel: 'whatsapp', status: 'NA_FILA' });
    expect(await prisma.auditLog.findFirst({ where: { entityId: id, action: 'recibo_enviado' } })).not.toBeNull();
  });

  it('e-mail sem e-mail no cadastro e canal inválido são recusados', async () => {
    const e = await call('at', 'POST', `/api/orders/${id}/receipt/send`, { channel: 'email' });
    expect(e.statusCode).toBe(400);
    expect(e.json().erro).toContain('não tem e-mail');
    expect((await call('at', 'POST', `/api/orders/${id}/receipt/send`, { channel: 'sms' })).statusCode).toBe(400);
  });

  it('com a caixa na nuvem: publica com a chave, envia e a fila anterior sai junto', async () => {
    const got: { auth?: string; url?: string; body?: string }[] = [];
    const srv: Server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => { got.push({ auth: req.headers.authorization, url: req.url, body }); res.writeHead(201).end(); });
    });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
    env.CLOUD_BOX_URL = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    env.CLOUD_BOX_KEY = 'chave-teste';
    try {
      const x = (await call('at', 'POST', `/api/orders/${id}/receipt/send`, { channel: 'whatsapp' })).json();
      expect(x.status).toBe('ENVIADO');
      expect(x.waUrl).toMatch(/^https:\/\/wa\.me\/5598981112233\?text=/);
      expect(x.message).toContain(x.link);
      expect(x.sends.every((s: { status: string }) => s.status === 'ENVIADO')).toBe(true);
      expect(got).toHaveLength(1);
      expect(got[0]!.auth).toBe('Bearer chave-teste');
      expect(got[0]!.url).toMatch(/^\/r\/[A-Za-z0-9_-]{22}$/);
      const sent = JSON.parse(got[0]!.body!);
      expect(sent.payload.customer).toMatchObject({ name: `Joana Recibo ${tag}`, doc: CPF_FMT });
      expect(Date.parse(sent.expiresAt) - Date.now()).toBeGreaterThan(29 * 86400000);
    } finally {
      env.CLOUD_BOX_URL = ''; env.CLOUD_BOX_KEY = '';
      srv.close();
    }
  });
});
