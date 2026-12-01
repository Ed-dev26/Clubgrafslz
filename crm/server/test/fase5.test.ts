/**
 * Fase 5 (usuários e auditoria) no banco real: o mesmo comportamento aprovado no protótipo.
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
let ipSeq = 0;
const ids: Record<string, string> = {};

type Method = 'GET' | 'POST' | 'PATCH';
const call = (cookie: string, method: Method, url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie, 'x-crm': '1' }, payload });

async function makeUser(key: string, name: string, role: 'ADMIN' | 'FINANCEIRO' | 'ATENDIMENTO' | 'PRODUCAO') {
  const u = await prisma.user.create({ data: { name: `${name} ${tag}`, email: `${key}-${tag}@fase5.local`, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  ids[key] = u.id;
  return u;
}
async function login(email: string, password = PASS) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.5.${++ipSeq}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password } });
  const c = r.cookies.find((x) => x.name === 'crm_sessao');
  return c ? `crm_sessao=${c.value}` : '';
}
const email = (key: string) => `${key}-${tag}@fase5.local`;
let admin = '';
let fin = '';

beforeAll(async () => {
  app = await buildApp();
  await makeUser('adm', 'Admin F5', 'ADMIN');
  await makeUser('fin', 'Joana F5', 'FINANCEIRO');
  await makeUser('alvo', 'Alvo F5', 'ATENDIMENTO');
  admin = await login(email('adm'));
  fin = await login(email('fin'));
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('usuários', () => {
  it('lista com computadores conectados, último PC e sem nenhum dado de senha', async () => {
    await login(email('alvo'));
    const r = await call(admin, 'GET', '/api/users');
    expect(r.statusCode).toBe(200);
    const alvo = r.json().find((u: { id: string }) => u.id === ids.alvo);
    expect(alvo).toMatchObject({ sessions: 1, roleLabel: 'Atendimento', locked: false, active: true });
    expect(alvo.lastLoginIp).toMatch(/^10\.5\./);
    expect(alvo.createdAt).toBeTruthy();
    expect(r.body).not.toMatch(/passwordHash|tokenHash|\$argon2/);
  });

  it('só o administrador gerencia usuários e vê a auditoria', async () => {
    expect((await call(fin, 'GET', '/api/users')).statusCode).toBe(403);
    expect((await call(fin, 'POST', `/api/users/${ids.alvo}/unlock`)).statusCode).toBe(403);
    expect((await call(fin, 'GET', '/api/audit')).statusCode).toBe(403);
    expect((await call(fin, 'GET', '/api/audit/pessoas')).statusCode).toBe(403);
  });

  it('edita nome e e-mail, recusa e-mail repetido e registra o antes e depois', async () => {
    const r = await call(admin, 'PATCH', `/api/users/${ids.alvo}`, { name: `Alvo Renomeado ${tag}`, email: email('alvo2') });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ name: `Alvo Renomeado ${tag}`, email: email('alvo2') });
    const dup = await call(admin, 'PATCH', `/api/users/${ids.alvo}`, { email: email('fin').toUpperCase() });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().erro).toBe('Já existe um usuário com esse e-mail.');

    const list = (await call(admin, 'GET', `/api/audit?grupo=acessos&busca=${encodeURIComponent(`Alvo Renomeado ${tag}`)}`)).json();
    const row = list.rows.find((x: { action: string }) => x.action === 'usuario_alterado');
    expect(row).toMatchObject({ label: `Alvo Renomeado ${tag}`, hasDetails: true, userName: `Admin F5 ${tag}` });
    const det = (await call(admin, 'GET', `/api/audit/${row.id}`)).json();
    expect(det.changes).toEqual([
      { field: 'name', label: 'Nome', before: `Alvo F5 ${tag}`, after: `Alvo Renomeado ${tag}` },
      { field: 'email', label: 'E-mail', before: email('alvo'), after: email('alvo2') },
    ]);
  });

  it('ninguém muda o próprio perfil, se desativa ou gera nova senha para si', async () => {
    const role = await call(admin, 'PATCH', `/api/users/${ids.adm}`, { role: 'FINANCEIRO' });
    expect(role.statusCode).toBe(409);
    expect(role.json().erro).toMatch(/próprio perfil/);
    expect((await call(admin, 'PATCH', `/api/users/${ids.adm}`, { active: false })).json().erro).toMatch(/desativar o seu próprio/);
    expect((await call(admin, 'POST', `/api/users/${ids.adm}/reset-password`)).json().erro).toMatch(/Trocar minha senha/);
    // Mudar só o próprio nome pode.
    expect((await call(admin, 'PATCH', `/api/users/${ids.adm}`, { name: `Admin F5 ${tag}` })).statusCode).toBe(200);
  });

  it('dois administradores tirando um ao outro ao mesmo tempo: sempre sobra um', async () => {
    await makeUser('adm2', 'Admin Dois F5', 'ADMIN');
    const admin2 = await login(email('adm2'));
    // Deixa só estes dois administradores ativos durante o teste.
    const others = await prisma.user.findMany({ where: { role: 'ADMIN', active: true, id: { notIn: [ids.adm!, ids.adm2!] } }, select: { id: true } });
    await prisma.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { active: false } });
    try {
      const [a, b] = await Promise.all([
        call(admin, 'PATCH', `/api/users/${ids.adm2}`, { role: 'ATENDIMENTO' }),
        call(admin2, 'PATCH', `/api/users/${ids.adm}`, { active: false }),
      ]);
      const codes = [a.statusCode, b.statusCode].sort();
      // Um passa; o outro é recusado (ou perdeu o acesso no meio do caminho).
      expect(codes[0]).toBe(200);
      expect([401, 403, 409]).toContain(codes[1]);
      expect(await prisma.user.count({ where: { role: 'ADMIN', active: true } })).toBe(1);
    } finally {
      await prisma.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { active: true } });
      await prisma.user.update({ where: { id: ids.adm! }, data: { active: true, role: 'ADMIN' } });
    }
    admin = await login(email('adm'));
  });

  it('desbloqueia quem errou a senha muitas vezes, e só quem está bloqueado', async () => {
    for (let i = 0; i < 5; i++) await login(email('alvo2'), 'senha-errada');
    expect((await call(admin, 'GET', '/api/users')).json().find((u: { id: string }) => u.id === ids.alvo).locked).toBe(true);
    const r = await call(admin, 'POST', `/api/users/${ids.alvo}/unlock`);
    expect(r.statusCode).toBe(200);
    expect(r.json().locked).toBe(false);
    expect((await call(admin, 'POST', `/api/users/${ids.alvo}/unlock`)).json().erro).toBe('Este usuário não está bloqueado.');
    expect(await login(email('alvo2'))).not.toBe('');
  });

  it('desconectar encerra a sessão em todos os computadores', async () => {
    const pc1 = await login(email('alvo2'));
    const pc2 = await login(email('alvo2'));
    expect((await call(pc1, 'GET', '/api/auth/me')).statusCode).toBe(200);
    const r = await call(admin, 'POST', `/api/users/${ids.alvo}/logout-all`);
    expect(r.json()).toMatchObject({ self: false });
    expect(r.json().encerradas).toBeGreaterThanOrEqual(2);
    expect((await call(pc1, 'GET', '/api/auth/me')).statusCode).toBe(401);
    expect((await call(pc2, 'GET', '/api/auth/me')).statusCode).toBe(401);
  });

  it('nova senha: a antiga para de funcionar e a provisória obriga a troca', async () => {
    const r = await call(admin, 'POST', `/api/users/${ids.alvo}/reset-password`);
    const temp = r.json().temporaryPassword as string;
    expect(temp).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}\d$/);
    expect(await login(email('alvo2'))).toBe('');
    const c = await login(email('alvo2'), temp);
    expect((await call(c, 'GET', '/api/auth/me')).json().mustChangePassword).toBe(true);
    expect((await call(c, 'GET', '/api/customers')).statusCode).toBe(403);
  });

  it('desativar tira o acesso na hora', async () => {
    const pc = await login(email('fin'));
    await call(admin, 'PATCH', `/api/users/${ids.fin}`, { active: false });
    expect((await call(pc, 'GET', '/api/auth/me')).statusCode).toBe(401);
    expect(await login(email('fin'))).toBe('');
    await call(admin, 'PATCH', `/api/users/${ids.fin}`, { active: true });
    fin = await login(email('fin'));
    expect(fin).not.toBe('');
  });
});

describe('auditoria', () => {
  it('filtra por assunto, pessoa e data, com 30 por página e resumo de alertas', async () => {
    const seg = (await call(admin, 'GET', '/api/audit?grupo=seguranca')).json();
    expect(seg.pageSize).toBe(30);
    expect(seg.rows.length).toBeLessThanOrEqual(30);
    expect(seg.rows.every((r: { action: string }) => ['login_falhou', 'usuario_bloqueado', 'senha_redefinida', 'usuario_desbloqueado', 'sessoes_encerradas'].includes(r.action))).toBe(true);
    expect(seg.resumo.falhas24h).toBeGreaterThanOrEqual(5);
    expect(seg.resumo.bloqueios7d).toBeGreaterThanOrEqual(1);

    const quem = (await call(admin, 'GET', `/api/audit?quem=${encodeURIComponent(`Admin F5 ${tag}`)}`)).json();
    expect(quem.total).toBeGreaterThan(0);
    expect(quem.rows.every((r: { userName: string }) => r.userName === `Admin F5 ${tag}`)).toBe(true);

    const amanha = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    expect((await call(admin, 'GET', `/api/audit?de=${amanha}`)).json().total).toBe(0);
    expect((await call(admin, 'GET', '/api/audit?de=31-12-2026')).statusCode).toBe(400);
    expect((await call(admin, 'GET', '/api/audit?grupo=qualquer')).statusCode).toBe(400);

    const pessoas = (await call(admin, 'GET', '/api/audit/pessoas')).json();
    expect(pessoas).toContain(`Admin F5 ${tag}`);
  });

  it('senha errada com e-mail que não existe aparece pelo e-mail digitado', async () => {
    await login(`ninguem-${tag}@fase5.local`, 'x');
    const r = (await call(admin, 'GET', `/api/audit?busca=ninguem-${tag}`)).json();
    expect(r.rows[0]).toMatchObject({ action: 'login_falhou', label: `ninguem-${tag}@fase5.local`, userName: null });
  });

  it('cliente anonimizado (LGPD): o nome antigo não volta a aparecer na auditoria', async () => {
    const c = (await call(admin, 'POST', '/api/customers', { type: 'PF', name: `Maria Sigilo ${tag}`, phone: '98988887777', legalBasis: 'CONTRATO', marketingConsent: false })).json();
    await call(admin, 'POST', `/api/customers/${c.id}/anonymize`);
    const r = (await call(admin, 'GET', '/api/audit?grupo=clientes')).json();
    const mine = r.rows.filter((x: { label: string }) => x.label.includes(c.id.slice(0, 8)));
    expect(mine.length).toBeGreaterThanOrEqual(2);
    for (const row of mine) {
      const det = await call(admin, 'GET', `/api/audit/${row.id}`);
      expect(det.body).not.toContain('Maria Sigilo');
      expect(det.body).not.toMatch(/98988887777|documentEnc|phoneEnc/);
    }
    expect((await call(admin, 'GET', `/api/audit?busca=${encodeURIComponent(`Maria Sigilo ${tag}`)}`)).json().total).toBe(0);
  });

  it('registro que não existe ou id inválido', async () => {
    expect((await call(admin, 'GET', '/api/audit/999999999999')).statusCode).toBe(404);
    expect((await call(admin, 'GET', '/api/audit/abc')).statusCode).toBe(400);
  });

  it('a auditoria não pode ser alterada nem apagada pelo sistema', async () => {
    await expect(prisma.$executeRaw`UPDATE audit_log SET action = 'x' WHERE id = (SELECT max(id) FROM audit_log)`).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM audit_log WHERE id = (SELECT max(id) FROM audit_log)`).rejects.toThrow();
  });
});

describe('busca da auditoria', () => {
  it('acha o pedido por "1012", "#1012" ou "pedido 1012", e pelo nome do cliente', async () => {
    const p = await prisma.product.create({ data: { name: `Produto F5 ${tag}`, category: 'Teste', priceCents: 5000 } });
    const c = (await call(admin, 'POST', '/api/customers', { type: 'PJ', name: `Padaria Busca ${tag}`, legalBasis: 'CONTRATO', marketingConsent: false })).json();
    const o = (await call(admin, 'POST', '/api/orders', { customerId: c.id, items: [{ productId: p.id, quantity: 1 }] })).json();
    for (const q of [String(o.number), `#${o.number}`, `Pedido ${o.number}`]) {
      const r = (await call(admin, 'GET', `/api/audit?grupo=pedidos&busca=${encodeURIComponent(q)}`)).json();
      expect(r.rows.map((x: { label: string }) => x.label)).toContain(`Pedido #${o.number}`);
    }
    const byCustomer = (await call(admin, 'GET', `/api/audit?busca=${encodeURIComponent(`padaria busca ${tag}`)}`)).json();
    const labels = byCustomer.rows.map((x: { label: string }) => x.label);
    expect(labels).toContain(`Padaria Busca ${tag}`);
    expect(labels).toContain(`Pedido #${o.number}`);
  });
});
