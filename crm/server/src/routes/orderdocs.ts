/**
 * Documentos do pedido (Leva 1 dos relatórios, aprovada no protótipo):
 * - Ordem de serviço: ficha da Produção, sem valores. A ficha (especificação por item e observações) é salva no pedido.
 * - Pedido confirmado: o que o cliente aprovou; vai por link (caixa na nuvem, 30 dias) e/ou e-mail com PDF.
 * - Comprovante de entrega: quem retirou e quando; ao registrar num pedido Pronto, ele vai para Entregue.
 * - Resposta LGPD: tudo o que a gráfica tem do cliente. Só PDF para entregar em mãos, nunca vai para a nuvem.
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
import { ymdOf } from '../lib/finance.js';
import { LABEL, type Status } from '../lib/orderFlow.js';
import { cloudReady, linkFor } from '../lib/cloudbox.js';
import { mailReady } from '../lib/mailer.js';
import { buildConfirmationDoc, deliver, docCustomer } from '../lib/outbox.js';
import { docs, type ConfirmationData, type DeliveryData, type DocItem, type LgpdData, type WorkOrderData } from '../lib/docs.js';
import { htmlToPdf } from '../lib/pdf.js';
import { requirePermission } from '../auth.js';

type Tx = Prisma.TransactionClient;
const LINK_DAYS = 30;
const SHOP_ADDRESS = 'São Luís - MA';
const METHOD_LABEL: Record<string, string> = { PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Crédito', CARTAO_DEBITO: 'Débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência', OUTRO: 'Outro' };
const STAGES_CONFIRM = ['APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'];
const STAGES_DELIVERY = ['PRONTO', 'ENTREGUE'];
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;
const dBR = (d: Date | string) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const idParam = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }) });

async function loadOrder(tx: Tx, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
  const o = await tx.order.findUnique({
    where: { id },
    include: {
      customer: true, sheet: true, delivery: true,
      items: { orderBy: { id: 'asc' }, include: { product: { select: { name: true, unit: true, description: true } } } },
      events: { orderBy: { at: 'asc' } },
    },
  });
  if (!o) throw notFound('Pedido');
  if (o.status === 'CANCELADO') throw new AppError(409, 'Pedido cancelado não tem documentos.');
  return o;
}
type FullOrder = Awaited<ReturnType<typeof loadOrder>>;

/** Arte aprovada = quando o pedido saiu de Aprovação para Produção (a última vez). */
const artApproved = (o: FullOrder) => [...o.events].reverse().find((e) => e.fromStatus === 'APROVACAO' && e.toStatus === 'PRODUCAO')?.at.toISOString() ?? null;
const deliveredAt = (o: FullOrder) => [...o.events].reverse().find((e) => e.toStatus === 'ENTREGUE')?.at ?? null;

function items(o: FullOrder, withPrice: boolean): DocItem[] {
  return o.items.map((i, k) => ({
    name: i.product.name, unit: i.product.unit, quantity: i.quantity,
    // Sem ficha salva, a especificação vem da descrição padrão do produto.
    spec: o.sheet ? o.sheet.specs[k] || null : i.product.description ?? null,
    ...(withPrice ? { unitPriceCents: i.unitPriceCents } : {}),
  }));
}
async function paidCents(tx: Tx, orderId: string) {
  const r = await tx.financialEntry.aggregate({ _sum: { amountCents: true }, where: { orderId, kind: 'RECEITA', status: 'PAGO', reversalOfId: null, reversedBy: { is: null } } });
  return r._sum.amountCents ?? 0;
}
const customerDoc = (o: FullOrder) => {
  const d = docCustomer(o.customer);
  return { name: d.name, doc: o.customer.anonymizedAt ? null : d.doc, docLabel: d.docLabel, city: o.customer.anonymizedAt ? null : d.city };
};

function workOrder(o: FullOrder, userName: string): WorkOrderData {
  return {
    orderNumber: o.number, createdAt: o.createdAt.toISOString(), dueDate: o.dueDate?.toISOString() ?? null, stage: LABEL[o.status as Status],
    customerName: o.customer.name, items: items(o, false), notes: o.sheet ? o.sheet.notes : o.notes, artApprovedAt: artApproved(o),
    printedBy: userName, printedAt: new Date().toISOString(),
  };
}
/** Conteúdo do pedido confirmado SEM o cliente (é o que fica guardado no envio). */
function confirmationBody(o: FullOrder, paid: number, userName: string): Omit<ConfirmationData, 'customer'> {
  return {
    orderNumber: o.number, date: new Date().toISOString(), items: items(o, true), discountCents: o.discountCents, totalCents: o.totalCents,
    paidCents: paid, dueDate: o.dueDate?.toISOString() ?? null, artApprovedAt: artApproved(o), notes: o.sheet ? o.sheet.notes : o.notes,
    issuedBy: userName, shopAddress: SHOP_ADDRESS,
  };
}
function delivery(o: FullOrder, paid: number, showMoney: boolean): DeliveryData | null {
  const d = o.delivery;
  if (!d) return null;
  const receiver = d.isCustomer || !d.receiverName ? o.customer.name : d.receiverName;
  return {
    orderNumber: o.number, customer: customerDoc(o), items: items(o, false), deliveredAt: d.at.toISOString(),
    receiver: { name: receiver, doc: d.receiverDoc, isCustomer: d.isCustomer || !d.receiverName },
    totalCents: showMoney ? o.totalCents : null, paidCents: showMoney ? paid : null, registeredBy: d.registeredByName, shopAddress: SHOP_ADDRESS,
  };
}

async function view(tx: Tx, req: FastifyRequest, o: FullOrder) {
  const edit = can(req.user!.role, 'pedidos:editar');
  const paid = edit ? await paidCents(tx, o.id) : 0;
  const anon = !!o.customer.anonymizedAt;
  const phone = !anon && o.customer.phoneEnc ? decrypt(o.customer.phoneEnc) : null;
  const confirmation = STAGES_CONFIRM.includes(o.status) && edit && !anon ? { ...confirmationBody(o, paid, req.user!.name), customer: customerDoc(o) } : null;
  const sends = edit ? await tx.orderConfirmation.findMany({ where: { orderId: o.id }, orderBy: { at: 'desc' } }) : [];
  const wo = workOrder(o, req.user!.name);
  return {
    order: { id: o.id, number: o.number, status: o.status, items: o.items.map((i) => ({ name: i.product.name, quantity: i.quantity })) },
    customer: { name: o.customer.name, hasPhone: !!phone, email: anon ? null : o.customer.email },
    canEdit: edit,
    sheet: { specs: wo.items.map((i) => i.spec), notes: wo.notes, savedBy: o.sheet?.savedByName ?? null, savedAt: o.sheet?.savedAt ?? null, fromProduct: !o.sheet },
    workOrder: wo,
    confirmation,
    confirmationWhy: confirmation ? null : !edit ? 'Só o Atendimento envia a confirmação ao cliente.' : anon ? 'Cliente anonimizado (LGPD): não dá para enviar.' : 'A confirmação sai quando o pedido chega em Aprovação (arte pronta para o cliente aprovar).',
    delivery: delivery(o, paid, edit),
    deliveryWhy: o.delivery || STAGES_DELIVERY.includes(o.status) ? null : 'O comprovante sai quando o pedido estiver Pronto.',
    canDeliver: edit && !o.delivery && STAGES_DELIVERY.includes(o.status) && !anon,
    sends: sends.map((s) => ({ at: s.at, by: s.userName, channel: s.channel, to: s.to, status: s.status, link: cloudReady() ? linkFor('c', s.token) : '', openedAt: s.openedAt })),
    internet: cloudReady(),
    // O que já foi configurado (caixa na nuvem e Gmail): a tela explica o motivo certo de um envio ficar na fila.
    setup: { link: cloudReady(), email: mailReady() },
  };
}

export async function orderDocsRoutes(app: FastifyInstance) {
  const ver = { preHandler: requirePermission('pedidos:ver') };
  const editar = { preHandler: requirePermission('pedidos:editar') };

  app.get('/api/orders/:id/docs', ver, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => view(tx, req, await loadOrder(tx, id)));
  });

  app.put('/api/orders/:id/docs/sheet', editar, async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({
      specs: z.array(z.string().trim().max(300, 'Especificação muito longa (até 300 letras por item).')).max(200),
      notes: z.string().trim().max(600, 'Observações muito longas (até 600 letras).').default(''),
    }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id, true);
      if (b.specs.length !== o.items.length) throw new AppError(400, 'A ficha não bate com os itens do pedido. Atualize a tela.');
      const data = { specs: b.specs, notes: b.notes || null, savedByName: req.user!.name, savedAt: new Date() };
      const before = o.sheet;
      await tx.orderSheet.upsert({ where: { orderId: id }, create: { orderId: id, ...data }, update: data });
      await audit(tx, req, 'ficha_producao_salva', 'order', id, before ? { specs: before.specs, notes: before.notes } : undefined, { specs: data.specs, notes: data.notes });
      return view(tx, req, await loadOrder(tx, id));
    });
  });

  app.post('/api/orders/:id/docs/delivery', editar, async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({
      isCustomer: z.boolean().default(true),
      receiverName: z.string().trim().max(120).default(''),
      receiverDoc: z.string().max(20).default(''),
    }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id, true);
      if (!STAGES_DELIVERY.includes(o.status)) throw new AppError(409, 'O comprovante de entrega sai quando o pedido está Pronto ou Entregue.');
      if (o.delivery) throw new AppError(409, 'A entrega deste pedido já foi registrada. Imprima o comprovante.');
      if (o.customer.anonymizedAt) throw new AppError(409, 'Cliente anonimizado (LGPD). Não dá para registrar a entrega com nome.');
      const name = b.isCustomer ? null : b.receiverName;
      if (!b.isCustomer && (name ?? '').length < 3) throw new AppError(400, 'Escreva o nome de quem está retirando.');
      const digits = b.receiverDoc.replace(/\D/g, '');
      if (!b.isCustomer && digits && digits.length !== 11) throw new AppError(400, 'CPF de quem retira incompleto. Deixe em branco se não tiver.');
      // Só o CPF mascarado: identifica sem guardar o número inteiro.
      const receiverDoc = !b.isCustomer && digits ? docs.docForQuote({ type: 'PF', document: digits }).doc : null;
      let at = deliveredAt(o) ?? new Date();
      if (o.status === 'PRONTO') {
        at = new Date();
        await tx.order.update({ where: { id }, data: { status: 'ENTREGUE' } });
        await tx.orderEvent.create({ data: { orderId: id, at, userName: req.user!.name, fromStatus: 'PRONTO', toStatus: 'ENTREGUE', note: null } });
        await audit(tx, req, 'pedido_etapa', 'order', id, { status: 'PRONTO' }, { status: 'ENTREGUE' });
      }
      await tx.orderDelivery.create({ data: { orderId: id, at, receiverName: name, receiverDoc, isCustomer: b.isCustomer, registeredByName: req.user!.name } });
      // Auditoria sem o nome de quem retirou (dado pessoal de terceiro).
      await audit(tx, req, 'entrega_registrada', 'order', id, undefined, { quemRetirou: b.isCustomer ? 'o próprio cliente' : 'outra pessoa', comDocumento: !!receiverDoc });
      return view(tx, req, await loadOrder(tx, id));
    });
  });

  app.post('/api/orders/:id/docs/confirmation/send', editar, async (req) => {
    const { id } = idParam.parse(req.params);
    const { channel } = z.object({ channel: z.enum(['whatsapp', 'email'], { message: 'Escolha WhatsApp ou e-mail.' }) }).parse(req.body);
    const prep = await prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id);
      if (o.customer.anonymizedAt) throw new AppError(409, 'Cliente anonimizado (LGPD): não dá para enviar.');
      if (!STAGES_CONFIRM.includes(o.status)) throw new AppError(409, 'A confirmação sai quando o pedido chega em Aprovação (arte pronta para o cliente aprovar).');
      const phone = o.customer.phoneEnc ? decrypt(o.customer.phoneEnc) : null;
      if (channel === 'whatsapp' && !phone) throw new AppError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
      if (channel === 'email' && !o.customer.email) throw new AppError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
      const now = new Date();
      const k = await tx.orderConfirmation.create({
        data: {
          orderId: id, at: now, userName: req.user!.name, data: confirmationBody(o, await paidCents(tx, id), req.user!.name) as unknown as Prisma.InputJsonValue,
          token: randomBytes(16).toString('base64url'), expiresAt: new Date(now.getTime() + LINK_DAYS * 86400000),
          channel, to: channel === 'whatsapp' ? maskPhone(phone!) : o.customer.email!, status: 'NA_FILA',
        },
      });
      return { o, k, phone };
    });
    // Entrega fora da transação (PDF e internet podem demorar); se não der, fica na fila e o CRM tenta de novo.
    const { o, k, phone } = prep;
    const built = buildConfirmationDoc(k, o.customer);
    const online = await deliver(built, channel, o.customer.email);
    const status = online ? 'ENVIADO' : 'NA_FILA';
    const result = await prisma.$transaction(async (tx) => {
      if (online) await tx.orderConfirmation.update({ where: { id: k.id }, data: { status } });
      await audit(tx, req, 'pedido_confirmado_enviado', 'order', id, undefined, { canal: channel, situacao: status });
      return view(tx, req, await loadOrder(tx, id));
    });
    const link = cloudReady() ? linkFor('c', k.token) : '';
    return { ...result, status, link, message: built.message, to: k.to, waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${phone}?text=${encodeURIComponent(built.message)}` : null };
  });

  // PDF de cada documento (Edge do PC servidor). os = ordem de serviço, confirmacao, entrega.
  app.get('/api/orders/:id/docs/:kind/pdf', ver, async (req, reply) => {
    const { id, kind } = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }), kind: z.enum(['os', 'confirmacao', 'entrega'], { message: 'Documento inválido.' }) }).parse(req.params);
    const edit = can(req.user!.role, 'pedidos:editar');
    const r = await prisma.$transaction(async (tx) => {
      const o = await loadOrder(tx, id);
      if (kind === 'os') { const d = workOrder(o, req.user!.name); return { html: docs.workOrderHtml(d), file: docs.workOrderFileName(d) }; }
      if (!edit && kind === 'confirmacao') throw new AppError(403, 'Seu perfil não tem acesso a esta função.');
      const paid = edit ? await paidCents(tx, id) : 0;
      if (kind === 'confirmacao') {
        if (!STAGES_CONFIRM.includes(o.status)) throw new AppError(409, 'A confirmação sai quando o pedido chega em Aprovação.');
        const d = { ...confirmationBody(o, paid, req.user!.name), customer: customerDoc(o) };
        return { html: docs.confirmationHtml(d), file: docs.confirmationFileName(d) };
      }
      const d = delivery(o, paid, edit);
      if (!d) throw new AppError(409, 'Registre a entrega antes de imprimir o comprovante.');
      return { html: docs.deliveryHtml(d), file: docs.deliveryFileName(d) };
    });
    const pdf = await htmlToPdf(r.html);
    await audit(prisma, req, 'documento_pdf', 'order', id, undefined, { documento: kind, arquivo: `${r.file}.pdf` });
    return reply.type('application/pdf').header('content-disposition', `inline; filename="${r.file}.pdf"`).send(pdf);
  });

  // ---- Resposta LGPD ----
  const lgpdBody = z.object({
    requestedAt: z.preprocess((v) => (v === '' ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data do pedido inválida.').nullish()),
    channel: z.preprocess((v) => (v === '' ? null : v), z.enum(['BALCAO', 'WHATSAPP', 'EMAIL', 'TELEFONE'], { message: 'Canal inválido.' }).nullish()),
  });
  const CANAL: Record<string, string> = { WHATSAPP: 'WhatsApp', BALCAO: 'balcão', EMAIL: 'e-mail', TELEFONE: 'telefone' };

  async function lgpdReport(req: FastifyRequest): Promise<{ data: LgpdData; request: { protocolo: string; abertoEm: Date; canal: string } | null }> {
    const { id } = z.object({ id: z.string().uuid({ message: 'Cliente não encontrado.' }) }).parse(req.params);
    const b = lgpdBody.parse(req.body ?? {});
    const c = await prisma.customer.findUnique({
      where: { id },
      include: {
        orders: { orderBy: { createdAt: 'desc' }, include: { items: { include: { product: { select: { name: true } } } }, quoteVersions: { include: { sends: true } }, receipts: { include: { sends: true } }, confirmations: true } },
        entries: { where: { kind: 'RECEITA', status: 'PAGO', reversalOfId: null, reversedBy: { is: null } }, orderBy: { paidAt: 'asc' } },
      },
    });
    if (!c) throw notFound('Cliente');
    if (c.anonymizedAt) throw new AppError(409, 'Este cliente já foi anonimizado: não há mais dados pessoais para mostrar.');
    const open = await prisma.lgpdRequest.findFirst({ where: { customerId: id, status: 'ABERTO', tipo: 'ACESSO' }, orderBy: { abertoEm: 'asc' } });
    const request = open ? { protocolo: `LGPD-${open.abertoEm.getFullYear()}-${String(open.number).padStart(4, '0')}`, abertoEm: open.abertoEm, canal: open.canal } : null;
    const requestedAt = b.requestedAt ? new Date(`${b.requestedAt}T00:00:00-03:00`) : request?.abertoEm ?? new Date();
    if (requestedAt > new Date()) throw new AppError(400, 'A data do pedido não pode ser no futuro.');
    const enc = (await prisma.setting.findUnique({ where: { key: 'lgpd:encarregado' } }))?.value as { nome: string; contato: string } | undefined;
    const now = new Date();
    const state = (exp: Date) => (exp > now ? `Ativo até ${dBR(exp)}` : 'Vencido e apagado');
    const ch = (x: string) => (x === 'email' ? 'E-mail' : 'WhatsApp');
    const links: LgpdData['links'] = [];
    for (const o of c.orders) {
      for (const v of o.quoteVersions) for (const s of v.sends) links.push({ date: s.at.toISOString(), what: `Orçamento nº ${o.number}${v.version > 1 ? ` (v${v.version})` : ''}`, channel: ch(s.channel), expiresAt: v.expiresAt.toISOString(), state: state(v.expiresAt) });
      for (const r of o.receipts) for (const s of r.sends) links.push({ date: s.at.toISOString(), what: `Recibo nº ${String(r.number).padStart(4, '0')}`, channel: ch(s.channel), expiresAt: r.expiresAt.toISOString(), state: state(r.expiresAt) });
      for (const k of o.confirmations) links.push({ date: k.at.toISOString(), what: `Pedido confirmado nº ${o.number}`, channel: ch(k.channel), expiresAt: k.expiresAt.toISOString(), state: state(k.expiresAt) });
    }
    links.sort((a, z2) => z2.date.localeCompare(a.date));
    const doc = c.documentEnc ? decrypt(c.documentEnc) : null;
    const phone = c.phoneEnc ? decrypt(c.phoneEnc) : null;
    const data: LgpdData = {
      protocol: request?.protocolo ?? null, requestedAt: requestedAt.toISOString(), answeredAt: now.toISOString(), answeredBy: req.user!.name,
      channel: CANAL[b.channel ?? request?.canal ?? 'BALCAO'] ?? 'balcão',
      customer: {
        name: c.name, type: c.type,
        document: !doc ? null : doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5'),
        phone: phone ? phone.replace(/(\d{2})(\d{4,5})(\d{4})/, '($1) $2-$3') : null, email: c.email, city: c.city, origin: c.origin, createdAt: c.createdAt.toISOString(),
      },
      legalBasis: c.legalBasis, marketingConsent: c.marketingConsent,
      orders: c.orders.map((o) => ({ number: o.number, date: o.createdAt.toISOString(), status: o.status, items: o.items.map((i) => `${i.quantity}× ${i.product.name}`).join(', ') || '—', totalCents: o.totalCents })),
      payments: c.entries.map((e) => ({ date: ymdOf(e.paidAt ?? e.dueDate), method: METHOD_LABEL[e.method ?? ''] ?? '—', description: e.description, amountCents: e.amountCents })),
      links, encarregado: { nome: enc?.nome || 'ClubGraf', contato: enc?.contato || 'clubgrafslz@gmail.com' },
    };
    return { data, request };
  }

  const lgpd = { preHandler: requirePermission('clientes:lgpd') };
  app.post('/api/customers/:id/lgpd-report', lgpd, async (req) => lgpdReport(req));
  app.post('/api/customers/:id/lgpd-report/pdf', lgpd, async (req, reply) => {
    const r = await lgpdReport(req);
    const pdf = await htmlToPdf(docs.lgpdHtml(r.data));
    // Na auditoria vai o protocolo, não o nome (se o cliente for anonimizado depois, nada pessoal fica).
    await audit(prisma, req, 'lgpd_exportacao', 'customer', (req.params as { id: string }).id, undefined, { formato: 'PDF', protocolo: r.data.protocol });
    return reply.type('application/pdf').header('content-disposition', `inline; filename="${docs.lgpdFileName(r.data)}.pdf"`).send(pdf);
  });
}
