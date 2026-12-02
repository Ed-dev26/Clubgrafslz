/**
 * Cadastro de produtos (aprovado no protótipo): tabela de preços, custo e margem, unidade e descrição
 * que saem no orçamento, histórico de preço, desativar e apagar (só se nunca entrou em pedido).
 */
import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { can } from '../lib/permissions.js';
import { requirePermission } from '../auth.js';

export const UNITS = ['UN', 'M²', 'ML', 'MIL', 'CX', 'PCT', 'KIT', 'HR'] as const;
const MAX = 100_000_00;

const body = z.object({
  name: z.string().transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(3, { message: 'Informe o nome do produto (pelo menos 3 letras).' }).max(80, { message: 'Nome muito longo (até 80 letras).' })),
  category: z.string().transform((s) => s.trim()).pipe(z.string().min(2, { message: 'Escolha a categoria.' }).max(40, { message: 'Escolha a categoria.' })),
  unit: z.enum(UNITS, { message: 'Escolha a unidade.' }),
  description: z.string().max(120, { message: 'Descrição padrão muito longa (até 120 letras).' }).optional().nullable(),
  // Preço e custo podem ficar em branco: produto sem preço não entra em pedido novo.
  priceCents: z.number().int({ message: 'Preço de venda inválido.' }).min(1, { message: 'Preço de venda inválido.' }).max(MAX, { message: 'Preço de venda inválido.' }).nullable().optional(),
  costCents: z.number().int({ message: 'Custo inválido.' }).min(0, { message: 'Custo inválido.' }).max(MAX, { message: 'Custo inválido.' }).nullable().optional(),
  leadDays: z.number().int().min(0, { message: 'Prazo de produção precisa ser de 0 a 60 dias.' }).max(60, { message: 'Prazo de produção precisa ser de 0 a 60 dias.' }),
  active: z.boolean().optional(),
});

const withExtras = { priceChanges: { orderBy: { at: 'asc' } }, _count: { select: { items: true } } } satisfies Prisma.ProductInclude;
type Row = Prisma.ProductGetPayload<{ include: typeof withExtras }>;

export async function productRoutes(app: FastifyInstance) {
  /** Custo e margem só para quem vê o financeiro; histórico de preço para quem vê custo ou edita. */
  const out = (p: Row, role: Parameters<typeof can>[0]) => {
    const { costCents, priceChanges, _count, ...rest } = p;
    const showCost = can(role, 'financeiro:ver');
    const history = showCost || can(role, 'produtos:editar')
      ? priceChanges.map((h) => ({ at: h.at, by: h.userName, fromCents: h.fromCents, toCents: h.toCents }))
      : [];
    return { ...rest, usedIn: _count.items, priceHistory: history, ...(showCost ? { costCents } : {}) };
  };

  app.get('/api/products', { preHandler: requirePermission('pedidos:ver') }, async (req) => {
    const q = z.object({ todos: z.literal('1').optional() }).parse(req.query);
    // Pedido novo só lista os ativos; a tela de produtos (quem tem produtos:ver) pede todos.
    const all = q.todos === '1' && can(req.user!.role, 'produtos:ver');
    const rows = await prisma.product.findMany({ where: all ? {} : { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }], include: withExtras });
    return rows.map((p) => out(p, req.user!.role));
  });

  const dupCheck = async (name: string, selfId: string | null) => {
    const dup = await prisma.product.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, ...(selfId ? { NOT: { id: selfId } } : {}) } });
    if (dup) throw new AppError(409, `Já existe um produto com esse nome${dup.active ? '' : ' (desativado)'}.`);
  };

  app.post('/api/products', { preHandler: requirePermission('produtos:editar') }, async (req) => {
    const b = body.parse(req.body);
    await dupCheck(b.name, null);
    return prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: { name: b.name, category: b.category, unit: b.unit, description: (b.description ?? '').trim() || null, priceCents: b.priceCents ?? null, costCents: b.costCents ?? null, leadDays: b.leadDays },
        include: withExtras,
      });
      if (p.priceCents !== null) await tx.productPriceChange.create({ data: { productId: p.id, userName: req.user!.name, fromCents: null, toCents: p.priceCents } });
      await audit(tx, req, 'produto_criado', 'product', p.id, undefined, { nome: p.name, preco: p.priceCents, custo: p.costCents });
      return out(await tx.product.findUniqueOrThrow({ where: { id: p.id }, include: withExtras }), req.user!.role);
    });
  });

  app.put('/api/products/:id', { preHandler: requirePermission('produtos:editar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Produto não encontrado.' }) }).parse(req.params);
    const b = body.parse(req.body);
    await dupCheck(b.name, id);
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${id} FOR UPDATE`;
      const before = await tx.product.findUnique({ where: { id } });
      if (!before) throw notFound('Produto');
      const priceCents = b.priceCents === undefined ? before.priceCents : b.priceCents;
      // Quem não vê o custo não consegue apagar nem trocar o custo sem querer.
      const costCents = b.costCents === undefined || !can(req.user!.role, 'financeiro:ver') ? before.costCents : b.costCents;
      await tx.product.update({
        where: { id },
        data: { name: b.name, category: b.category, unit: b.unit, description: (b.description ?? '').trim() || null, priceCents, costCents, leadDays: b.leadDays, active: b.active ?? before.active },
      });
      // Pedidos antigos continuam com o preço da época (o preço fica gravado em cada item).
      if (priceCents !== before.priceCents) await tx.productPriceChange.create({ data: { productId: id, userName: req.user!.name, fromCents: before.priceCents, toCents: priceCents } });
      await audit(tx, req, b.active === false && before.active ? 'produto_desativado' : b.active === true && !before.active ? 'produto_reativado' : 'produto_alterado', 'product', id,
        { nome: before.name, preco: before.priceCents, custo: before.costCents, ativo: before.active },
        { nome: b.name, preco: priceCents, custo: costCents, ativo: b.active ?? before.active });
      return out(await tx.product.findUniqueOrThrow({ where: { id }, include: withExtras }), req.user!.role);
    });
  });

  app.delete('/api/products/:id', { preHandler: requirePermission('produtos:editar') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid({ message: 'Produto não encontrado.' }) }).parse(req.params);
    return prisma.$transaction(async (tx) => {
      const p = await tx.product.findUnique({ where: { id }, include: { _count: { select: { items: true } } } });
      if (!p) throw notFound('Produto');
      const n = p._count.items;
      if (n > 0) throw new AppError(409, `Este produto está em ${n} ${n === 1 ? 'pedido' : 'pedidos'}. Desative em vez de apagar: ele some dos pedidos novos e os antigos continuam iguais.`);
      await tx.product.delete({ where: { id } });
      await audit(tx, req, 'produto_apagado', 'product', id, { nome: p.name, preco: p.priceCents }, undefined);
      return { ok: true };
    });
  });
}
