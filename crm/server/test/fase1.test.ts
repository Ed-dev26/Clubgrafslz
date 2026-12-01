/**
 * Fase 1 (login e painel) no banco real.
 * Confere no servidor o mesmo comportamento aprovado no protótipo.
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
const email = (p: string) => `${p}-${tag}@fase1.local`;
let ip = 100;

async function login(e: string, password = PASS) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.1.0.${ip++}`, headers: { 'x-crm': '1' }, payload: { email: e, password } });
  const c = r.cookies.find((x) => x.name === 'crm_sessao');
  return { status: r.statusCode, body: r.json(), cookie: c ? `crm_sessao=${c.value}` : '' };
}
const call = (cookie: string, method: 'GET' | 'POST', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie, 'x-crm': '1' }, payload });

beforeAll(async () => {
  app = await buildApp();
  const passwordHash = await hashPassword(PASS);
  await prisma.user.createMany({
    data: [
      { name: 'Admin Fase1', email: email('admin'), role: 'ADMIN', passwordHash, mustChangePassword: false },
      { name: 'Rita Produção', email: email('prod'), role: 'PRODUCAO', passwordHash, mustChangePassword: false },
      { name: 'Novo Funcionário', email: email('novo'), role: 'ATENDIMENTO', passwordHash, mustChangePassword: true },
      { name: 'Ocioso', email: email('ocioso'), role: 'ATENDIMENTO', passwordHash, mustChangePassword: false },
      { name: 'Desligado', email: email('inativo'), role: 'ATENDIMENTO', passwordHash, mustChangePassword: false, active: false },
    ],
  });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('painel por perfil', () => {
  it('administrador recebe valores, gráfico de 6 meses e situação do backup', async () => {
    const { cookie } = await login(email('admin'));
    const r = await call(cookie, 'GET', '/api/dashboard');
    expect(r.statusCode).toBe(200);
    const d = r.json();
    for (const k of ['revenue', 'expenses', 'balance', 'receivable', 'payable', 'ordersByStatus', 'topCustomers', 'upcoming']) expect(d).toHaveProperty(k);
    expect(d.months).toHaveLength(6);
    expect(d).toHaveProperty('backup');
    expect(d.balance).toBe(d.revenue - d.expenses);
  });

  it('produção recebe só pedidos, sem nenhum valor em dinheiro', async () => {
    const { cookie } = await login(email('prod'));
    const r = await call(cookie, 'GET', '/api/dashboard');
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.json()).sort()).toEqual(['lateOrders', 'ordersByStatus', 'ordersMonth']);
  });
});

describe('primeiro acesso', () => {
  it('funcionário novo só entra no sistema depois de criar a própria senha', async () => {
    const { cookie, body } = await login(email('novo'));
    expect(body.mustChangePassword).toBe(true);
    expect((await call(cookie, 'GET', '/api/dashboard')).statusCode).toBe(403);
    expect((await call(cookie, 'GET', '/api/auth/me')).statusCode).toBe(200);

    const fraca = await call(cookie, 'POST', '/api/auth/change-password', { current: PASS, next: 'curta1' });
    expect(fraca.statusCode).toBe(400);
    const errada = await call(cookie, 'POST', '/api/auth/change-password', { current: 'nao-e-essa-1', next: 'Grafica2026forte' });
    expect(errada.statusCode).toBe(400);

    const ok = await call(cookie, 'POST', '/api/auth/change-password', { current: PASS, next: 'Grafica2026forte' });
    expect(ok.statusCode).toBe(200);
    expect((await call(cookie, 'GET', '/api/dashboard')).statusCode).toBe(200);
    expect((await login(email('novo'), PASS)).status).toBe(401);
    expect((await login(email('novo'), 'Grafica2026forte')).status).toBe(200);
  });
});

describe('sessão', () => {
  it('sair encerra a sessão no servidor (o cookie antigo não serve mais)', async () => {
    const { cookie } = await login(email('admin'));
    expect((await call(cookie, 'POST', '/api/auth/logout')).statusCode).toBeLessThan(300);
    expect((await call(cookie, 'GET', '/api/dashboard')).statusCode).toBe(401);
  });

  it('30 minutos parado encerram a sessão', async () => {
    const { cookie } = await login(email('ocioso'));
    const u = await prisma.user.findUniqueOrThrow({ where: { email: email('ocioso') } });
    await prisma.session.updateMany({ where: { userId: u.id }, data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) } });
    expect((await call(cookie, 'GET', '/api/dashboard')).statusCode).toBe(401);
  });

  it('usuário desativado não entra, e senha errada não revela que o e-mail existe', async () => {
    const certa = await login(email('inativo'));
    expect(certa.status).toBe(403);
    expect(certa.cookie).toBe('');
    const errada = await login(email('inativo'), 'errada-123456');
    const inexistente = await login(`ninguem-${tag}@fase1.local`, 'errada-123456');
    expect(errada.status).toBe(401);
    expect(errada.body.error ?? errada.body.erro ?? errada.body.message).toBe(inexistente.body.error ?? inexistente.body.erro ?? inexistente.body.message);
  });
});

describe('comparação com o mês passado', () => {
  it('compara só até o mesmo dia do mês passado', async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: email('admin') } });
    const now = new Date();
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    // Receita no fim do mês passado (depois do "mesmo dia"): não deve entrar na comparação.
    const depois = new Date(now.getFullYear(), now.getMonth(), 0, 12); // último dia do mês passado
    const { cookie } = await login(email('admin'));
    const antes = (await call(cookie, 'GET', '/api/dashboard')).json().prevRevenue;
    await prisma.financialEntry.create({
      data: { kind: 'RECEITA', status: 'PAGO', description: `teste-${tag}`, category: 'Teste', amountCents: 777, method: 'PIX', dueDate: depois, paidAt: depois, createdById: admin.id },
    });
    const depoisValor = (await call(cookie, 'GET', '/api/dashboard')).json().prevRevenue;
    const contaNoPeriodo = depois.getDate() <= now.getDate() && depois >= prevStart;
    expect(depoisValor - antes).toBe(contaNoPeriodo ? 777 : 0);
  });
});
