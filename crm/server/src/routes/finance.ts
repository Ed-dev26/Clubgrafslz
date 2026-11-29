import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { requirePermission } from '../auth.js';

const METHODS = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA'] as const;

export async function financeRoutes(app: FastifyInstance) {
  app.get('/api/finance/entries', { preHandler: requirePermission('financeiro:ver') }, async (req) => {
    const q = z
      .object({
        tipo: z.enum(['RECEITA', 'DESPESA']).optional(),
        status: z.enum(['PENDENTE', 'PAGO', 'ESTORNADO']).optional(),
        de: z.coerce.date().optional(),
        ate: z.coerce.date().optional(),
        pagina: z.coerce.number().int().min(1).default(1),
      })
      .parse(req.query);
    const where = {
      ...(q.tipo && { kind: q.tipo }),
      ...(q.status && { status: q.status }),
      ...((q.de || q.ate) && { dueDate: { ...(q.de && { gte: q.de }), ...(q.ate && { lte: q.ate }) } }),
    };
    const [total, rows] = await Promise.all([
      prisma.financialEntry.count({ where }),
      prisma.financialEntry.findMany({
        where,
        orderBy: { dueDate: 'desc' },
        skip: (q.pagina - 1) * 30,
        take: 30,
        include: { customer: { select: { name: true } }, order: { select: { number: true } }, reversedBy: { select: { id: true } } },
      }),
    ]);
    return { total, rows };
  });

  app.post('/api/finance/entries', { preHandler: requirePermission('financeiro:editar') }, async (req) => {
    const b = z
      .object({
        kind: z.enum(['RECEITA', 'DESPESA']),
        description: z.string().trim().min(2).max(200),
        category: z.string().trim().min(2).max(60),
        amountCents: z.number().int().positive().max(100_000_000_00),
        dueDate: z.coerce.date(),
        paid: z.boolean().default(false),
        method: z.enum(METHODS).optional(),
        customerId: z.string().uuid().optional(),
        orderId: z.string().uuid().optional(),
      })
      .parse(req.body);
    if (b.paid && !b.method) throw new AppError(400, 'Informe a forma de pagamento.');
    return prisma.$transaction(async (tx) => {
      const e = await tx.financialEntry.create({
        data: {
          kind: b.kind, description: b.description, category: b.category, amountCents: b.amountCents, dueDate: b.dueDate,
          status: b.paid ? 'PAGO' : 'PENDENTE', paidAt: b.paid ? new Date() : null, method: b.method,
          customerId: b.customerId, orderId: b.orderId, createdById: req.user!.id,
        },
      });
      await audit(tx, req, 'lancamento_criado', 'financial_entry', e.id, undefined, e);
      return e;
    });
  });

  // Dar baixa: marca como pago.
  app.post('/api/finance/entries/:id/pay', { preHandler: requirePermission('financeiro:editar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { method } = z.object({ method: z.enum(METHODS) }).parse(req.body);
    const before = await prisma.financialEntry.findUnique({ where: { id } });
    if (!before) throw notFound('Lançamento');
    if (before.status !== 'PENDENTE') throw new AppError(409, 'Só lançamentos pendentes podem receber baixa.');
    return prisma.$transaction(async (tx) => {
      const e = await tx.financialEntry.update({ where: { id }, data: { status: 'PAGO', paidAt: new Date(), method } });
      await audit(tx, req, 'lancamento_pago', 'financial_entry', id, before, e);
      return e;
    });
  });

  // Pendente: cancela (nenhum dinheiro mudou de mão). Pago: cria lançamento contrário (estorno).
  app.post('/api/finance/entries/:id/reverse', { preHandler: requirePermission('financeiro:estornar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { reason } = z.object({ reason: z.string().trim().min(5, 'Explique o motivo (mínimo 5 letras).').max(300) }).parse(req.body);
    const before = await prisma.financialEntry.findUnique({ where: { id }, include: { reversedBy: true } });
    if (!before) throw notFound('Lançamento');
    if (before.reversalOfId) throw new AppError(409, 'Um estorno não pode ser estornado.');
    if (before.status === 'ESTORNADO' || before.reversedBy) throw new AppError(409, 'Lançamento já cancelado/estornado.');
    return prisma.$transaction(async (tx) => {
      if (before.status === 'PENDENTE') {
        const e = await tx.financialEntry.update({ where: { id }, data: { status: 'ESTORNADO', reversalNote: reason } });
        await audit(tx, req, 'lancamento_cancelado', 'financial_entry', id, before, e);
        return e;
      }
      const counter = await tx.financialEntry.create({
        data: {
          kind: before.kind === 'RECEITA' ? 'DESPESA' : 'RECEITA',
          status: 'PAGO',
          description: `Estorno: ${before.description}`.slice(0, 200),
          category: 'Estorno',
          amountCents: before.amountCents,
          method: before.method,
          dueDate: new Date(),
          paidAt: new Date(),
          customerId: before.customerId,
          orderId: before.orderId,
          reversalOfId: before.id,
          reversalNote: reason,
          createdById: req.user!.id,
        },
      });
      await audit(tx, req, 'lancamento_estornado', 'financial_entry', id, before, counter);
      return counter;
    });
  });
}
