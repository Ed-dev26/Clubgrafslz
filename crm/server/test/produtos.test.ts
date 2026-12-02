/**
 * Cadastro de produtos no banco real (aprovado no protótipo): preço, custo só para quem vê o financeiro,
 * histórico de preço, nome repetido, produto sem preço fora do pedido, desativar e apagar.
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

const call = (who: Who, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'ADMIN' | 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@produtos.local`;
  await prisma.user.create({ data: { name: `${who} Prod`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.7.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}

const base = (extra: object = {}) => ({ name: `Panfleto ${tag}`, category: 'Impressos', unit: 'MIL', description: 'Couché 115g 4x4', priceCents: 18000, costCents: 9000, leadDays: 3, ...extra });

beforeAll(async () => {
  app = await buildApp();
  await login('adm', 'ADMIN', 1);
  await login('at', 'ATENDIMENTO', 2);
  await login('prod', 'PRODUCAO', 3);
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Cliente Prod ${tag}`, phone: '98988886666', legalBasis: 'CONTRATO', marketingConsent: false });
  customerId = c.json().id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('cadastrar produto', () => {
  let id = '';
  it('admin cadastra; nome com espaços sobrando fica limpo; histórico começa com o primeiro preço', async () => {
    const r = await call('adm', 'POST', '/api/products', base({ name: `  Panfleto   ${tag} ` }));
    expect(r.statusCode).toBe(200);
    const p = r.json();
    id = p.id;
    expect(p).toMatchObject({ name: `Panfleto ${tag}`, unit: 'MIL', description: 'Couché 115g 4x4', priceCents: 18000, costCents: 9000, active: true, usedIn: 0 });
    expect(p.priceHistory).toEqual([expect.objectContaining({ fromCents: null, toCents: 18000, by: 'adm Prod' })]);
    const a = await prisma.auditLog.findFirst({ where: { entityId: id, action: 'produto_criado' } });
    expect(a).not.toBeNull();
  });

  it('nome repetido (maiúscula/minúscula não importa) é recusado', async () => {
    const r = await call('adm', 'POST', '/api/products', base({ name: `PANFLETO ${tag}` }));
    expect(r.statusCode).toBe(409);
    expect(r.json().erro).toContain('Já existe um produto com esse nome');
  });

  it('validação em português: nome curto, unidade, preço zero, prazo acima de 60', async () => {
    const cases: [object, string][] = [
      [{ name: 'ab' }, 'pelo menos 3 letras'],
      [{ unit: 'XX' }, 'Escolha a unidade'],
      [{ priceCents: 0 }, 'Preço de venda inválido'],
      [{ leadDays: 61 }, '0 a 60 dias'],
      [{ costCents: -1 }, 'Custo inválido'],
    ];
    for (const [extra, msg] of cases) {
      const r = await call('adm', 'POST', '/api/products', base({ name: `Valida ${tag} ${msg}`, ...extra }));
      expect(r.statusCode, msg).toBe(400);
      expect(r.json().erro).toContain(msg);
    }
  });

  it('só o administrador cadastra e altera; atendimento e produção recebem 403', async () => {
    expect((await call('at', 'POST', '/api/products', base({ name: `Outro ${tag}` }))).statusCode).toBe(403);
    expect((await call('prod', 'PUT', `/api/products/${id}`, base())).statusCode).toBe(403);
    expect((await call('at', 'DELETE', `/api/products/${id}`)).statusCode).toBe(403);
  });

  it('custo só aparece para quem vê o financeiro', async () => {
    const adm = (await call('adm', 'GET', '/api/products?todos=1')).json().find((p: { id: string }) => p.id === id);
    const at = (await call('at', 'GET', '/api/products?todos=1')).json().find((p: { id: string }) => p.id === id);
    expect(adm.costCents).toBe(9000);
    expect(at).toBeDefined();
    expect(at.costCents).toBeUndefined();
    expect(at.priceHistory).toEqual([]);
  });

  it('trocar o preço grava no histórico; salvar sem trocar não grava', async () => {
    await call('adm', 'PUT', `/api/products/${id}`, base({ priceCents: 19500 }));
    const r = await call('adm', 'PUT', `/api/products/${id}`, base({ priceCents: 19500, description: 'Couché 150g' }));
    const p = r.json();
    expect(p.priceHistory.map((h: { toCents: number }) => h.toCents)).toEqual([18000, 19500]);
    expect(p.description).toBe('Couché 150g');
  });

  it('pedido usa o preço novo; pedido antigo continua com o preço da época', async () => {
    const o = await call('at', 'POST', '/api/orders', { customerId, items: [{ productId: id, quantity: 1 }] });
    expect(o.statusCode).toBe(200);
    expect(o.json().totalCents).toBe(19500);
    await call('adm', 'PUT', `/api/products/${id}`, base({ priceCents: 21000 }));
    const again = (await call('at', 'GET', `/api/orders/${o.json().id}`)).json();
    expect(again.totalCents).toBe(19500);
  });

  it('produto usado em pedido não pode ser apagado: pede para desativar', async () => {
    const r = await call('adm', 'DELETE', `/api/products/${id}`);
    expect(r.statusCode).toBe(409);
    expect(r.json().erro).toContain('Desative em vez de apagar');
  });

  it('desativado some do pedido novo e volta ao reativar; auditoria registra os dois', async () => {
    await call('adm', 'PUT', `/api/products/${id}`, base({ priceCents: 21000, active: false }));
    const list = (await call('at', 'GET', '/api/products')).json();
    expect(list.some((p: { id: string }) => p.id === id)).toBe(false);
    const o = await call('at', 'POST', '/api/orders', { customerId, items: [{ productId: id, quantity: 1 }] });
    expect(o.statusCode).toBeGreaterThanOrEqual(400);
    await call('adm', 'PUT', `/api/products/${id}`, base({ priceCents: 21000, active: true }));
    expect((await call('at', 'GET', '/api/products')).json().some((p: { id: string }) => p.id === id)).toBe(true);
    const acts = (await prisma.auditLog.findMany({ where: { entityId: id } })).map((a) => a.action);
    expect(acts).toEqual(expect.arrayContaining(['produto_desativado', 'produto_reativado']));
  });
});

describe('produto sem preço e apagar', () => {
  it('pode ser cadastrado sem preço, mas não entra em pedido', async () => {
    const r = await call('adm', 'POST', '/api/products', base({ name: `Sem preço ${tag}`, priceCents: null, costCents: null }));
    expect(r.statusCode).toBe(200);
    expect(r.json().priceHistory).toEqual([]);
    const o = await call('at', 'POST', '/api/orders', { customerId, items: [{ productId: r.json().id, quantity: 1 }] });
    expect(o.statusCode).toBe(400);
    expect(o.json().erro).toContain('ainda não tem preço');
  });

  it('nunca usado: apaga de verdade e registra na auditoria', async () => {
    const id = (await call('adm', 'POST', '/api/products', base({ name: `Apagar ${tag}` }))).json().id;
    const r = await call('adm', 'DELETE', `/api/products/${id}`);
    expect(r.statusCode).toBe(200);
    expect(await prisma.product.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.auditLog.findFirst({ where: { entityId: id, action: 'produto_apagado' } })).not.toBeNull();
  });

  it('o banco recusa preço negativo mesmo se alguém pular a tela', async () => {
    await expect(prisma.product.create({ data: { name: `Negativo ${tag}`, category: 'X', priceCents: -5, leadDays: 1 } })).rejects.toThrow();
  });

  it('o histórico de preço não pode ser alterado pelo usuário do aplicativo', async () => {
    const rows = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(
      "SELECT has_table_privilege('clubgraf_app', 'product_price_changes', 'UPDATE') AS ok");
    expect(rows[0]!.ok).toBe(false);
  });
});
