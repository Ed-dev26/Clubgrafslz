/**
 * Recibo de pagamento (aprovado no protótipo). Sai do pedido entregue, com os pagamentos lançados no Financeiro.
 * - Numeração própria, sequencial e sem buracos (0001, 0002...).
 * - Abrir de novo sem mudança nos pagamentos mantém o mesmo número.
 * - Se os pagamentos mudarem (novo recebimento, estorno), sai recibo novo que diz qual substitui.
 * - Dar baixa no que falta só para quem lança no Financeiro; fica no Financeiro e na auditoria.
 * - Envio por link (WhatsApp/e-mail) pela caixa na nuvem; sem ela, o envio fica na fila.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Customer, Prisma, Receipt } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { can } from '../lib/permissions.js';
import { decrypt } from '../lib/crypto.js';
import { atNoon, METHODS, todayYmd, ymdOf } from '../lib/finance.js';
import { cloudReady, linkFor, publishDoc } from '../lib/cloudbox.js';
import { requirePermission } from '../auth.js';

type Tx = Prisma.TransactionClient;
const LINK_DAYS = 30;
const SHOP_ADDRESS = 'São Luís - MA';
const METHOD_LABEL: Record<string, string> = { PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Crédito', CARTAO_DEBITO: 'Débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência' };
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const no = (n: number) => String(n).padStart(4, '0');
const maskPhone = (p: string) => `(${p.slice(0, 2)}) ${p.length === 11 ? `${p.slice(2, 3)} ` : ''}••••-${p.slice(-4)}`;

interface Payment { date: string; method: string; description: string; amountCents: number }
interface Snapshot {
  number: number; date: string; orderNumber: number; replaces: number | null;
  items: { name: string; unit: string; quantity: number; unitPriceCents: number }[];
  discountCents: number; orderTotalCents: number; payments: Payment[]; issuedBy: string; shopAddress: string;
}

const totals = (payments: Payment[], orderTotalCents: number) => {
  const paid = payments.reduce((s, p) => s + p.amountCents, 0);
  return { paid, open: Math.max(0, orderTotalCents - paid), settled: paid >= orderTotalCents };
};

/** CPF/CNPJ formatado. Completo no recibo do cliente; mascarado na tela para quem não vê dados completos. */
function docOf(c: Customer, full: boolean) {
  const label = c.type === 'PJ' ? 'CNPJ' : 'CPF';
  if (!c.documentEnc) return { docLabel: label, doc: null };
  if (!full) return { docLabel: label, doc: c.type === 'PF' ? `***.***.*${c.documentLast4!.slice(0, 2)}-${c.documentLast4!.slice(2)}` : `**.***.***/****-${c.documentLast4!.slice(2)}` };
  const d = decrypt(c.documentEnc);
  return { docLabel: label, doc: d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') };
}

async function paidEntries(tx: Tx, orderId: string) {
  return tx.financialEntry.findMany({
    where: { orderId, kind: 'RECEITA', status: 'PAGO', reversalOfId: null, reversedBy: { is: null } },
    orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }],
  });
}

async function loadOrder(tx: Tx, orderId: string) {
  // Trava o pedido: dois PCs abrindo o recibo ao mesmo tempo não geram dois números.
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id: orderId }, include: { customer: true, items: { include: { product: { select: { name: true, unit: true } } } } } });
  if (!order) throw notFound('Pedido');
  if (order.status !== 'ENTREGUE') throw new AppError(409, 'O recibo sai depois que o pedido é finalizado (Entregue).');
  if (order.customer.anonymizedAt) throw new AppError(409, 'Este cliente foi anonimizado (LGPD). Não dá para emitir recibo.');
  return order;
}
type FullOrder = Awaited<ReturnType<typeof loadOrder>>;

/** Emite (ou reaproveita) o recibo do pedido conforme os pagamentos de agora. */
async function currentReceipt(tx: Tx, req: FastifyRequest, order: FullOrder) {
  const payments: Payment[] = (await paidEntries(tx, order.id)).map((e) => ({ date: ymdOf(e.paidAt!), method: METHOD_LABEL[e.method ?? ''] ?? '—', description: e.description, amountCents: e.amountCents }));
  const issued = await tx.receipt.findMany({ where: { orderId: order.id }, orderBy: { number: 'asc' } });
  if (!payments.length) return { payments, issued, current: null as Receipt | null };
  const key = JSON.stringify({ payments, total: order.totalCents });
  const last = issued.at(-1);
  if (last && last.paymentsKey === key) return { payments, issued, current: last };
  // Número sem buracos: trava a numeração e pega o próximo.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(424201)`;
  const max = await tx.receipt.aggregate({ _max: { number: true } });
  const number = (max._max.number ?? 0) + 1;
  const now = new Date();
  const data: Snapshot = {
    number, date: now.toISOString(), orderNumber: order.number, replaces: last?.number ?? null,
    items: order.items.map((i) => ({ name: i.product.name, unit: i.product.unit, quantity: i.quantity, unitPriceCents: i.unitPriceCents })),
    discountCents: order.discountCents, orderTotalCents: order.totalCents, payments, issuedBy: req.user!.name, shopAddress: SHOP_ADDRESS,
  };
  const r = await tx.receipt.create({
    data: {
      number, orderId: order.id, issuedAt: now, issuedByName: req.user!.name, paymentsKey: key, paidCents: totals(payments, order.totalCents).paid,
      data: data as unknown as Prisma.InputJsonValue, replacesNumber: last?.number ?? null,
      token: randomBytes(16).toString('base64url'), expiresAt: new Date(now.getTime() + LINK_DAYS * 86400000),
    },
  });
  await audit(tx, req, 'recibo_emitido', 'order', order.id, undefined, { recibo: number, pago: data.payments.length, substitui: last?.number ?? null });
  return { payments, issued: [...issued, r], current: r };
}

/** Recibo completo para o cliente (vai para o link e para o PDF). */
const forCustomer = (r: Receipt, c: Customer) => ({ ...(r.data as unknown as Snapshot), customer: { name: c.name, ...docOf(c, true), city: c.city } });

async function view(tx: Tx, req: FastifyRequest, order: FullOrder) {
  const { payments, issued, current } = await currentReceipt(tx, req, order);
  const c = order.customer;
  const full = can(req.user!.role, 'clientes:dados_completos');
  const phone = c.phoneEnc ? decrypt(c.phoneEnc) : null;
  const sends = await tx.receiptSend.findMany({ where: { receipt: { orderId: order.id } }, include: { receipt: { select: { number: true, token: true } } }, orderBy: { at: 'desc' } });
  return {
    order: { id: order.id, number: order.number, totalCents: order.totalCents },
    customer: { name: c.name, phone: phone ? maskPhone(phone) : null, hasPhone: !!phone, email: c.email },
    receipt: current ? { ...(current.data as unknown as Snapshot), customer: { name: c.name, ...docOf(c, full), city: c.city } } : null,
    totals: totals(payments, order.totalCents),
    canReceive: can(req.user!.role, 'financeiro:editar'),
    issued: [...issued].reverse().map((x) => ({ number: x.number, at: x.issuedAt, by: x.issuedByName, paidCents: x.paidCents, replacedBy: issued.find((y) => y.number > x.number)?.number ?? null })),
    sends: sends.map((s) => ({ at: s.at, by: s.userName, channel: s.channel, to: s.to, number: s.receipt.number, status: s.status, link: cloudReady() ? linkFor('r', s.receipt.token) : '', openedAt: s.openedAt })),
    internet: cloudReady(),
  };
}

const idParam = z.object({ id: z.string().uuid({ message: 'Pedido não encontrado.' }) });

export async function receiptRoutes(app: FastifyInstance) {
  app.get('/api/orders/:id/receipt', { preHandler: requirePermission('recibos:emitir') }, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => view(tx, req, await loadOrder(tx, id)));
  });

  // Dar baixa no que falta: paga os lançamentos pendentes do pedido e, se ainda faltar, lança a diferença.
  app.post('/api/orders/:id/receipt/receive', { preHandler: requirePermission('recibos:emitir') }, async (req) => {
    const { id } = idParam.parse(req.params);
    if (!can(req.user!.role, 'financeiro:editar')) throw new AppError(403, 'Só o Financeiro ou o Administrador dão baixa no pagamento.');
    const { method } = z.object({ method: z.enum(METHODS, { message: 'Informe a forma de pagamento.' }) }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      const order = await loadOrder(tx, id);
      const today = atNoon(todayYmd());
      const pending = await tx.financialEntry.findMany({ where: { orderId: id, kind: 'RECEITA', status: 'PENDENTE', reversalOfId: null } });
      for (const e of pending) {
        const after = await tx.financialEntry.update({ where: { id: e.id }, data: { status: 'PAGO', method, paidAt: today } });
        await audit(tx, req, 'lancamento_pago', 'financial_entry', e.id, e, after);
      }
      const paid = (await paidEntries(tx, id)).reduce((s, e) => s + e.amountCents, 0);
      const rest = order.totalCents - paid;
      if (rest <= 0 && !pending.length) throw new AppError(409, 'Este pedido já está todo pago.');
      if (rest > 0) {
        const e = await tx.financialEntry.create({
          data: {
            kind: 'RECEITA', status: 'PAGO', category: 'Vendas', amountCents: rest, method, dueDate: today, paidAt: today,
            description: paid ? `Restante pedido #${order.number}` : `Pedido #${order.number}`,
            customerId: order.customerId, orderId: id, createdById: req.user!.id,
          },
        });
        await audit(tx, req, 'lancamento_criado', 'financial_entry', e.id, undefined, e);
      }
      return view(tx, req, order);
    });
  });

  app.post('/api/orders/:id/receipt/send', { preHandler: requirePermission('recibos:emitir') }, async (req) => {
    const { id } = idParam.parse(req.params);
    const { channel } = z.object({ channel: z.enum(['whatsapp', 'email'], { message: 'Escolha WhatsApp ou e-mail.' }) }).parse(req.body);
    const prep = await prisma.$transaction(async (tx) => {
      const order = await loadOrder(tx, id);
      const { current, payments } = await currentReceipt(tx, req, order);
      if (!current) throw new AppError(409, 'Nenhum pagamento lançado neste pedido. Dê baixa no pagamento antes de enviar o recibo.');
      const c = order.customer;
      const phone = c.phoneEnc ? decrypt(c.phoneEnc) : null;
      if (channel === 'whatsapp' && !phone) throw new AppError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
      if (channel === 'email' && !c.email) throw new AppError(400, 'O cliente não tem e-mail no cadastro. Cadastre o e-mail em Clientes.');
      return { order, current, payments, phone, c };
    });
    // Publica fora da transação (internet pode demorar); se falhar, o envio fica na fila.
    const { order, current, payments, phone, c } = prep;
    const online = await publishDoc('r', current.token, current.expiresAt, forCustomer(current, c));
    const status = online ? 'ENVIADO' : 'NA_FILA';
    const to = channel === 'whatsapp' ? maskPhone(phone!) : c.email!;
    const result = await prisma.$transaction(async (tx) => {
      if (online) await tx.receiptSend.updateMany({ where: { receiptId: current.id, status: 'NA_FILA' }, data: { status: 'ENVIADO' } });
      await tx.receiptSend.create({ data: { receiptId: current.id, userName: req.user!.name, channel, to, status } });
      await audit(tx, req, 'recibo_enviado', 'order', order.id, undefined, { recibo: current.number, canal: channel, situacao: status });
      return view(tx, req, await loadOrder(tx, id));
    });
    const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
    const link = cloudReady() ? linkFor('r', current.token) : '';
    const t = totals(payments, order.totalCents);
    const message = `Olá, ${first}! Segue o recibo nº ${no(current.number)} da ClubGraf, do pedido nº ${order.number}: recebemos ${brl(t.paid)}${t.settled ? ' (pedido quitado)' : `, falta ${brl(t.open)}`}.${link ? ` ${link}` : ''}\nObrigado pela preferência!`;
    return { ...result, status, link, message, to, waUrl: channel === 'whatsapp' && online ? `https://wa.me/55${phone}?text=${encodeURIComponent(message)}` : null };
  });
}
