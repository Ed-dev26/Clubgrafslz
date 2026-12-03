/**
 * Testes de ponta a ponta na API, com banco PostgreSQL de teste.
 * Conferem as regras de segurança mais importantes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const PASS = 'Teste-Seguro-2026';
const emails = { admin: `admin-${tag}@teste.local`, prod: `prod-${tag}@teste.local`, fin: `fin-${tag}@teste.local` };

const cookies = new Map<string, string>();
let ipCounter = 10;
/** Cada login usa um IP diferente, para não esbarrar no limite de 10 tentativas por minuto por computador. */
async function login(email: string, password = PASS) {
  if (password === PASS && cookies.has(email)) return { status: 200, cookie: cookies.get(email)! };
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.0.0.${ipCounter++}`, headers: { 'x-crm': '1' }, payload: { email, password } });
  const c = r.cookies.find((x) => x.name === 'crm_sessao');
  const cookie = c ? `crm_sessao=${c.value}` : '';
  if (cookie && password === PASS) cookies.set(email, cookie);
  return { status: r.statusCode, cookie };
}
const call = (cookie: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie, 'x-crm': '1' }, payload });

beforeAll(async () => {
  app = await buildApp();
  const passwordHash = await hashPassword(PASS);
  await prisma.user.createMany({
    data: [
      { name: 'Admin Teste', email: emails.admin, role: 'ADMIN', passwordHash, mustChangePassword: false },
      { name: 'Produção Teste', email: emails.prod, role: 'PRODUCAO', passwordHash, mustChangePassword: false },
      { name: 'Financeiro Teste', email: emails.fin, role: 'FINANCEIRO', passwordHash, mustChangePassword: false },
    ],
  });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('login e sessão', () => {
  it('sem login, a API recusa', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/dashboard' });
    expect(r.statusCode).toBe(401);
  });
  it('senha errada dá a mesma mensagem que e-mail inexistente', async () => {
    const a = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'x-crm': '1' }, payload: { email: emails.admin, password: 'errada-123456' } });
    const b = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'x-crm': '1' }, payload: { email: `nao-existe-${tag}@x.com`, password: 'errada-123456' } });
    expect(a.statusCode).toBe(401);
    expect(a.json().erro).toBe(b.json().erro);
  });
  it('limita tentativas de login por computador', async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: '10.9.9.9', headers: { 'x-crm': '1' }, payload: { email: `x-${tag}@x.com`, password: 'errada-123456' } })).statusCode;
    }
    expect(last).toBe(429);
  });
  it('bloqueia após 5 tentativas erradas', async () => {
    const email = `bloq-${tag}@teste.local`;
    await prisma.user.create({ data: { name: 'Bloq', email, role: 'ATENDIMENTO', passwordHash: await hashPassword(PASS), mustChangePassword: false } });
    for (let i = 0; i < 5; i++) await login(email, 'errada-123456');
    const r = await login(email);
    expect(r.status).toBe(423);
  });
  it('cookie de sessão é HttpOnly e SameSite=Strict', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'x-crm': '1' }, payload: { email: emails.admin, password: PASS } });
    const c = r.cookies.find((x) => x.name === 'crm_sessao')!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe('Strict');
  });
  it('bloqueia alteração sem o cabeçalho anti-CSRF', async () => {
    const { cookie } = await login(emails.admin);
    const r = await app.inject({ method: 'POST', url: '/api/customers', headers: { cookie }, payload: { type: 'PF', name: 'X' } });
    expect(r.statusCode).toBe(403);
  });
});

describe('perfis no servidor', () => {
  it('produção não acessa financeiro nem clientes', async () => {
    const { cookie } = await login(emails.prod);
    expect((await call(cookie, 'GET', '/api/finance/entries')).statusCode).toBe(403);
    expect((await call(cookie, 'GET', '/api/customers')).statusCode).toBe(403);
    const dash = (await call(cookie, 'GET', '/api/dashboard')).json();
    expect(dash.revenue).toBeUndefined();
  });
  it('financeiro não gerencia usuários', async () => {
    const { cookie } = await login(emails.fin);
    expect((await call(cookie, 'GET', '/api/users')).statusCode).toBe(403);
  });
});

describe('clientes e LGPD', () => {
  it('CPF é guardado criptografado e recusa CPF inválido', async () => {
    const { cookie } = await login(emails.admin);
    const bad = await call(cookie, 'POST', '/api/customers', { type: 'PF', name: 'Cliente Inválido', document: '123.456.789-00' });
    expect(bad.statusCode).toBe(400);
    const ok = await call(cookie, 'POST', '/api/customers', { type: 'PF', name: `Cliente ${tag}`, document: '529.982.247-25', phone: '98999990000' });
    if (ok.statusCode === 409) return; // CPF de exemplo já cadastrado em outra rodada
    expect(ok.statusCode).toBe(200);
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: ok.json().id } });
    expect(row.documentEnc).not.toContain('52998224725');
    expect(row.phoneEnc).not.toContain('98999990000');
  });
  it('anonimizar apaga dados pessoais e fica na auditoria', async () => {
    const { cookie } = await login(emails.admin);
    const c = (await call(cookie, 'POST', '/api/customers', { type: 'PF', name: `Anon ${tag}`, email: `anon-${tag}@x.com` })).json();
    expect((await call(cookie, 'POST', `/api/customers/${c.id}/anonymize`)).statusCode).toBe(200);
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.email).toBeNull();
    expect(row.name).not.toContain(tag);
    expect(await prisma.auditLog.count({ where: { entityId: c.id, action: 'lgpd_anonimizacao' } })).toBe(1);
  });
});

describe('financeiro', () => {
  it('estorno cria lançamento contrário e o original continua', async () => {
    const { cookie } = await login(emails.fin);
    const e = (await call(cookie, 'POST', '/api/finance/entries', { kind: 'RECEITA', description: `Teste ${tag}`, category: 'Vendas', amountCents: 5000, dueDate: new Date().toISOString().slice(0, 10), paid: true, method: 'PIX' })).json().rows[0];
    const r = await call(cookie, 'POST', `/api/finance/entries/${e.id}/reverse`, { reason: 'Lançado em duplicidade' });
    expect(r.statusCode).toBe(200);
    expect(r.json().kind).toBe('DESPESA');
    expect(r.json().reversalOfId).toBe(e.id);
    const again = await call(cookie, 'POST', `/api/finance/entries/${e.id}/reverse`, { reason: 'De novo, teste' });
    expect(again.statusCode).toBe(409);
  });
  it('o banco impede apagar lançamento e mudar valor de lançamento pago', async () => {
    const e = await prisma.financialEntry.findFirstOrThrow({ where: { status: 'PAGO' } });
    await expect(prisma.financialEntry.delete({ where: { id: e.id } })).rejects.toThrow();
    await expect(prisma.financialEntry.update({ where: { id: e.id }, data: { amountCents: 1 } })).rejects.toThrow();
  });
  it('valor zero ou negativo é recusado', async () => {
    const { cookie } = await login(emails.fin);
    const r = await call(cookie, 'POST', '/api/finance/entries', { kind: 'DESPESA', description: 'x teste', category: 'Aluguel', amountCents: -10, dueDate: new Date().toISOString().slice(0, 10) });
    expect(r.statusCode).toBe(400);
  });
});

describe('auditoria', () => {
  it('o banco impede alterar ou apagar a auditoria', async () => {
    const row = await prisma.auditLog.findFirstOrThrow();
    await expect(prisma.auditLog.update({ where: { id: row.id }, data: { action: 'adulterado' } })).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id: row.id } })).rejects.toThrow();
  });
  it('senha nunca aparece na auditoria', async () => {
    const rows = await prisma.auditLog.findMany({ where: { entity: 'user' }, take: 200 });
    expect(JSON.stringify(rows.map((r) => ({ ...r, id: String(r.id) })))).not.toContain('$argon2');
  });
});
