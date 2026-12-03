import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Customer } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { blindIndex, decrypt, encrypt, phoneTailIndex } from '../lib/crypto.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { anonymizeCustomer } from '../lib/anonymize.js';
import { can } from '../lib/permissions.js';
import { isValidCNPJ, isValidCPF, onlyDigits } from '../lib/documents.js';
import { requirePermission } from '../auth.js';
import { ORIGINS } from '../data/origins.js';

const input = z.object({
  type: z.enum(['PF', 'PJ']),
  name: z.string().trim().min(2).max(120),
  document: z.string().trim().max(20).optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  email: z.string().trim().toLowerCase().max(160).email('E-mail inválido').optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  legalBasis: z.enum(['CONTRATO', 'OBRIGACAO_LEGAL', 'CONSENTIMENTO', 'LEGITIMO_INTERESSE']).default('CONTRATO'),
  marketingConsent: z.boolean().default(false),
  // Não enviado = continua como está; vazio = "não informado".
  origin: z.preprocess((v) => (v === '' ? null : v), z.enum(ORIGINS, { message: 'Escolha como o cliente conheceu a ClubGraf.' }).nullable().optional()),
});

function maskDoc(c: Customer) {
  if (!c.documentLast4) return null;
  return c.type === 'PF' ? `***.***.*${c.documentLast4.slice(0, 2)}-${c.documentLast4.slice(2)}` : `**.***.***/****-${c.documentLast4.slice(2)}`;
}

/** Mostra o cliente de acordo com o perfil: dados completos só para quem pode. */
export function presentCustomer(c: Customer, req: FastifyRequest) {
  const full = can(req.user!.role, 'clientes:dados_completos');
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    document: full && c.documentEnc ? decrypt(c.documentEnc) : maskDoc(c),
    phone: full && c.phoneEnc ? decrypt(c.phoneEnc) : c.phoneLast4 ? `(**) *****-${c.phoneLast4}` : null,
    email: full ? c.email : c.email ? c.email.replace(/^(.).*(@.*)$/, '$1***$2') : null,
    city: c.city,
    legalBasis: c.legalBasis,
    marketingConsent: c.marketingConsent,
    origin: c.origin,
    anonymized: !!c.anonymizedAt,
    createdAt: c.createdAt,
  };
}

/**
 * Campos protegidos (CPF/CNPJ e telefone).
 * Campo NÃO enviado = continua como está. Enviado vazio = apaga.
 */
function protectedFields(data: z.infer<typeof input>) {
  const out: Partial<Pick<Customer, 'documentEnc' | 'documentHash' | 'documentLast4' | 'phoneEnc' | 'phoneLast4' | 'phoneTailHash'>> = {};
  if (data.document !== undefined) {
    const doc = onlyDigits(data.document);
    if (doc) {
      const ok = data.type === 'PF' ? isValidCPF(doc) : isValidCNPJ(doc);
      if (!ok) throw new AppError(400, data.type === 'PF' ? 'CPF inválido.' : 'CNPJ inválido.');
    }
    Object.assign(out, { documentEnc: doc ? encrypt(doc) : null, documentHash: doc ? blindIndex(doc) : null, documentLast4: doc ? doc.slice(-4) : null });
  }
  if (data.phone !== undefined) {
    const phone = onlyDigits(data.phone);
    if (phone && phone.length !== 10 && phone.length !== 11) throw new AppError(400, 'Telefone incompleto. Use DDD + número.');
    Object.assign(out, { phoneEnc: phone ? encrypt(phone) : null, phoneLast4: phone ? phone.slice(-4) : null, phoneTailHash: phone ? phoneTailIndex(phone) : null });
  }
  return out;
}

/** Recusa CPF/CNPJ que já é de outro cliente, dizendo de quem é. */
async function assertUniqueDocument(documentHash: string | null | undefined, type: 'PF' | 'PJ', selfId?: string) {
  if (!documentHash) return;
  const other = await prisma.customer.findUnique({ where: { documentHash }, select: { id: true, name: true } });
  if (other && other.id !== selfId) throw new AppError(409, `Já existe um cliente com esse ${type === 'PF' ? 'CPF' : 'CNPJ'}: ${other.name}.`);
}

export async function customerRoutes(app: FastifyInstance) {
  app.get('/api/customers', { preHandler: requirePermission('clientes:ver') }, async (req) => {
    const q = z
      .object({ busca: z.string().max(60).optional(), pagina: z.coerce.number().int().min(1).default(1), lista: z.literal('1').optional() })
      .parse(req.query);
    if (q.lista) {
      // Lista curta (id e nome) para escolher cliente num pedido.
      const rows = await prisma.customer.findMany({ where: { anonymizedAt: null }, orderBy: { name: 'asc' }, select: { id: true, name: true }, take: 5000 });
      return { total: rows.length, rows };
    }
    const busca = q.busca?.trim();
    const digits = busca ? onlyDigits(busca) : '';
    const where = busca
      ? {
          OR: [
            { name: { contains: busca, mode: 'insensitive' as const } },
            { email: { contains: busca, mode: 'insensitive' as const } },
            ...(digits.length === 11 || digits.length === 14 ? [{ documentHash: blindIndex(digits) }] : []),
            ...(digits.length >= 8 && digits.length <= 13 ? [{ phoneTailHash: phoneTailIndex(digits) }] : []),
          ],
        }
      : {};
    const [total, rows] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (q.pagina - 1) * 20,
        take: 20,
        include: { _count: { select: { orders: true } } },
      }),
    ]);
    const totals = await prisma.order.groupBy({
      by: ['customerId'],
      where: { customerId: { in: rows.map((r) => r.id) }, status: { not: 'CANCELADO' } },
      _sum: { totalCents: true },
    });
    const byId = new Map(totals.map((t) => [t.customerId, t._sum.totalCents ?? 0]));
    return {
      total,
      pageSize: 20,
      rows: rows.map((r) => ({ ...presentCustomer(r, req), orders: r._count.orders, spentCents: byId.get(r.id) ?? 0 })),
    };
  });

  // De onde vêm os clientes: quantos de cada origem, quantos novos em 90 dias e, para quem vê o financeiro, quanto compraram.
  app.get('/api/customers/origens', { preHandler: requirePermission('clientes:ver') }, async (req) => {
    const since = new Date(Date.now() - 90 * 86400000);
    const live = { anonymizedAt: null };
    const [all, recent] = await Promise.all([
      prisma.customer.groupBy({ by: ['origin'], where: live, _count: { _all: true } }),
      prisma.customer.groupBy({ by: ['origin'], where: { ...live, createdAt: { gte: since } }, _count: { _all: true } }),
    ]);
    const showMoney = can(req.user!.role, 'financeiro:ver');
    const spent = new Map<string | null, number>();
    if (showMoney) {
      const rows = await prisma.$queryRaw<{ origin: string | null; cents: bigint }[]>`
        SELECT c.origin, COALESCE(SUM(o."totalCents"), 0)::bigint AS cents
        FROM customers c JOIN orders o ON o."customerId" = c.id
        WHERE c."anonymizedAt" IS NULL AND o.status <> 'CANCELADO'
        GROUP BY c.origin`;
      for (const r of rows) spent.set(r.origin, Number(r.cents));
    }
    const newBy = new Map(recent.map((r) => [r.origin, r._count._all]));
    const rows = all
      .map((r) => ({ origin: r.origin, customers: r._count._all, newLast90: newBy.get(r.origin) ?? 0, ...(showMoney ? { spentCents: spent.get(r.origin) ?? 0 } : {}) }))
      .sort((a, b) => (a.origin === null ? 1 : b.origin === null ? -1 : b.customers - a.customers || a.origin.localeCompare(b.origin)));
    return { total: rows.reduce((t, r) => t + r.customers, 0), rows };
  });

  app.get('/api/customers/:id', { preHandler: requirePermission('clientes:ver') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const c = await prisma.customer.findUnique({
      where: { id },
      include: { orders: { orderBy: { createdAt: 'desc' }, take: 20, include: { items: { include: { product: { select: { name: true } } } } } } },
    });
    if (!c) throw notFound('Cliente');
    if (can(req.user!.role, 'clientes:dados_completos')) await audit(prisma, req, 'cliente_visualizado', 'customer', id);
    // Cada pedido vem com os itens: dá para ver o que o cliente levou e repetir com um toque.
    const orders = c.orders.map(({ items, ...o }) => ({ ...o, items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, name: i.product.name })) }));
    return { ...presentCustomer(c, req), orders };
  });

  app.post('/api/customers', { preHandler: requirePermission('clientes:editar') }, async (req) => {
    const data = input.parse(req.body);
    const prot = protectedFields(data);
    await assertUniqueDocument(prot.documentHash, data.type);
    return prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          type: data.type, name: data.name, email: data.email || null, city: data.city || null,
          legalBasis: data.legalBasis, marketingConsent: data.marketingConsent,
          consentAt: data.marketingConsent ? new Date() : null, origin: data.origin ?? null, ...prot,
        },
      });
      await audit(tx, req, 'cliente_criado', 'customer', c.id, undefined, c);
      return presentCustomer(c, req);
    });
  });

  app.put('/api/customers/:id', { preHandler: requirePermission('clientes:editar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const data = input.parse(req.body);
    const before = await prisma.customer.findUnique({ where: { id } });
    if (!before) throw notFound('Cliente');
    if (before.anonymizedAt) throw new AppError(409, 'Cliente anonimizado não pode ser editado.');
    const prot = protectedFields(data);
    await assertUniqueDocument(prot.documentHash, data.type, id);
    // Trocou PF/PJ sem mandar o documento: o documento antigo não serve para o novo tipo.
    if (data.type !== before.type && data.document === undefined && before.documentEnc) {
      throw new AppError(400, data.type === 'PF' ? 'Informe o CPF (ou deixe vazio) ao mudar para pessoa física.' : 'Informe o CNPJ (ou deixe vazio) ao mudar para empresa.');
    }
    return prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({
        where: { id },
        data: {
          type: data.type, name: data.name, email: data.email || null, city: data.city || null,
          legalBasis: data.legalBasis, marketingConsent: data.marketingConsent,
          consentAt: data.marketingConsent && !before.marketingConsent ? new Date() : before.consentAt,
          ...(data.origin !== undefined ? { origin: data.origin } : {}), ...prot,
        },
      });
      await audit(tx, req, 'cliente_alterado', 'customer', id, before, c);
      return presentCustomer(c, req);
    });
  });

  // LGPD: exportar todos os dados do titular.
  app.get('/api/customers/:id/export', { preHandler: requirePermission('clientes:lgpd') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const c = await prisma.customer.findUnique({ where: { id }, include: { orders: { include: { items: true } }, entries: true } });
    if (!c) throw notFound('Cliente');
    await audit(prisma, req, 'lgpd_exportacao', 'customer', id);
    return {
      geradoEm: new Date().toISOString(),
      titular: {
        nome: c.name, tipo: c.type,
        documento: c.documentEnc ? decrypt(c.documentEnc) : null,
        telefone: c.phoneEnc ? decrypt(c.phoneEnc) : null,
        email: c.email, cidade: c.city, baseLegal: c.legalBasis,
        consentimentoMarketing: c.marketingConsent, consentimentoEm: c.consentAt, comoConheceu: c.origin, cadastradoEm: c.createdAt,
      },
      pedidos: c.orders,
      lancamentos: c.entries,
    };
  });

  // LGPD: anonimizar (pedido de exclusão). Pedidos e lançamentos ficam, sem dados pessoais.
  app.post('/api/customers/:id/anonymize', { preHandler: requirePermission('clientes:lgpd') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const before = await prisma.customer.findUnique({ where: { id } });
    if (!before) throw notFound('Cliente');
    if (before.anonymizedAt) throw new AppError(409, 'Cliente já anonimizado.');
    return prisma.$transaction(async (tx) => {
      if (!(await anonymizeCustomer(tx, req, id, 'Pedido do cliente'))) throw new AppError(409, 'Cliente já anonimizado.');
      return { ok: true };
    });
  });
}
