/**
 * Pacote 3 "Cliente volta" no banco real: origem do cliente, painel de origens,
 * histórico do cliente com itens (para repetir) e lembrete de recompra com a regra da LGPD.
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
const DAY = 86400000;
let bloco = '';
let caneca = '';
const ids: Record<'sim' | 'nao' | 'uma' | 'cedo' | 'cancelado', string> = { sim: '', nao: '', uma: '', cedo: '', cancelado: '' };

const call = (who: Who, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'ADMIN' | 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@volta.local`;
  await prisma.user.create({ data: { name: `${who} Volta`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.8.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}

/** Pedido entregue N dias atrás (direto no banco, para simular o passado). */
async function bought(customerId: string, productId: string, daysAgo: number, quantity = 10, status: 'ENTREGUE' | 'CANCELADO' = 'ENTREGUE') {
  await prisma.order.create({
    data: { customerId, status, totalCents: 1000 * quantity, subtotalCents: 1000 * quantity, createdAt: new Date(Date.now() - daysAgo * DAY), items: { create: [{ productId, quantity, unitPriceCents: 1000 }] } },
  });
}

const reminders = async (who: Who = 'at') => {
  const r = await call(who, 'GET', '/api/repurchase');
  expect(r.statusCode).toBe(200);
  return (r.json().rows as { key: string; customer: { id: string; consent: boolean }; product: { id: string }; interval: number; lateBy: number; times: number; lastQuantity: number }[])
    .filter((x) => Object.values(ids).includes(x.customer.id));
};

beforeAll(async () => {
  app = await buildApp();
  await login('adm', 'ADMIN', 1);
  await login('at', 'ATENDIMENTO', 2);
  await login('prod', 'PRODUCAO', 3);
  bloco = (await prisma.product.create({ data: { name: `Bloco Volta ${tag}`, category: 'Teste', priceCents: 1000, leadDays: 2 } })).id;
  caneca = (await prisma.product.create({ data: { name: `Caneca Volta ${tag}`, category: 'Teste', priceCents: 2500, leadDays: 2 } })).id;
  const mk = async (k: keyof typeof ids, consent: boolean, origin: string | null) => {
    const r = await call('at', 'POST', '/api/customers', { type: 'PF', name: `${k} Volta ${tag}`, phone: '98987654321', legalBasis: 'CONTRATO', marketingConsent: consent, origin });
    expect(r.statusCode).toBe(200);
    ids[k] = r.json().id;
  };
  await mk('sim', true, 'Instagram');
  await mk('nao', false, 'Indicação de cliente');
  await mk('uma', true, null);
  await mk('cedo', true, 'Instagram');
  await mk('cancelado', true, 'Google');
  // Compra a cada 30 dias; a última foi há 35: passou 5 dias da hora.
  for (const k of ['sim', 'nao'] as const) { await bought(ids[k], bloco, 65, 10); await bought(ids[k], bloco, 35, 12); }
  await bought(ids.uma, bloco, 40);
  await bought(ids.cedo, bloco, 31); await bought(ids.cedo, bloco, 1); // próxima só daqui a 29 dias
  await bought(ids.cancelado, bloco, 65); await bought(ids.cancelado, bloco, 35, 10, 'CANCELADO');
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('como conheceu a ClubGraf', () => {
  it('grava a origem; editar sem mandar a origem não apaga; vazio = não informado', async () => {
    const c = (await call('at', 'GET', `/api/customers/${ids.sim}`)).json();
    expect(c.origin).toBe('Instagram');
    const base = { type: 'PF', name: c.name, legalBasis: 'CONTRATO', marketingConsent: true };
    expect((await call('at', 'PUT', `/api/customers/${ids.sim}`, base)).json().origin).toBe('Instagram');
    expect((await call('at', 'PUT', `/api/customers/${ids.sim}`, { ...base, origin: '' })).json().origin).toBeNull();
    expect((await call('at', 'PUT', `/api/customers/${ids.sim}`, { ...base, origin: 'Instagram' })).json().origin).toBe('Instagram');
  });

  it('origem fora da lista é recusada (na tela e no banco)', async () => {
    const r = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Errado ${tag}`, origin: 'Panfleto na rua', legalBasis: 'CONTRATO' });
    expect(r.statusCode).toBe(400);
    expect(r.json().erro).toContain('como o cliente conheceu');
    await expect(prisma.customer.update({ where: { id: ids.uma }, data: { origin: 'Qualquer' } })).rejects.toThrow();
  });

  it('painel de origens: quantos clientes e novos em 90 dias; valor só para quem vê o financeiro', async () => {
    const adm = (await call('adm', 'GET', '/api/customers/origens')).json();
    const at = (await call('at', 'GET', '/api/customers/origens')).json();
    const insta = adm.rows.find((r: { origin: string | null }) => r.origin === 'Instagram');
    expect(insta.customers).toBeGreaterThanOrEqual(2);
    expect(insta.newLast90).toBeGreaterThanOrEqual(2);
    expect(insta.spentCents).toBeGreaterThanOrEqual(12000 + 10000 + 20000);
    expect(at.rows.every((r: object) => !('spentCents' in r))).toBe(true);
    expect(adm.rows.at(-1).origin === null || adm.rows.every((r: { origin: string | null }) => r.origin !== null)).toBe(true);
    expect((await call('prod', 'GET', '/api/customers/origens')).statusCode).toBe(403);
  });

  it('a exportação LGPD inclui como o cliente conheceu', async () => {
    const r = await call('adm', 'GET', `/api/customers/${ids.sim}/export`);
    expect(r.json().titular.comoConheceu).toBe('Instagram');
  });
});

describe('histórico do cliente para repetir', () => {
  it('cada pedido vem com produto e quantidade', async () => {
    const c = (await call('at', 'GET', `/api/customers/${ids.sim}`)).json();
    expect(c.orders).toHaveLength(2);
    expect(c.orders[0].items).toEqual([{ productId: bloco, quantity: 12, name: `Bloco Volta ${tag}` }]);
  });
});

describe('lembrete de recompra', () => {
  it('avisa quem comprou 2 vezes e passou da hora; não avisa compra única, cedo demais nem pedido cancelado', async () => {
    const rows = await reminders();
    const who = rows.map((r) => r.customer.id).sort();
    expect(who).toEqual([ids.sim, ids.nao].sort());
    const r = rows.find((x) => x.customer.id === ids.sim)!;
    expect(r).toMatchObject({ interval: 30, lateBy: 5, times: 2, lastQuantity: 12 });
  });

  it('produção não vê; atendimento vê', async () => {
    expect((await call('prod', 'GET', '/api/repurchase')).statusCode).toBe(403);
  });

  it('LGPD: sem autorização de promoções o sistema recusa oferecer', async () => {
    const r = (await reminders()).find((x) => x.customer.id === ids.nao)!;
    const o = await call('at', 'POST', `/api/repurchase/${encodeURIComponent(r.key)}/offer`);
    expect(o.statusCode).toBe(409);
    expect(o.json().erro).toContain('não autorizou receber promoções');
  });

  it('oferecer: mensagem pronta com SAIR, aviso some por 15 dias e fica na auditoria', async () => {
    const r = (await reminders()).find((x) => x.customer.id === ids.sim)!;
    const o = await call('at', 'POST', `/api/repurchase/${encodeURIComponent(r.key)}/offer`);
    expect(o.statusCode).toBe(200);
    expect(o.json().message).toContain('responder SAIR');
    expect(o.json().message).toContain(`Bloco Volta ${tag}`);
    expect(o.json().waUrl).toMatch(/^https:\/\/wa\.me\/5598987654321\?text=/);
    expect((await reminders()).some((x) => x.customer.id === ids.sim)).toBe(false);
    const m = await prisma.repurchaseMark.findUniqueOrThrow({ where: { customerId_productId: { customerId: ids.sim, productId: bloco } } });
    expect(Math.round((m.until!.getTime() - Date.now()) / DAY)).toBeGreaterThanOrEqual(14);
    expect(await prisma.auditLog.findFirst({ where: { entityId: ids.sim, action: 'recompra_oferecida' } })).not.toBeNull();
  });

  it('depois dos 15 dias, se não comprou, o aviso volta', async () => {
    await prisma.repurchaseMark.update({ where: { customerId_productId: { customerId: ids.sim, productId: bloco } }, data: { until: new Date(Date.now() - 1000) } });
    expect((await reminders()).some((x) => x.customer.id === ids.sim)).toBe(true);
  });

  it('"Não oferecer mais" some de vez', async () => {
    const r = (await reminders()).find((x) => x.customer.id === ids.nao)!;
    expect((await call('at', 'POST', `/api/repurchase/${encodeURIComponent(r.key)}/dismiss`)).statusCode).toBe(200);
    expect((await reminders()).some((x) => x.customer.id === ids.nao)).toBe(false);
  });

  it('não dá para marcar cliente/produto que não está na lista, nem chave inventada; produção não pode marcar', async () => {
    const fake = `${ids.uma}:${bloco}`;
    expect((await call('at', 'POST', `/api/repurchase/${encodeURIComponent(fake)}/dismiss`)).statusCode).toBe(404);
    expect((await call('at', 'POST', `/api/repurchase/${encodeURIComponent("x'; drop")}/dismiss`)).statusCode).toBe(400);
    expect((await call('prod', 'POST', `/api/repurchase/${encodeURIComponent(fake)}/dismiss`)).statusCode).toBe(403);
  });

  it('cliente anonimizado (LGPD) e produto desativado saem da lista', async () => {
    await call('adm', 'POST', `/api/customers/${ids.sim}/anonymize`);
    expect((await reminders()).some((x) => x.customer.id === ids.sim)).toBe(false);
    await bought(ids.uma, caneca, 70); await bought(ids.uma, caneca, 36);
    expect((await reminders()).some((x) => x.customer.id === ids.uma)).toBe(true);
    await prisma.product.update({ where: { id: caneca }, data: { active: false } });
    expect((await reminders()).some((x) => x.customer.id === ids.uma)).toBe(false);
  });
});
