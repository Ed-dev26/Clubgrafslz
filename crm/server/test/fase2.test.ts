/**
 * Fase 2 (clientes) no banco real: o mesmo comportamento aprovado no protótipo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

let app: FastifyInstance;
let cookie = '';
const tag = randomBytes(4).toString('hex');
const PASS = 'Teste-Seguro-2026';
// Números únicos por execução, para o teste poder rodar várias vezes no mesmo banco.
const n = parseInt(tag.slice(0, 6), 16) % 10_000_000;
const tel = `9899${String(n).padStart(7, '0')}`;
function cpf(seed: number) {
  const d = String(seed).padStart(9, '0').slice(-9).split('').map(Number);
  for (const len of [9, 10]) { let s = 0; for (let i = 0; i < len; i++) s += d[i]! * (len + 1 - i); d.push(((s * 10) % 11) % 10); }
  return d.join('');
}
const cpfA = cpf(n * 7 + 11);
const cpfB = cpf(n * 7 + 13);

const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie, 'x-crm': '1' }, payload });

beforeAll(async () => {
  app = await buildApp();
  await prisma.user.create({ data: { name: 'Atendimento F2', email: `at-${tag}@fase2.local`, role: 'ATENDIMENTO', passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.2.0.${n % 200}`, headers: { 'x-crm': '1' }, payload: { email: `at-${tag}@fase2.local`, password: PASS } });
  cookie = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

let idA = '';
let idB = '';

describe('cadastro e busca', () => {
  it('cadastra e acha pelo WhatsApp com e sem DDD, com e sem máscara', async () => {
    const a = await call('POST', '/api/customers', { type: 'PF', name: `Ana Busca ${tag}`, document: cpfA, phone: tel });
    expect(a.statusCode).toBe(200);
    idA = a.json().id;
    for (const busca of [tel, `(${tel.slice(0, 2)}) ${tel.slice(2, 7)}-${tel.slice(7)}`, tel.slice(2), tel.slice(-8)]) {
      const r = await call('GET', `/api/customers?busca=${encodeURIComponent(busca)}`);
      expect(r.json().rows.map((x: { id: string }) => x.id), `busca ${busca}`).toContain(idA);
    }
  });

  it('telefone fica criptografado e o índice não revela o número', async () => {
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: idA } });
    expect(row.phoneEnc).not.toContain(tel);
    expect(row.phoneTailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.phoneTailHash).not.toContain(tel.slice(-8));
  });

  it('CPF repetido diz de qual cliente é', async () => {
    const r = await call('POST', '/api/customers', { type: 'PF', name: 'Outro', document: cpfA });
    expect(r.statusCode).toBe(409);
    expect(r.json().erro).toContain(`Ana Busca ${tag}`);
  });

  it('telefone incompleto é recusado', async () => {
    const r = await call('POST', '/api/customers', { type: 'PF', name: 'Tel Curto', phone: '98981' });
    expect(r.statusCode).toBe(400);
  });

  it('a lista informa o tamanho da página', async () => {
    const r = await call('GET', '/api/customers?pagina=1');
    expect(r.json().pageSize).toBe(20);
    expect(r.json().rows.length).toBeLessThanOrEqual(20);
  });
});

describe('edição', () => {
  it('editar sem mandar CPF e telefone mantém os dois', async () => {
    const b = await call('POST', '/api/customers', { type: 'PF', name: `Bruno ${tag}`, document: cpfB, phone: '98988887777' });
    idB = b.json().id;
    const r = await call('PUT', `/api/customers/${idB}`, { type: 'PF', name: `Bruno Editado ${tag}`, city: 'Raposa' });
    expect(r.statusCode).toBe(200);
    const d = (await call('GET', `/api/customers/${idB}`)).json();
    expect(d.name).toBe(`Bruno Editado ${tag}`);
    expect(d.document).toBe(cpfB);
    expect(d.phone).toBe('98988887777');
  });

  it('editar mandando vazio apaga o telefone', async () => {
    await call('PUT', `/api/customers/${idB}`, { type: 'PF', name: `Bruno Editado ${tag}`, phone: '' });
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: idB } });
    expect(row.phoneEnc).toBeNull();
    expect(row.phoneTailHash).toBeNull();
  });

  it('editar com o CPF de outro cliente dá aviso claro (não erro 500)', async () => {
    const r = await call('PUT', `/api/customers/${idB}`, { type: 'PF', name: 'Bruno', document: cpfA });
    expect(r.statusCode).toBe(409);
    expect(r.json().erro).toContain(`Ana Busca ${tag}`);
  });

  it('editar mantendo o próprio CPF funciona', async () => {
    const r = await call('PUT', `/api/customers/${idB}`, { type: 'PF', name: 'Bruno', document: cpfB });
    expect(r.statusCode).toBe(200);
  });

  it('mudar de pessoa física para empresa sem informar o CNPJ é recusado', async () => {
    const r = await call('PUT', `/api/customers/${idB}`, { type: 'PJ', name: 'Bruno ME' });
    expect(r.statusCode).toBe(400);
  });

  it('cada alteração fica na auditoria', async () => {
    const logs = await prisma.auditLog.count({ where: { entity: 'customer', entityId: idB, action: 'cliente_alterado' } });
    expect(logs).toBeGreaterThanOrEqual(3);
  });
});
