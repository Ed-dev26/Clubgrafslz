/**
 * Fase 6 (backup e LGPD) no banco real: o mesmo comportamento aprovado no protótipo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { FastifyInstance } from 'fastify';

// Pastas de teste para o backup e as duas cópias (HD externo e Google Drive).
const root = mkdtempSync(join(tmpdir(), 'crm-f6-'));
process.env.BACKUP_DIR = join(root, 'pc');
process.env.BACKUP_COPY_DIR = join(root, 'hd');
process.env.BACKUP_CLOUD_DIR = join(root, 'drive');

let app: FastifyInstance;
let prisma: typeof import('../src/lib/db.js')['prisma'];
let env: typeof import('../src/env.js')['env'];
let verifyLatestBackup: typeof import('../src/lib/backup.js')['verifyLatestBackup'];
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
let ipSeq = 0;
let admin = '';
let fin = '';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';
const call = (cookie: string, method: Method, url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie, 'x-crm': '1' }, payload });

async function login(email: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.6.${++ipSeq}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  return `crm_sessao=${r.cookies.find((x) => x.name === 'crm_sessao')!.value}`;
}
async function user(key: string, role: 'ADMIN' | 'FINANCEIRO') {
  const { hashPassword } = await import('../src/lib/password.js');
  await prisma.user.create({ data: { name: `${key} F6 ${tag}`, email: `${key}-${tag}@fase6.local`, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  return login(`${key}-${tag}@fase6.local`);
}
const newCustomer = async (name: string, extra: object = {}) =>
  (await call(admin, 'POST', '/api/customers', { type: 'PF', name, phone: '98987654321', email: `${tag}@cliente.com`, city: 'São Luís', legalBasis: 'CONTRATO', marketingConsent: true, ...extra })).json();

beforeAll(async () => {
  ({ prisma } = await import('../src/lib/db.js'));
  ({ env } = await import('../src/env.js'));
  ({ verifyLatestBackup } = await import('../src/lib/backup.js'));
  const { buildApp } = await import('../src/app.js');
  app = await buildApp();
  admin = await user('adm', 'ADMIN');
  fin = await user('fin', 'FINANCEIRO');
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  rmSync(root, { recursive: true, force: true });
});

describe('backup', () => {
  it('fazer backup agora: testa o arquivo e copia para HD externo e Google Drive', async () => {
    const r = await call(admin, 'POST', '/api/system/backup');
    expect(r.statusCode).toBe(200);
    const run = r.json();
    expect(run).toMatchObject({ ok: true, manual: true, by: `adm F6 ${tag}`, copies: { pc: true, hd: true, nuvem: true }, error: null });
    expect(run.sizeBytes).toBeGreaterThan(1000);
    const file = (await prisma.backupRun.findUniqueOrThrow({ where: { id: run.id } })).file!;
    for (const dir of ['pc', 'hd', 'drive']) expect(existsSync(join(root, dir, file))).toBe(true);

    const s = (await call(admin, 'GET', '/api/system/backup')).json();
    expect(s.status).toBe('ok');
    expect(s.history[0].id).toBe(run.id);
    expect(s.configured).toEqual({ hd: true, nuvem: true });
    expect(s.disk.freeBytes).toBeGreaterThan(0);
    // Próximo automático: 22h em São Luís = 01h UTC.
    expect(new Date(s.nextAt).getUTCHours()).toBe(1);
    expect(new Date(s.nextAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('dois backups ao mesmo tempo: o segundo espera a vez', async () => {
    const [a, b] = await Promise.all([call(admin, 'POST', '/api/system/backup'), call(admin, 'POST', '/api/system/backup')]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect([a, b].find((x) => x.statusCode === 409)!.json().erro).toBe('Já tem um backup em andamento. Aguarde terminar.');
  });

  it('teste de restauração abre o backup num banco separado e confere o que voltou', async () => {
    const v = await verifyLatestBackup();
    expect(v.erro).toBeUndefined();
    expect(v.ok).toBe(true);
    expect(v.counts.clientes).toBeGreaterThan(0);
    expect(v.counts.auditoria).toBeGreaterThan(0);
    const s = (await call(admin, 'GET', '/api/system/backup')).json();
    expect(s.verify).toMatchObject({ ok: true, file: v.file });
  });

  it('falha aparece na tela com motivo claro e o histórico registra', async () => {
    const old = env.PG_BIN;
    env.PG_BIN = join(root, 'nao-existe');
    try {
      const r = await call(admin, 'POST', '/api/system/backup');
      expect(r.statusCode).toBe(500);
      expect(r.json().erro).toMatch(/Não encontrei o PostgreSQL/);
      const s = (await call(admin, 'GET', '/api/system/backup')).json();
      expect(s.status).toBe('falhou');
      expect(s.last).toMatchObject({ ok: false, manual: true });
      expect(s.lastOk.ok).toBe(true);
    } finally { env.PG_BIN = old; }
    expect((await call(admin, 'POST', '/api/system/backup')).statusCode).toBe(200);
  });

  it('um backup nunca escreve por cima de outro com o mesmo nome', async () => {
    const { stamp, runBackup } = await import('../src/lib/backup.js');
    const { writeFileSync, readFileSync } = await import('node:fs');
    // Ocupa os nomes dos próximos segundos com arquivos "antigos".
    const taken = Array.from({ length: 8 }, (_, i) => join(root, 'pc', `crm_${stamp(new Date(Date.now() + i * 1000))}_teste.cgbk`));
    for (const f of taken) writeFileSync(f, 'antigo');
    const r = await runBackup({ label: 'teste' });
    expect(r.file).toMatch(/_teste_2\.cgbk$/);
    for (const f of taken) expect(readFileSync(f, 'utf8')).toBe('antigo');
  });

  it('histórico de backup não pode ser alterado nem apagado', async () => {
    await expect(prisma.$executeRaw`UPDATE backup_runs SET ok = true WHERE ok = false`).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM backup_runs`).rejects.toThrow();
  });

  it('só o administrador faz backup e mexe na LGPD', async () => {
    expect((await call(fin, 'GET', '/api/system/backup')).statusCode).toBe(403);
    expect((await call(fin, 'POST', '/api/system/backup')).statusCode).toBe(403);
    expect((await call(fin, 'GET', '/api/lgpd/pedidos')).statusCode).toBe(403);
    expect((await call(fin, 'POST', '/api/lgpd/inativos/anonimizar', { ids: [] })).statusCode).toBe(403);
  });
});

describe('LGPD', () => {
  it('registrar pedido: confere os campos, usa o nome do cadastro e dá 15 dias', async () => {
    expect((await call(admin, 'POST', '/api/lgpd/pedidos', { canal: 'WHATSAPP', detalhes: 'quer ver os dados', titular: 'Fulano' })).json().erro).toMatch(/Escolha o que o cliente pediu/);
    expect((await call(admin, 'POST', '/api/lgpd/pedidos', { tipo: 'ACESSO', canal: 'WHATSAPP', detalhes: 'quer ver' })).json().erro).toBe('Escolha o cliente ou escreva o nome de quem pediu.');
    const c = await newCustomer(`Titular F6 ${tag}`);
    const r = await call(admin, 'POST', '/api/lgpd/pedidos', { tipo: 'ACESSO', canal: 'BALCAO', customerId: c.id, titular: 'nome qualquer', detalhes: 'Quer saber quais dados temos.' });
    expect(r.statusCode).toBe(200);
    const p = r.json();
    expect(p.titular).toBe(`Titular F6 ${tag}`);
    expect(p.protocolo).toMatch(/^LGPD-\d{4}-\d{4,}$/);
    expect(Math.round((new Date(p.prazo).getTime() - new Date(p.abertoEm).getTime()) / 86400000)).toBe(15);
    const resumo = (await call(admin, 'GET', '/api/lgpd/resumo')).json();
    expect(resumo.abertos).toBeGreaterThanOrEqual(1);
  });

  it('pedido de exclusão: anonimiza e apaga o nome antigo de toda a auditoria', async () => {
    const nome = `Maria Exclusão ${tag}`;
    const c = await newCustomer(nome);
    const p = await prisma.product.create({ data: { name: `Produto F6 ${tag}`, category: 'Teste', priceCents: 1000 } });
    await call(admin, 'POST', '/api/orders', { customerId: c.id, items: [{ productId: p.id, quantity: 1 }] });
    const ed = await call(admin, 'PUT', `/api/customers/${c.id}`, { type: 'PF', name: `${nome} Silva`, legalBasis: 'CONTRATO', marketingConsent: true });
    expect(ed.statusCode).toBe(200);
    const before = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM audit_log WHERE (coalesce(before::text,'') || coalesce(after::text,'')) LIKE ${'%' + nome + '%'}`;
    expect(Number(before[0]!.n)).toBeGreaterThanOrEqual(2);

    const req = (await call(admin, 'POST', '/api/lgpd/pedidos', { tipo: 'EXCLUSAO', canal: 'WHATSAPP', customerId: c.id, detalhes: 'Pediu para apagar o cadastro.' })).json();
    expect((await call(admin, 'POST', `/api/lgpd/pedidos/${req.id}/concluir`, { resposta: 'ok', anonimizar: true })).json().erro).toMatch(/mínimo 10 letras/);
    const done = await call(admin, 'POST', `/api/lgpd/pedidos/${req.id}/concluir`, { resposta: 'Cadastro anonimizado, cliente avisado.', anonimizar: true });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ status: 'CONCLUIDO', anonimizado: true, titular: `Cliente anonimizado ${c.id.slice(0, 8)}` });

    const after = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM audit_log WHERE (coalesce(before::text,'') || coalesce(after::text,'')) LIKE ${'%' + nome + '%'}`;
    expect(Number(after[0]!.n)).toBe(0);
    expect(await prisma.lgpdRequest.count({ where: { titular: { contains: nome } } })).toBe(0);
    const cust = await prisma.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(cust).toMatchObject({ email: null, city: null, phoneLast4: null, marketingConsent: false });
    expect(cust.anonymizedAt).not.toBeNull();
    // O pedido continua (exigência fiscal).
    expect(await prisma.order.count({ where: { customerId: c.id } })).toBe(1);
    expect((await call(admin, 'POST', `/api/lgpd/pedidos/${req.id}/concluir`, { resposta: 'De novo, duas vezes.' })).statusCode).toBe(409);
  });

  it('parar de receber ofertas: o consentimento sai na hora ao concluir', async () => {
    const c = await newCustomer(`Ofertas F6 ${tag}`);
    const req = (await call(admin, 'POST', '/api/lgpd/pedidos', { tipo: 'REVOGAR_CONSENTIMENTO', canal: 'WHATSAPP', customerId: c.id, detalhes: 'Não quer mais promoções.' })).json();
    await call(admin, 'POST', `/api/lgpd/pedidos/${req.id}/concluir`, { resposta: 'Retirado do cadastro, avisado.' });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: c.id } })).marketingConsent).toBe(false);
  });

  it('clientes parados há mais de 5 anos: só quem não fez pedido recente é anonimizado', async () => {
    const seis = new Date(Date.now() - 6 * 365 * 86400000);
    const parado = await prisma.customer.create({ data: { type: 'PF', name: `Parado F6 ${tag}`, createdAt: seis } });
    const voltou = await prisma.customer.create({ data: { type: 'PF', name: `Voltou F6 ${tag}`, createdAt: seis } });
    await prisma.order.create({ data: { customerId: voltou.id, totalCents: 1000, subtotalCents: 1000 } });
    const list = (await call(admin, 'GET', '/api/lgpd/inativos')).json() as { id: string }[];
    expect(list.map((x) => x.id)).toContain(parado.id);
    expect(list.map((x) => x.id)).not.toContain(voltou.id);
    const r = (await call(admin, 'POST', '/api/lgpd/inativos/anonimizar', { ids: [parado.id, voltou.id] })).json();
    expect(r).toEqual({ anonimizados: 1, ignorados: 1 });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: parado.id } })).anonymizedAt).not.toBeNull();
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: voltou.id } })).anonymizedAt).toBeNull();
    expect((await call(admin, 'POST', '/api/lgpd/inativos/anonimizar', { ids: [] })).json().erro).toMatch(/pelo menos um cliente/);
  });

  it('responsável pelos dados: salva e confere', async () => {
    expect((await call(admin, 'PUT', '/api/lgpd/encarregado', { nome: '', contato: 'x' })).statusCode).toBe(400);
    const r = await call(admin, 'PUT', '/api/lgpd/encarregado', { nome: 'Edvan', contato: 'privacidade@clubgraf.com.br' });
    expect(r.statusCode).toBe(200);
    expect((await call(admin, 'GET', '/api/lgpd/encarregado')).json()).toEqual({ nome: 'Edvan', contato: 'privacidade@clubgraf.com.br' });
  });

  it('a auditoria só pode perder dados pessoais pela função própria, e nunca ser alterada de outro jeito', async () => {
    await expect(prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('crm.lgpd_redacao', 'on', true)`;
      await tx.$executeRaw`UPDATE audit_log SET action = 'x' WHERE id = (SELECT max(id) FROM audit_log)`;
    })).rejects.toThrow();
    const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`SELECT lgpd_redigir_auditoria(${'00000000-0000-0000-0000-000000000000'}) AS n`;
    expect(n).toBe(0);
  });
});
