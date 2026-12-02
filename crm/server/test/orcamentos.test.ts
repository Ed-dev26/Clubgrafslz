/**
 * Gerador de orçamento no banco real: versões, PDF pelo navegador do PC, envio por WhatsApp/e-mail
 * pela caixa na nuvem (o código real do Worker, com R2 em memória), fila sem internet e "cliente abriu".
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { Transporter } from 'nodemailer';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { env } from '../src/env.js';
import { hashPassword } from '../src/lib/password.js';
import { setTransport } from '../src/lib/mailer.js';
import { processPurges, processQueue, syncOpened } from '../src/lib/outbox.js';
import { docs } from '../src/lib/docs.js';
import { startFakeCloud } from './helpers/nuvem.js';

type Who = 'at' | 'prod';
let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
let customerId = '';
let product = '';
const mails: { to: string; subject: string; attachments: { filename: string; content: Buffer }[]; text: string }[] = [];

const call = (who: Who, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@orc.local`;
  await prisma.user.create({ data: { name: `${who} Orc`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.10.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}
function cpf() {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const k of [10, 11]) { const s = d.reduce((t, v, i) => t + v * (k - i), 0); d.push(((s * 10) % 11) % 10); }
  return d.join('');
}
const CPF = cpf();
const settings = (extra: object = {}) => ({ validDays: 7, deadline: '2 a 5 dias úteis', condition: '50', method: 'PIX', shippingCents: 0, notes: ['Obs 1'], ...extra });
async function order(status: 'ORCAMENTO' | 'CANCELADO' = 'ORCAMENTO') {
  return (await prisma.order.create({ data: { customerId, status, subtotalCents: 30000, totalCents: 30000, items: { create: [{ productId: product, quantity: 3, unitPriceCents: 10000 }] } } })).id;
}

beforeAll(async () => {
  app = await buildApp();
  await login('at', 'ATENDIMENTO', 1);
  await login('prod', 'PRODUCAO', 2);
  product = (await prisma.product.create({ data: { name: `Lona Orc ${tag}`, category: 'Teste', unit: 'M²', description: 'Lona 440g com ilhós', priceCents: 10000, leadDays: 2 } })).id;
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Bruna Orc ${tag}`, document: CPF, phone: '98987776655', email: `bruna-${tag}@cliente.test`, city: 'São Luís', legalBasis: 'CONTRATO' });
  expect(c.statusCode).toBe(200);
  customerId = c.json().id;
  setTransport({ sendMail: async (m: (typeof mails)[number]) => { mails.push(m); return {}; } } as unknown as Transporter);
});
afterAll(async () => {
  Object.assign(env, { CLOUD_BOX_URL: '', CLOUD_BOX_KEY: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
  setTransport(null);
  await app.close();
  await prisma.$disconnect();
});

describe('tela do orçamento', () => {
  it('abre com as escolhas padrão, itens com unidade e descrição; produção não acessa', async () => {
    const id = await order();
    const r = await call('at', 'GET', `/api/orders/${id}/quote`);
    expect(r.statusCode).toBe(200);
    const q = r.json();
    expect(q.settings).toMatchObject({ validDays: 7, condition: '50', method: 'PIX', shippingCents: 0 });
    expect(q.order.items[0].product).toEqual({ name: `Lona Orc ${tag}`, unit: 'M²', description: 'Lona 440g com ilhós' });
    expect(q.customer).toMatchObject({ document: CPF, phone: '(98) 9 ••••-6655', hasPhone: true });
    expect(q.versions).toEqual([]);
    expect((await call('prod', 'GET', `/api/orders/${id}/quote`)).statusCode).toBe(403);
  });

  it('valida as escolhas em português; pedido cancelado não gera orçamento', async () => {
    const id = await order();
    const bad: [object, string][] = [
      [{ validDays: 10 }, 'Validade inválida'], [{ method: 'Cheque' }, 'Forma de pagamento inválida'],
      [{ shippingCents: -1 }, 'entrega inválido'], [{ notes: Array(13).fill('x') }, 'no máximo 12'], [{ deadline: 'x'.repeat(61) }, 'até 60 letras'],
    ];
    for (const [extra, msg] of bad) {
      const r = await call('at', 'PUT', `/api/orders/${id}/quote`, settings(extra));
      expect(r.statusCode, msg).toBe(400);
      expect(r.json().erro).toContain(msg);
    }
    expect((await call('at', 'GET', `/api/orders/${await order('CANCELADO')}/quote`)).statusCode).toBe(409);
  });

  it('PDF no modelo da ClubGraf, gerado pelo navegador do PC', async () => {
    const id = await order();
    const r = await call('at', 'POST', `/api/orders/${id}/quote/pdf`, { settings: settings() });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(r.headers['content-disposition']).toContain('Orcamento-ClubGraf-');
  }, 60_000);
});

describe('envio sem internet (caixa e Gmail não configurados)', () => {
  let id = '';
  it('fica na fila, mas a versão e as escolhas ficam salvas', async () => {
    id = await order();
    const r = await call('at', 'POST', `/api/orders/${id}/quote/send`, { channel: 'whatsapp', settings: settings({ shippingCents: 1500 }) });
    expect(r.statusCode).toBe(200);
    const x = r.json();
    expect(x).toMatchObject({ status: 'NA_FILA', version: 1, waUrl: null, internet: false, to: '(98) 9 ••••-6655' });
    expect(x.settings.shippingCents).toBe(1500);
    expect(x.versions[0].totalCents).toBe(31500);
    expect(await prisma.auditLog.findFirst({ where: { entityId: id, action: 'orcamento_enviado' } })).not.toBeNull();
  });

  it('mesmo orçamento = mesma versão; mudou algo = versão nova', async () => {
    const same = (await call('at', 'POST', `/api/orders/${id}/quote/send`, { channel: 'email', settings: settings({ shippingCents: 1500 }) })).json();
    expect(same.version).toBe(1);
    const changed = (await call('at', 'POST', `/api/orders/${id}/quote/send`, { channel: 'whatsapp', settings: settings({ shippingCents: 2000 }) })).json();
    expect(changed.version).toBe(2);
    expect(changed.message).toContain('(versão 2)');
    // A tela calcula a mesma "chave" que o servidor: sabe se a prévia já foi enviada.
    const v = changed.versions.at(-1);
    const draft = docs.buildQuote(changed.order, changed.customer, changed.settings, 3, new Date().toISOString());
    expect(docs.quoteKey(draft, 7)).toBe(v.key);
  });

  it('versão enviada não pode ser alterada no banco e não guarda nome nem CPF do cliente', async () => {
    const rows = await prisma.$queryRawUnsafe<{ ok: boolean }[]>("SELECT has_table_privilege('clubgraf_app', 'quote_versions', 'UPDATE') AS ok");
    expect(rows[0]!.ok).toBe(false);
    const v = await prisma.quoteVersion.findFirstOrThrow({ where: { orderId: id } });
    expect(JSON.stringify(v.data)).not.toContain('Bruna');
    expect(JSON.stringify(v.data)).not.toContain(CPF.slice(3, 9));
  });

  describe('quando a internet volta', () => {
    let cloud: Awaited<ReturnType<typeof startFakeCloud>>;
    beforeAll(async () => {
      cloud = await startFakeCloud('chave-orcamento-teste-123');
      Object.assign(env, { CLOUD_BOX_URL: cloud.url, CLOUD_BOX_KEY: 'chave-orcamento-teste-123', GMAIL_USER: 'clubgrafslz@gmail.com', GMAIL_APP_PASSWORD: 'senha-de-app' });
    });
    afterAll(async () => {
      Object.assign(env, { CLOUD_BOX_URL: '', CLOUD_BOX_KEY: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
      await cloud.close();
    });

    it('a fila sai sozinha: página e PDF na caixa, e-mail com o PDF anexado', async () => {
      const r = await processQueue();
      expect(r.sent).toBeGreaterThanOrEqual(3);
      const sends = await prisma.quoteSend.findMany({ where: { version: { orderId: id } } });
      expect(sends.every((s) => s.status === 'ENVIADO')).toBe(true);
      const keys = [...cloud.store.keys()].filter((k) => k.startsWith('o/'));
      expect(keys.filter((k) => k.endsWith('page.html'))).toHaveLength(2);
      const mail = mails.find((m) => m.to === `bruna-${tag}@cliente.test`)!;
      expect(mail.subject).toContain('Orçamento nº');
      expect(mail.attachments[0]!.content.subarray(0, 5).toString()).toBe('%PDF-');
      expect(mail.text).toContain(cloud.url + '/o/');
    }, 120_000);

    it('cliente abre o link: página dele, CPF mascarado; o CRM marca "abriu"', async () => {
      const q = (await call('at', 'GET', `/api/orders/${id}/quote`)).json();
      const link = q.sends[0].link as string;
      const page = await fetch(link);
      const html = await page.text();
      expect(html).toContain('Olá, Bruna!');
      expect(html).toContain('Aprovar pelo WhatsApp');
      expect(html).not.toContain(CPF);
      expect((await fetch(`${link}/pdf`)).headers.get('content-type')).toBe('application/pdf');
      expect(await syncOpened()).toBeGreaterThan(0);
      const after = (await call('at', 'GET', `/api/orders/${id}/quote`)).json();
      expect(after.sends.find((s: { link: string }) => s.link === link).openedAt).not.toBeNull();
    });

    it('LGPD: cliente anonimizado tem os links apagados da nuvem', async () => {
      const keys = [...cloud.store.keys()].filter((k) => k.startsWith('o/') && k.endsWith('page.html'));
      expect(keys.length).toBeGreaterThan(0);
      const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Some Orc ${tag}`, phone: '98987770000', legalBasis: 'CONTRATO' });
      const oid = (await prisma.order.create({ data: { customerId: c.json().id, totalCents: 1000, subtotalCents: 1000, items: { create: [{ productId: product, quantity: 1, unitPriceCents: 1000 }] } } })).id;
      const sent = (await call('at', 'POST', `/api/orders/${oid}/quote/send`, { channel: 'whatsapp', settings: settings() })).json();
      expect(sent.status).toBe('ENVIADO');
      expect((await fetch(sent.link)).status).toBe(200);
      const adm = await prisma.user.create({ data: { name: 'adm Orc', email: `adm-${tag}@orc.local`, role: 'ADMIN', passwordHash: await hashPassword(PASS), mustChangePassword: false } });
      const lr = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.10.3.${n}`, headers: { 'x-crm': '1' }, payload: { email: adm.email, password: PASS } });
      const cookie = `crm_sessao=${lr.cookies.find((x) => x.name === 'crm_sessao')!.value}`;
      expect((await app.inject({ method: 'POST', url: `/api/customers/${c.json().id}/anonymize`, headers: { cookie, 'x-crm': '1' } })).statusCode).toBe(200);
      await processPurges();
      expect((await fetch(sent.link)).status).toBe(404);
      expect(await prisma.cloudPurge.count({ where: { done: null, key: { endsWith: sent.link.split('/').pop() } } })).toBe(0);
    }, 60_000);

    it('envio na hora: WhatsApp com mensagem pronta e link', async () => {
      const x = (await call('at', 'POST', `/api/orders/${id}/quote/send`, { channel: 'whatsapp', settings: settings({ shippingCents: 2000 }) })).json();
      expect(x.status).toBe('ENVIADO');
      expect(x.waUrl).toMatch(/^https:\/\/wa\.me\/5598987776655\?text=/);
      expect(x.message).toContain(x.link);
    }, 60_000);
  });
});
