/**
 * Pacote Vendas (aprovado no protótipo em 03/12): funil de orçamentos, cobrança de resposta e motivo de perda.
 * - A enviar: orçamento ainda não mandado. Aguardando: já mandado (data do primeiro envio em QuoteSend).
 *   Em conversa: o cliente respondeu (as cobranças param). Aprovado/Perdido: últimos 30 dias, pelo histórico do pedido.
 * - Cobranças aos 2, 5 e 10 dias sem resposta, uma de cada, pelo WhatsApp do cliente.
 * - Perdido exige motivo; o pedido vai para Cancelado com o motivo no histórico (o texto livre fica só aqui).
 * - Aprovado leva o pedido para Arte e lembra de cobrar o sinal (50%, ou 100% abaixo de R$ 150).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { decrypt } from '../lib/crypto.js';
import { docs } from '../lib/docs.js';
import { requirePermission } from '../auth.js';
import { moveOrder } from './orders.js';

const DAY = 86400000;
const ymd = (t: number | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(t));
/** Dias de calendário (horário da loja) desde a data. */
const daysSince = (d: Date) => Math.max(0, Math.round((Date.parse(ymd(Date.now()) + 'T12:00:00Z') - Date.parse(ymd(d) + 'T12:00:00Z')) / DAY));
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const idParam = z.object({ id: z.string().uuid({ message: 'Orçamento não encontrado.' }) });

export async function salesRoutes(app: FastifyInstance) {
  const perm = { preHandler: requirePermission('pedidos:editar') };

  app.get('/api/sales', perm, async () => {
    const since = new Date(Date.now() - 30 * DAY);
    const [open, closedEvents] = await Promise.all([
      prisma.order.findMany({
        where: { status: 'ORCAMENTO' },
        orderBy: { createdAt: 'asc' },
        take: 500,
        select: {
          id: true, number: true, totalCents: true,
          customer: { select: { name: true, type: true, phoneEnc: true, anonymizedAt: true } },
          salesLead: true, salesFollowUps: { orderBy: { step: 'asc' } },
          quoteVersions: { orderBy: { version: 'desc' }, select: { validDays: true, at: true, sends: { orderBy: { at: 'asc' }, take: 1, select: { at: true } } } },
        },
      }),
      prisma.orderEvent.findMany({
        where: { fromStatus: 'ORCAMENTO', toStatus: { in: ['ARTE', 'CANCELADO'] }, at: { gte: since } },
        orderBy: { at: 'desc' },
        select: { at: true, toStatus: true, note: true, order: { select: { id: true, number: true, totalCents: true, status: true, customer: { select: { name: true } }, salesLead: true } } },
      }),
    ]);

    const cards = open.map((o) => {
      // Primeiro envio de qualquer versão = quando o cliente recebeu o orçamento.
      const firstSend = o.quoteVersions.flatMap((v) => v.sends.map((s) => s.at)).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
      const validDays = o.quoteVersions[0]?.validDays ?? 7;
      const days = firstSend ? daysSince(firstSend) : null;
      const follows = o.salesFollowUps.map((f) => ({ step: f.step, at: f.at, by: f.userName }));
      const nextStep = docs.FOLLOW_STEPS.find((f) => !follows.some((x) => x.step === f.step)) ?? null;
      const talking = !!o.salesLead?.talkingAt;
      const anonymized = !!o.customer.anonymizedAt;
      const due = firstSend && nextStep && !talking && !anonymized && days! >= nextStep.days ? nextStep.step : null;
      const validUntil = firstSend ? new Date(firstSend.getTime() + validDays * DAY) : null;
      return {
        id: o.id, number: o.number, customer: o.customer.name, totalCents: o.totalCents,
        stage: !firstSend ? 'A_ENVIAR' : talking ? 'CONVERSA' : 'AGUARDANDO',
        sentAt: firstSend, days, validUntil, expired: !!validUntil && validUntil.getTime() < Date.now(),
        follows, dueStep: due, allFollowsDone: !nextStep, hasPhone: !!o.customer.phoneEnc && !anonymized,
        message: due ? docs.followMessage(due, o.customer, o.number, o.totalCents) : null,
        payment: docs.paymentRule(o.totalCents).short,
      };
    });

    // Um pedido pode ter ido e voltado; vale o evento mais recente de cada pedido.
    const seen = new Set<string>();
    const approved: { id: string; number: number; customer: string; totalCents: number; at: Date; payment: string }[] = [];
    const lost: { id: string; number: number; customer: string; totalCents: number; at: Date; reason: string; note: string | null; example: false }[] = [];
    for (const e of closedEvents) {
      if (seen.has(e.order.id)) continue;
      seen.add(e.order.id);
      const base = { id: e.order.id, number: e.order.number, customer: e.order.customer.name, totalCents: e.order.totalCents, at: e.at };
      if (e.toStatus === 'ARTE' && e.order.status !== 'CANCELADO') approved.push({ ...base, payment: docs.paymentRule(e.order.totalCents).short });
      if (e.toStatus === 'CANCELADO') {
        // Cancelado pela tela de pedidos (sem o funil): o motivo é o que a pessoa escreveu no cancelamento.
        const l = e.order.salesLead;
        lost.push({ ...base, reason: l?.lostReason ?? 'Outro', note: l?.lostReason ? l.lostNote : e.note, example: false });
      }
    }
    const reasons = docs.LOSS_REASONS.map((r) => {
      const of = lost.filter((l) => l.reason === r);
      return { reason: r, count: of.length, cents: of.reduce((t, l) => t + l.totalCents, 0) };
    }).filter((r) => r.count);
    const waiting = cards.filter((c) => c.stage !== 'A_ENVIAR');
    return {
      open: cards, approved, lost, reasons,
      totals: {
        waitingCents: waiting.reduce((t, c) => t + c.totalCents, 0), waitingCount: waiting.length,
        approvedCents: approved.reduce((t, c) => t + c.totalCents, 0), approvedCount: approved.length,
        lostCents: lost.reduce((t, c) => t + c.totalCents, 0), lostCount: lost.length,
        rate: approved.length + lost.length ? approved.length / (approved.length + lost.length) : null,
        dueCount: cards.filter((c) => c.dueStep).length,
      },
    };
  });

  /** Carrega o orçamento travando a linha; só vale para pedido ainda em Orçamento. */
  async function openQuote(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], id: string) {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
    const o = await tx.order.findUnique({ where: { id }, include: { customer: true } });
    if (!o) throw notFound('Orçamento');
    if (o.status !== 'ORCAMENTO') throw new AppError(409, `O pedido #${o.number} já saiu de Orçamento.`);
    return o;
  }

  app.post('/api/sales/:id/follow', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    // Mensagens próprias (sem o nome do campo na frente), iguais às do protótipo.
    const b = (req.body ?? {}) as { step?: unknown; message?: unknown };
    if (!docs.FOLLOW_STEPS.some((f) => f.step === b.step)) throw new AppError(400, 'Cobrança inválida.');
    if (b.message !== undefined && typeof b.message !== 'string') throw new AppError(400, 'Mensagem inválida.');
    if (typeof b.message === 'string' && b.message.length > 600) throw new AppError(400, 'A mensagem pode ter até 600 letras.');
    const body = { step: b.step as number, message: b.message as string | undefined };
    return prisma.$transaction(async (tx) => {
      const o = await openQuote(tx, id);
      if (o.customer.anonymizedAt) throw new AppError(409, 'Este cliente foi anonimizado (LGPD). Não dá para cobrar.');
      const phone = o.customer.phoneEnc ? decrypt(o.customer.phoneEnc) : null;
      if (!phone) throw new AppError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
      const sent = await tx.quoteSend.findFirst({ where: { version: { orderId: id } }, select: { id: true } });
      if (!sent) throw new AppError(409, 'Envie o orçamento ao cliente antes de cobrar a resposta.');
      if (await tx.salesFollowUp.findUnique({ where: { orderId_step: { orderId: id, step: body.step } } })) throw new AppError(409, 'Essa cobrança já foi feita.');
      const message = (body.message ?? '').trim() || docs.followMessage(body.step, o.customer, o.number, o.totalCents);
      await tx.salesFollowUp.create({ data: { orderId: id, step: body.step, userName: req.user!.name } });
      await audit(tx, req, 'orcamento_cobrado', 'order', id, undefined, { cobranca: body.step });
      return { ok: true, waUrl: `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`, text: `Cobrança ${body.step} de 3 registrada para o orçamento #${o.number}.` };
    });
  });

  app.post('/api/sales/:id/talking', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => {
      const o = await openQuote(tx, id);
      const now = new Date();
      await tx.salesLead.upsert({ where: { orderId: id }, create: { orderId: id, talkingAt: now, talkingBy: req.user!.name }, update: { talkingAt: now, talkingBy: req.user!.name } });
      await audit(tx, req, 'orcamento_em_conversa', 'order', id);
      return { ok: true, text: `Orçamento #${o.number} foi para Em conversa. As cobranças automáticas param.` };
    });
  });

  app.post('/api/sales/:id/lost', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    const b = (req.body ?? {}) as { reason?: unknown; note?: unknown };
    if (typeof b.reason !== 'string' || !docs.LOSS_REASONS.includes(b.reason)) throw new AppError(400, 'Escolha o motivo da perda.');
    if (b.note !== undefined && b.note !== null && typeof b.note !== 'string') throw new AppError(400, 'Detalhe inválido.');
    if (typeof b.note === 'string' && b.note.length > 200) throw new AppError(400, 'O detalhe pode ter até 200 letras.');
    const body = { reason: b.reason, note: b.note as string | null | undefined };
    const note = (body.note ?? '').trim() || null;
    if (body.reason === 'Outro' && !note) throw new AppError(400, 'Conte em poucas palavras o motivo.');
    return prisma.$transaction(async (tx) => {
      const o = await openQuote(tx, id);
      // No histórico vai só o motivo escolhido; o detalhe (texto livre) fica no funil e some se o cliente for anonimizado.
      await moveOrder(tx, req, id, 'CANCELADO', `Orçamento perdido: ${body.reason}`);
      const now = new Date();
      await tx.salesLead.upsert({
        where: { orderId: id },
        create: { orderId: id, lostReason: body.reason, lostNote: note, lostAt: now, lostBy: req.user!.name },
        update: { lostReason: body.reason, lostNote: note, lostAt: now, lostBy: req.user!.name },
      });
      return { ok: true, text: `Orçamento #${o.number} marcado como perdido (${body.reason}).` };
    });
  });

  app.post('/api/sales/:id/approve', perm, async (req) => {
    const { id } = idParam.parse(req.params);
    return prisma.$transaction(async (tx) => {
      const o = await openQuote(tx, id);
      await moveOrder(tx, req, id, 'ARTE');
      const rule = docs.paymentRule(o.totalCents);
      return {
        ok: true, number: o.number,
        text: rule.condition === '100'
          ? `Pedido #${o.number} aprovado e foi para Arte. Cobre o valor todo adiantado: ${brl(rule.depositCents)} (pedido abaixo de R$ 150).`
          : `Pedido #${o.number} aprovado e foi para Arte. Cobre o sinal de ${brl(rule.depositCents)} (50%). O restante, ${brl(rule.restCents)}, fica para a retirada.`,
      };
    });
  });
}
