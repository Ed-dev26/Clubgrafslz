/**
 * Fase 4 (financeiro) no banco real: o mesmo comportamento aprovado no protótipo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';
import { todayYmd, sameDayIn } from '../src/lib/finance.js';

let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
const today = todayYmd();
const mes = today.slice(0, 7);
let orderId = '';
let orderNumber = 0;

const call = (who: 'fin' | 'at', method: 'GET' | 'POST', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: 'fin' | 'at', role: 'FINANCEIRO' | 'ATENDIMENTO', ip: number) {
  const email = `${who}-${tag}@fase4.local`;
  await prisma.user.create({ data: { name: who === 'fin' ? 'Joana F4' : 'Pedro F4', email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.4.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}
const lancar = (body: object) => call('fin', 'POST', '/api/finance/entries', { kind: 'DESPESA', category: 'Aluguel', amountCents: 10000, dueDate: today, description: `Teste F4 ${tag}`, ...body });

beforeAll(async () => {
  app = await buildApp();
  await login('fin', 'FINANCEIRO', 1);
  await login('at', 'ATENDIMENTO', 2);
  const p = await prisma.product.create({ data: { name: `Produto F4 ${tag}`, category: 'Teste', priceCents: 10000 } });
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Cliente F4 ${tag}`, legalBasis: 'CONTRATO', marketingConsent: false });
  const o = (await call('at', 'POST', '/api/orders', { customerId: c.json().id, items: [{ productId: p.id, quantity: 1 }] })).json();
  orderId = o.id; orderNumber = o.number;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('lançar', () => {
  it('datas voltam como AAAA-MM-DD, sem pular dia', async () => {
    const r = await lancar({ paid: true, method: 'PIX', paidAt: today });
    expect(r.statusCode).toBe(200);
    expect(r.json().rows[0]).toMatchObject({ dueDate: today, paidAt: today, status: 'PAGO', method: 'PIX' });
  });

  it('recusa categoria fora da lista, pagamento no futuro e pago sem forma', async () => {
    expect((await lancar({ category: 'Insumo' })).json().erro).toBe('Escolha a categoria.');
    expect((await lancar({ paid: true, method: 'PIX', paidAt: sameDayIn(today, 1) })).json().erro).toBe('A data do pagamento não pode ser no futuro.');
    expect((await lancar({ paid: true })).json().erro).toBe('Informe a forma de pagamento.');
  });

  it('repetir cria uma conta por mês, no mesmo dia (31 vira o último dia)', async () => {
    const r = await lancar({ repeatMonths: 3, dueDate: '2027-01-31' });
    const rows = r.json().rows;
    expect(rows.map((e: { dueDate: string }) => e.dueDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(rows[2].description).toBe(`Teste F4 ${tag} (3/3)`);
    expect(rows.every((e: { status: string }) => e.status === 'PENDENTE')).toBe(true);
  });
});

describe('recebimento ligado ao pedido', () => {
  it('mostra quanto falta e não deixa receber mais que o pedido', async () => {
    const busca = (await call('fin', 'GET', `/api/finance/pedidos?busca=${orderNumber}`)).json();
    expect(busca[0]).toMatchObject({ id: orderId, totalCents: 10000, receivedCents: 0, openCents: 10000 });
    const sinal = await call('fin', 'POST', '/api/finance/entries', { kind: 'RECEITA', category: 'Sinal de pedido', amountCents: 5000, dueDate: today, description: 'Sinal', orderId, paid: true, method: 'PIX' });
    expect(sinal.json().rows[0]).toMatchObject({ order: { id: orderId, number: orderNumber }, customer: { name: `Cliente F4 ${tag}` } });
    const resto = await call('fin', 'POST', '/api/finance/entries', { kind: 'RECEITA', category: 'Vendas', amountCents: 6000, dueDate: today, description: 'Resto', orderId });
    expect(resto.json().erro).toBe('Falta receber só R$ 50,00 deste pedido.');
    expect((await call('fin', 'POST', '/api/finance/entries', { kind: 'DESPESA', category: 'Aluguel', amountCents: 100, dueDate: today, description: 'x x', orderId })).json().erro).toBe('Só receitas podem ser ligadas a um pedido.');
  });

  it('dois recebimentos ao mesmo tempo não passam do valor do pedido', async () => {
    const body = { kind: 'RECEITA', category: 'Vendas', amountCents: 5000, dueDate: today, description: 'Resto', orderId };
    const [a, b] = await Promise.all([call('fin', 'POST', '/api/finance/entries', body), call('fin', 'POST', '/api/finance/entries', body)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 400]);
    const bal = (await call('fin', 'GET', `/api/finance/pedidos?busca=${orderNumber}`)).json()[0];
    expect(bal).toMatchObject({ receivedCents: 5000, scheduledCents: 5000, openCents: 0 });
  });
});

describe('baixa e estorno', () => {
  it('baixa grava forma e data; duas baixas ao mesmo tempo, só uma vale', async () => {
    const e = (await lancar({})).json().rows[0];
    const ontem = new Date(Date.parse(today + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    const [a, b] = await Promise.all([
      call('fin', 'POST', `/api/finance/entries/${e.id}/pay`, { method: 'BOLETO', paidAt: ontem }),
      call('fin', 'POST', `/api/finance/entries/${e.id}/pay`, { method: 'PIX', paidAt: ontem }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const ok = (a.statusCode === 200 ? a : b).json();
    expect(ok).toMatchObject({ status: 'PAGO', paidAt: ontem });
  });

  it('baixa no futuro é recusada', async () => {
    const e = (await lancar({})).json().rows[0];
    const r = await call('fin', 'POST', `/api/finance/entries/${e.id}/pay`, { method: 'PIX', paidAt: sameDayIn(today, 1) });
    expect(r.json().erro).toBe('A data do pagamento não pode ser no futuro.');
  });

  it('dois estornos ao mesmo tempo: só um é criado', async () => {
    const e = (await lancar({ paid: true, method: 'PIX' })).json().rows[0];
    const [a, b] = await Promise.all([
      call('fin', 'POST', `/api/finance/entries/${e.id}/reverse`, { reason: 'Lançado em dobro' }),
      call('fin', 'POST', `/api/finance/entries/${e.id}/reverse`, { reason: 'Lançado em dobro' }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(await prisma.financialEntry.count({ where: { reversalOfId: e.id } })).toBe(1);
  });
});

describe('lista, resumo e planilha', () => {
  it('resumo do mês, busca por nº do pedido e vencidas de qualquer mês', async () => {
    const r = (await call('fin', 'GET', `/api/finance/entries?mes=${mes}&busca=%23${orderNumber}`)).json();
    expect(r.pageSize).toBe(20);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.rows.every((e: { order: { number: number } | null }) => e.order?.number === orderNumber)).toBe(true);
    expect(r.resumo.recebidoCents).toBeGreaterThanOrEqual(5000);
    const velha = (await lancar({ dueDate: '2025-01-10', description: `Vencida F4 ${tag}` })).json().rows[0];
    const v = (await call('fin', 'GET', `/api/finance/entries?situacao=VENCIDO&todos=1`)).json();
    expect(v.rows.some((e: { id: string }) => e.id === velha.id)).toBe(true);
    expect(v.resumo.vencidos.total).toBeGreaterThan(0);
  });

  it('planilha do mês sai em Excel no modelo da ClubGraf', async () => {
    const r = await call('fin', 'GET', `/api/finance/planilha?mes=${mes}`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('spreadsheetml');
    expect(r.headers['content-disposition']).toContain(`financeiro-clubgraf-${mes}.xlsx`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.rawPayload as unknown as ExcelJS.Buffer);
    const ws = wb.getWorksheet('Lançamentos')!;
    expect(ws.getCell('C1').value).toBe('Relatório financeiro');
    expect(ws.getRow(9).values).toEqual([undefined, 'Vencimento', 'Pago em', 'Tipo', 'Descrição', 'Categoria', 'Cliente', 'Pedido', 'Forma', 'Situação', 'Valor']);
    expect(wb.getWorksheet('Por categoria')).toBeDefined();
    expect(ws.getImages().length).toBe(1);
  });

  it('Atendimento não vê o financeiro nem baixa a planilha', async () => {
    expect((await call('at', 'GET', `/api/finance/entries`)).statusCode).toBe(403);
    expect((await call('at', 'GET', `/api/finance/planilha?mes=${mes}`)).statusCode).toBe(403);
  });
});
