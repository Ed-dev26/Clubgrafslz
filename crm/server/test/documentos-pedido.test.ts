/**
 * Leva 1 dos relatórios no banco real: ordem de serviço (ficha sem valores), pedido confirmado (fila, caixa
 * na nuvem, e-mail com PDF, "abriu"), comprovante de entrega (CPF mascarado, pedido vai para Entregue),
 * resposta LGPD (tudo do cliente, só PDF) e LGPD apagando da nuvem e de quem retirou.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Transporter } from 'nodemailer';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { env } from '../src/env.js';
import { hashPassword } from '../src/lib/password.js';
import { setTransport } from '../src/lib/mailer.js';
import { processPurges, processQueue, syncOpened } from '../src/lib/outbox.js';
import { startFakeCloud } from './helpers/nuvem.js';

type Who = 'adm' | 'at' | 'prod';
let app: FastifyInstance;
const tag = randomBytes(4).toString('hex');
const n = parseInt(tag.slice(0, 6), 16) % 200;
const PASS = 'Teste-Seguro-2026';
const cookies: Record<string, string> = {};
let customerId = '';
let product = '';
const mails: { to: string; subject: string; text: string; attachments: { content: Buffer }[] }[] = [];

const call = (who: Who, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: cookies[who]!, 'x-crm': '1' }, payload });

async function login(who: Who, role: 'ADMIN' | 'ATENDIMENTO' | 'PRODUCAO', ip: number) {
  const email = `${who}-${tag}@docs.local`;
  await prisma.user.create({ data: { name: `${who} Docs`, email, role, passwordHash: await hashPassword(PASS), mustChangePassword: false } });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: `10.11.${ip}.${n}`, headers: { 'x-crm': '1' }, payload: { email, password: PASS } });
  cookies[who] = `crm_sessao=${r.cookies.find((c) => c.name === 'crm_sessao')!.value}`;
}
function cpf() {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const k of [10, 11]) { const s = d.reduce((t, v, i) => t + v * (k - i), 0); d.push(((s * 10) % 11) % 10); }
  return d.join('');
}
const CPF = cpf();

/** Pedido com histórico até a etapa pedida (Aprovação -> Produção marca a arte aprovada). */
async function order(status: 'ARTE' | 'APROVACAO' | 'PRODUCAO' | 'PRONTO' | 'ENTREGUE', cust = customerId) {
  const flow = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'] as const;
  const upto = flow.indexOf(status);
  const t0 = Date.now() - 10 * 3600000;
  return (await prisma.order.create({
    data: {
      customerId: cust, status, subtotalCents: 20000, discountCents: 0, totalCents: 20000, notes: 'Cor azul royal',
      dueDate: new Date(Date.now() + 3 * 86400000),
      items: { create: [{ productId: product, quantity: 2, unitPriceCents: 10000 }] },
      events: { create: flow.slice(0, upto + 1).map((to, i) => ({ at: new Date(t0 + i * 3600000), userName: 'Teste', fromStatus: i ? flow[i - 1] : null, toStatus: to })) },
    },
  })).id;
}
const docsOf = (who: Who, id: string) => call(who, 'GET', `/api/orders/${id}/docs`);

beforeAll(async () => {
  app = await buildApp();
  await login('adm', 'ADMIN', 1);
  await login('at', 'ATENDIMENTO', 2);
  await login('prod', 'PRODUCAO', 3);
  setTransport({ sendMail: async (m: (typeof mails)[number]) => { mails.push(m); return {}; } } as unknown as Transporter);
  product = (await prisma.product.create({ data: { name: `Banner Docs ${tag}`, category: 'Teste', unit: 'M²', priceCents: 10000, leadDays: 2, description: 'Lona fosca 440g com ilhós' } })).id;
  const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Carla Docs ${tag}`, document: CPF, phone: '98981115566', email: `carla-${tag}@cliente.test`, legalBasis: 'CONTRATO' });
  expect(c.statusCode).toBe(200);
  customerId = c.json().id;
});
afterAll(async () => {
  Object.assign(env, { CLOUD_BOX_URL: '', CLOUD_BOX_KEY: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
  setTransport(null);
  await app.close();
  await prisma.$disconnect();
});

describe('ordem de serviço', () => {
  it('ficha vem da descrição do produto; Atendimento salva; Produção só lê e não vê valores', async () => {
    const id = await order('PRODUCAO');
    const d = (await docsOf('prod', id)).json();
    expect(d.sheet.fromProduct).toBe(true);
    expect(d.sheet.specs).toEqual(['Lona fosca 440g com ilhós']);
    expect(d.canEdit).toBe(false);
    expect(d.confirmation).toBeNull();
    expect(JSON.stringify(d.workOrder)).not.toContain('Cents');
    expect((await call('prod', 'PUT', `/api/orders/${id}/docs/sheet`, { specs: ['x'], notes: '' })).statusCode).toBe(403);
    expect((await call('at', 'PUT', `/api/orders/${id}/docs/sheet`, { specs: ['a', 'b'], notes: '' })).json().erro).toContain('não bate');
    const s = await call('at', 'PUT', `/api/orders/${id}/docs/sheet`, { specs: ['1,00 × 0,80 m, ilhós nos 4 cantos'], notes: 'Conferir telefone' });
    expect(s.statusCode).toBe(200);
    expect(s.json().sheet).toMatchObject({ fromProduct: false, specs: ['1,00 × 0,80 m, ilhós nos 4 cantos'], notes: 'Conferir telefone', savedBy: 'at Docs' });
    expect(s.json().workOrder.artApprovedAt).not.toBeNull();
    const a = await prisma.auditLog.findFirst({ where: { action: 'ficha_producao_salva', entityId: id } });
    expect(a).not.toBeNull();
  });

  it('PDF da ordem de serviço sai do Edge/Chromium, sem valores', async () => {
    const id = await order('PRODUCAO');
    const r = await call('prod', 'GET', `/api/orders/${id}/docs/os/pdf`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(r.headers['content-disposition']).toContain('OS-ClubGraf-');
    expect((await call('prod', 'GET', `/api/orders/${id}/docs/confirmacao/pdf`)).statusCode).toBe(403);
  }, 120_000);

  it('pedido cancelado não tem documentos', async () => {
    const id = await order('ARTE');
    await prisma.order.update({ where: { id }, data: { status: 'CANCELADO' } });
    expect((await docsOf('at', id)).statusCode).toBe(409);
  });
});

describe('comprovante de entrega', () => {
  it('antes de Pronto não sai', async () => {
    const id = await order('PRODUCAO');
    const d = (await docsOf('at', id)).json();
    expect(d.canDeliver).toBe(false);
    expect(d.deliveryWhy).toContain('Pronto');
    expect((await call('at', 'POST', `/api/orders/${id}/docs/delivery`, {})).statusCode).toBe(409);
  });

  it('outra pessoa retira: CPF mascarado, pedido vai para Entregue, histórico e auditoria sem o nome', async () => {
    const id = await order('PRONTO');
    expect((await call('prod', 'POST', `/api/orders/${id}/docs/delivery`, {})).statusCode).toBe(403);
    expect((await call('at', 'POST', `/api/orders/${id}/docs/delivery`, { isCustomer: false, receiverName: 'Ma' })).json().erro).toContain('nome');
    expect((await call('at', 'POST', `/api/orders/${id}/docs/delivery`, { isCustomer: false, receiverName: 'Maria Souza', receiverDoc: '1234' })).json().erro).toContain('incompleto');
    const r = await call('at', 'POST', `/api/orders/${id}/docs/delivery`, { isCustomer: false, receiverName: 'Maria Souza', receiverDoc: '529.982.247-25' });
    expect(r.statusCode).toBe(200);
    expect(r.json().order.status).toBe('ENTREGUE');
    expect(r.json().delivery.receiver).toEqual({ name: 'Maria Souza', doc: '***.982.247-**', isCustomer: false });
    expect(r.json().delivery).toMatchObject({ totalCents: 20000, paidCents: 0 });
    const row = await prisma.orderDelivery.findUniqueOrThrow({ where: { orderId: id } });
    expect(row.receiverDoc).toBe('***.982.247-**');
    expect(await prisma.orderEvent.count({ where: { orderId: id, toStatus: 'ENTREGUE' } })).toBe(1);
    const a = await prisma.auditLog.findFirstOrThrow({ where: { action: 'entrega_registrada', entityId: id } });
    expect(JSON.stringify({ ...a, id: String(a.id) })).not.toContain('Maria');
    // Não registra duas vezes.
    expect((await call('at', 'POST', `/api/orders/${id}/docs/delivery`, {})).statusCode).toBe(409);
    const pdf = await call('at', 'GET', `/api/orders/${id}/docs/entrega/pdf`);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  }, 60_000);

  it('pedido já entregue (antigo): registra com a data em que foi entregue; Produção vê sem valores', async () => {
    const id = await order('ENTREGUE');
    const ev = await prisma.orderEvent.findFirstOrThrow({ where: { orderId: id, toStatus: 'ENTREGUE' } });
    const r = (await call('at', 'POST', `/api/orders/${id}/docs/delivery`, { isCustomer: true })).json();
    expect(new Date(r.delivery.deliveredAt).getTime()).toBe(ev.at.getTime());
    expect(r.delivery.receiver.name).toBe(`Carla Docs ${tag}`);
    const p = (await docsOf('prod', id)).json();
    expect(p.delivery.totalCents).toBeNull();
  });
});

describe('pedido confirmado', () => {
  let id = '';
  it('antes de Aprovação não sai; sem a caixa na nuvem o envio fica na fila', async () => {
    const early = await order('ARTE');
    expect((await docsOf('at', early)).json().confirmation).toBeNull();
    expect((await call('at', 'POST', `/api/orders/${early}/docs/confirmation/send`, { channel: 'whatsapp' })).statusCode).toBe(409);
    id = await order('APROVACAO');
    const d = (await docsOf('at', id)).json();
    expect(d.confirmation.customer.doc).toBe(`***.${CPF.slice(3, 6)}.${CPF.slice(6, 9)}-**`);
    expect(d.confirmation.items[0].spec).toBe('Lona fosca 440g com ilhós');
    const x = (await call('at', 'POST', `/api/orders/${id}/docs/confirmation/send`, { channel: 'whatsapp' })).json();
    expect(x.status).toBe('NA_FILA');
    // A tela explica o motivo certo da fila: caixa na nuvem e Gmail ainda não configurados.
    expect(x.setup).toEqual({ link: false, email: false });
    expect(x.sends[0]).toMatchObject({ channel: 'whatsapp', status: 'NA_FILA', to: '(98) 9 ••••-5566' });
    expect((await call('at', 'POST', `/api/orders/${id}/docs/confirmation/send`, { channel: 'email' })).json().status).toBe('NA_FILA');
    // O que fica guardado não tem nome nem documento do cliente.
    const k = await prisma.orderConfirmation.findFirstOrThrow({ where: { orderId: id } });
    expect(JSON.stringify(k.data)).not.toContain('Carla');
    expect(JSON.stringify(k.data)).not.toContain(CPF.slice(3, 9));
  });

  describe('com a caixa na nuvem e o Gmail', () => {
    let cloud: Awaited<ReturnType<typeof startFakeCloud>>;
    beforeAll(async () => {
      cloud = await startFakeCloud('chave-docs-pedido-teste-12');
      Object.assign(env, { CLOUD_BOX_URL: cloud.url, CLOUD_BOX_KEY: 'chave-docs-pedido-teste-12', GMAIL_USER: 'clubgrafslz@gmail.com', GMAIL_APP_PASSWORD: 'senha-de-app' });
    });
    afterAll(async () => {
      Object.assign(env, { CLOUD_BOX_URL: '', CLOUD_BOX_KEY: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
      await cloud.close();
    });

    it('a fila sai sozinha: página e PDF na caixa (link c/), e-mail com PDF', async () => {
      await processQueue();
      const rows = await prisma.orderConfirmation.findMany({ where: { orderId: id } });
      expect(rows.every((r) => r.status === 'ENVIADO')).toBe(true);
      expect([...cloud.store.keys()].some((k) => k.startsWith('c/') && k.endsWith('page.html'))).toBe(true);
      const mail = mails.find((m) => m.to === `carla-${tag}@cliente.test` && m.subject.includes('confirmado'))!;
      expect(mail.attachments[0]!.content.subarray(0, 5).toString()).toBe('%PDF-');
      expect(mail.text).toContain(cloud.url + '/c/');
    }, 120_000);

    it('cliente abre: página dele com "Está tudo certo", PDF e o CRM marca "abriu"', async () => {
      const d = (await docsOf('at', id)).json();
      const link = d.sends.find((s: { channel: string }) => s.channel === 'whatsapp').link as string;
      const html = await (await fetch(link)).text();
      expect(html).toContain('Olá, Carla!');
      expect(html).toContain('Está tudo certo');
      expect(html).not.toContain(CPF);
      expect((await fetch(`${link}/pdf`)).headers.get('content-type')).toBe('application/pdf');
      expect(await syncOpened()).toBeGreaterThan(0);
      const after = (await docsOf('at', id)).json();
      expect(after.sends.find((s: { link: string }) => s.link === link).openedAt).not.toBeNull();
    }, 60_000);

    it('envio na hora pelo WhatsApp: mensagem pronta com o link', async () => {
      const x = (await call('at', 'POST', `/api/orders/${id}/docs/confirmation/send`, { channel: 'whatsapp' })).json();
      expect(x.status).toBe('ENVIADO');
      expect(x.waUrl).toMatch(/^https:\/\/wa\.me\/5598981115566\?text=/);
      expect(x.message).toContain(x.link);
      expect(x.link).toContain('/c/');
    }, 60_000);

    it('LGPD: anonimizar apaga o link da nuvem e o nome de quem retirou', async () => {
      const c = await call('at', 'POST', '/api/customers', { type: 'PF', name: `Some Docs ${tag}`, phone: '98987771111', legalBasis: 'CONTRATO' });
      const cid = c.json().id;
      const o1 = await order('APROVACAO', cid);
      const sent = (await call('at', 'POST', `/api/orders/${o1}/docs/confirmation/send`, { channel: 'whatsapp' })).json();
      expect((await fetch(sent.link)).status).toBe(200);
      const o2 = await order('PRONTO', cid);
      await call('at', 'POST', `/api/orders/${o2}/docs/delivery`, { isCustomer: false, receiverName: 'João Vizinho', receiverDoc: '52998224725' });
      expect((await call('adm', 'POST', `/api/customers/${cid}/anonymize`)).statusCode).toBe(200);
      await processPurges();
      expect((await fetch(sent.link)).status).toBe(404);
      const del = await prisma.orderDelivery.findUniqueOrThrow({ where: { orderId: o2 } });
      expect(del).toMatchObject({ receiverName: null, receiverDoc: null });
      const d = (await docsOf('at', o2)).json();
      expect(d.delivery.receiver.name).toContain('Cliente anonimizado');
      expect(d.confirmation).toBeNull();
    }, 60_000);
  });
});

describe('resposta LGPD', () => {
  it('só o Administrador; junta cadastro completo, pedidos, links e responsável', async () => {
    expect((await call('at', 'POST', `/api/customers/${customerId}/lgpd-report`, {})).statusCode).toBe(403);
    const r = await call('adm', 'POST', `/api/customers/${customerId}/lgpd-report`, { channel: 'WHATSAPP' });
    expect(r.statusCode).toBe(200);
    const d = r.json().data;
    expect(d.customer.document).toBe(CPF.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'));
    expect(d.customer.phone).toBe('(98) 98111-5566');
    expect(d.channel).toBe('WhatsApp');
    expect(d.orders.length).toBeGreaterThan(3);
    expect(d.links.some((l: { what: string }) => l.what.startsWith('Pedido confirmado'))).toBe(true);
    expect(d.encarregado.nome).toBeTruthy();
    const fut = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    expect((await call('adm', 'POST', `/api/customers/${customerId}/lgpd-report`, { requestedAt: fut })).json().erro).toContain('futuro');
  });

  it('PDF com protocolo na auditoria (sem nome)', async () => {
    const pdf = await call('adm', 'POST', `/api/customers/${customerId}/lgpd-report/pdf`, { requestedAt: null, channel: null });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    const a = await prisma.auditLog.findFirstOrThrow({ where: { action: 'lgpd_exportacao', entityId: customerId }, orderBy: { at: 'desc' } });
    expect(JSON.stringify({ ...a, id: String(a.id) })).not.toContain('Carla');
  }, 60_000);
});
