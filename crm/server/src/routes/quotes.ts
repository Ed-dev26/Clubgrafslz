/**
 * Gerador de orçamento (aprovado no protótipo), no modelo aprovado da ClubGraf.
 * - A tela monta a prévia com o mesmo código do PDF e do link (pacote de documentos).
 * - Cada envio guarda a versão como foi enviada; se o orçamento mudar, o próximo envio vira versão nova.
 * - Link do cliente vence em 30 dias; PDF pelo Edge do PC servidor; e-mail pelo Gmail; sem internet, fila.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { can } from '../lib/permissions.js';
import { decrypt } from '../lib/crypto.js';
import { docs, type QuoteSettings } from '../lib/docs.js';
import { cloudReady, linkFor } from '../lib/cloudbox.js';
import { mailReady } from '../lib/mailer.js';
import { buildQuoteDoc, deliver, docCustomer } from '../lib/outbox.js';
import { htmlToPdf } from '../lib/pdf.js';
import { requirePermission } from '../auth.js';

type Tx = Prisma.TransactionClient;
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;

const settingsSchema = z.object({
  validDays: z.number().refine((v) => [7, 15, 30].includes(v), { message: 'Validade inválida.' }),
  deadline: z.string().trim().max(60, { message: 'Prazo de entrega muito longo (até 60 letras).' }),
  condition: z.enum(['50', '100'], { message: 'Condição de pagamento inválida.' }),
  method: z.string().refine((m) => docs.METHODS.includes(m), { message: 'Forma de pagamento inválida.' }),
  shippingCents: z.number().int({ message: 'Valor da entrega inválido.' }).min(0, { message: 'Valor da entrega inválido.' }).max(10_000_00, { message: 'Valor da entrega inválido.' }),
  notes: z.array(z.string().max(240, { message: 'Cada observação pode ter até 240 letras.' })).max(12, { message: 'Use no máximo 12 observações.' })
    .transform((n) => n.map((x) => x.trim()).filter(Boolean)),
});

async function loadOrder(tx: Tx, id: string) {
  // Trava o pedido: dois envios ao mesmo tempo não criam duas versões iguais.
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
  const o = await tx.order.findUnique({ where: { id }, include: { customer: true, quoteSettings: true, items: { include: { product: { select: { name: true, unit: true, description: true } } } } } });
  if (!o) throw notFound('Pedido');
  if (o.customer.anonymizedAt) throw new AppError(409, 'Este cliente foi anonimizado (LGPD). Não dá para gerar orçamento.');
  if (o.status === 'CANCELADO') throw new AppError(409, 'Pedido cancelado não gera orçamento.');
  return o;
}
type FullOrder = Awaited<ReturnType<typeof loadOrder>>;

const ymdOrNull = (d: Date | null) => (d ? d.toISOString() : null);
const quoteOrder = (o: FullOrder) => ({
  number: o.number, dueDate: ymdOrNull(o.dueDate), discountCents: o.discountCents,
  items: o.items.map((i) => ({ quantity: i.quantity, unitPriceCents: i.unitPriceCents, product: { name: i.product.name, unit: i.product.unit, description: i.product.description } })),
});
const settingsOf = (o: FullOrder): QuoteSettings => (o.quoteSettings?.data as unknown as QuoteSettings | undefined) ?? docs.defaultSettings({ dueDate: ymdOrNull(o.dueDate), items: o.items, discountCents: o.discountCents });
/** Regra da gráfica: abaixo de R$ 150 (com a entrega) é tudo adiantado. O servidor corrige mesmo se a tela mandar 50%. */
const applyRule = (s: QuoteSettings, o: FullOrder): QuoteSettings => {
  const t = o.items.reduce((a, i) => a + i.quantity * i.unitPriceCents, 0) - o.discountCents + s.shippingCents;
  return docs.paymentRule(t).condition === '100' ? { ...s, condition: '100' } : s;
};

async function view(tx: Tx, req: FastifyRequest, o: FullOrder) {
  const c = o.customer;
  const phone = c.phoneEnc ? decrypt(c.phoneEnc) : null;
  const versions = await tx.quoteVersion.findMany({ where: { orderId: o.id }, orderBy: { version: 'asc' }, include: { sends: { orderBy: { at: 'desc' } } } });
  const sends = versions.flatMap((v) => v.sends.map((s) => ({ s, v }))).sort((a, b) => b.s.at.getTime() - a.s.at.getTime());
  return {
    order: { id: o.id, ...quoteOrder(o), status: o.status },
    // A tela mascara o CPF igual ao documento; o número inteiro só vai para quem pode ver dados completos.
    customer: {
      name: c.name, type: c.type, city: c.city, email: c.email,
      document: c.documentEnc && can(req.user!.role, 'clientes:dados_completos') ? decrypt(c.documentEnc) : null,
      phone: phone ? maskPhone(phone) : null, hasPhone: !!phone,
    },
    settings: settingsOf(o),
    versions: versions.map((v) => ({ version: v.version, at: v.at, by: v.byName, totalCents: v.totalCents, key: v.contentKey, expiresAt: v.expiresAt })),
    sends: sends.map(({ s, v }) => ({ at: s.at, by: s.userName, channel: s.channel, to: s.to, version: v.version, status: s.status, link: cloudReady() ? linkFor('o', v.token) : '', openedAt: s.openedAt, expiresAt: v.expiresAt })),
    internet: cloudReady(),
    // O que já foi configurado (caixa na nuvem e Gmail): a tela explica o motivo certo de um envio ficar na fila.
    setup: { link: cloudReady(), email: mailReady() },
  };
}

async function saveSettings(tx: Tx, req: FastifyRequest, o: FullOrder, s: QuoteSettings) {
  await tx.quoteSetting.upsert({ where: { orderId: o.id }, create: { orderId: o.id, data: s as unknown as Prisma.InputJsonValue, updatedBy: req.user!.name }, update: { data: s as unknown as Prisma.InputJsonValue, updatedBy: req.user!.name } });
  o.quoteSettings = { orderId: o.id, data: s as unknown as Prisma.JsonValue, updatedAt: new Date(), updatedBy: req.user!.name };
}

const idParam = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }) });

export async function quoteRoutes(app: FastifyInstance) {
  const perm = { preHandler: requirePermission('pedidos:editar') };

  app.get('/api/orders/:id/quote', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => view(tx, req, await loadOrder(tx, id)));
  });

  app.put('/api/orders/:id/quote', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    const s = settingsSchema.parse(req.body);
    return prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id);
      await saveSettings(tx, req, o, applyRule(s, o));
      return view(tx, req, o);
    });
  });

  // PDF da prévia (como está na tela agora), para baixar ou imprimir.
  app.post('/api/orders/:id/quote/pdf', perm, async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const raw = settingsSchema.parse((req.body as { settings?: unknown } | undefined)?.settings);
    const { data } = await prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id);
      const s = applyRule(raw, o);
      const last = await tx.quoteVersion.findFirst({ where: { orderId: id }, orderBy: { version: 'desc' } });
      const draft = docs.buildQuote(quoteOrder(o), { ...docCustomer(o.customer), type: o.customer.type, document: o.customer.documentEnc ? decrypt(o.customer.documentEnc) : null }, s, (last?.version ?? 0) + 1, new Date().toISOString());
      const same = last && last.contentKey === docs.quoteKey(draft, s.validDays) && last.expiresAt > new Date();
      return { data: same ? { ...draft, version: last.version } : draft };
    });
    const name = `${docs.quoteFileName(data)}.pdf`;
    const pdf = await htmlToPdf(docs.quoteHtml(data));
    await audit(prisma, req, 'orcamento_pdf', 'order', id, undefined, { arquivo: name });
    return reply.type('application/pdf').header('content-disposition', `inline; filename="${name}"`).send(pdf);
  });

  app.post('/api/orders/:id/quote/send', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    const body = z.object({ channel: z.enum(['whatsapp', 'email'], { message: 'Escolha WhatsApp ou e-mail.' }), settings: settingsSchema }).parse(req.body);
    const { channel } = body;
    const prep = await prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id);
      const c = o.customer;
      const phone = c.phoneEnc ? decrypt(c.phoneEnc) : null;
      if (channel === 'whatsapp' && !phone) throw new AppError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
      if (channel === 'email' && !c.email) throw new AppError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
      if (!o.items.length) throw new AppError(400, 'O pedido não tem itens.');
      body.settings = applyRule(body.settings, o);
      await saveSettings(tx, req, o, body.settings);
      const now = new Date();
      const last = await tx.quoteVersion.findFirst({ where: { orderId: id }, orderBy: { version: 'desc' } });
      const full = { ...docCustomer(c), type: c.type, document: c.documentEnc ? decrypt(c.documentEnc) : null };
      const draft = docs.buildQuote(quoteOrder(o), full, body.settings, (last?.version ?? 0) + 1, now.toISOString());
      const key = docs.quoteKey(draft, body.settings.validDays);
      let v = last && last.contentKey === key && last.expiresAt > now ? last : null;
      if (!v) {
        const { customer: _c, ...data } = draft;
        void _c;
        v = await tx.quoteVersion.create({
          data: {
            orderId: id, version: draft.version, at: now, byName: req.user!.name, totalCents: docs.quoteTotals(draft).total, contentKey: key, validDays: body.settings.validDays,
            data: data as unknown as Prisma.InputJsonValue, token: randomBytes(16).toString('base64url'), expiresAt: new Date(now.getTime() + docs.LINK_DAYS * 86400000),
          },
        });
        await audit(tx, req, 'orcamento_versao', 'order', id, undefined, { versao: v.version, total: v.totalCents });
      }
      return { o, v, c, phone };
    });
    const { o, v, c, phone } = prep;
    const built = buildQuoteDoc(v, c);
    const online = await deliver(built, channel, c.email);
    const status = online ? 'ENVIADO' : 'NA_FILA';
    const to = channel === 'whatsapp' ? maskPhone(phone!) : c.email!;
    const result = await prisma.$transaction(async (tx) => {
      if (online) await tx.quoteSend.updateMany({ where: { versionId: v.id, channel, status: 'NA_FILA' }, data: { status: 'ENVIADO' } });
      await tx.quoteSend.create({ data: { versionId: v.id, userName: req.user!.name, channel, to, status } });
      await audit(tx, req, 'orcamento_enviado', 'order', o.id, undefined, { versao: v.version, canal: channel, situacao: status });
      return view(tx, req, await loadOrder(tx, id));
    });
    const link = cloudReady() ? linkFor('o', v.token) : '';
    return {
      ...result, status, version: v.version, link, message: built.message, to,
      waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${phone}?text=${encodeURIComponent(built.message)}` : null,
    };
  });
}
