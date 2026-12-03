import type { FastifyInstance } from 'fastify';
import type { LgpdRequest } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { anonymizeCustomer } from '../lib/anonymize.js';
import { requirePermission } from '../auth.js';

const D = 86400_000;
const PRAZO_DIAS = 15; // LGPD art. 19, II: resposta completa em até 15 dias.
const ANOS_GUARDA = 5; // Documentos fiscais: 5 anos.
const TIPOS = ['ACESSO', 'CORRECAO', 'EXCLUSAO', 'REVOGAR_CONSENTIMENTO', 'INFORMACAO'] as const;
const CANAIS = ['WHATSAPP', 'BALCAO', 'EMAIL', 'TELEFONE'] as const;

const protocolo = (r: LgpdRequest) => `LGPD-${r.abertoEm.getFullYear()}-${String(r.number).padStart(4, '0')}`;
const view = (r: LgpdRequest) => ({
  id: r.id, protocolo: protocolo(r), customerId: r.customerId, titular: r.titular, tipo: r.tipo, canal: r.canal, detalhes: r.detalhes,
  abertoEm: r.abertoEm, prazo: r.prazo, status: r.status, resposta: r.resposta, concluidoEm: r.concluidoEm,
  por: r.porNome, concluidoPor: r.concluidoPorNome, anonimizado: r.anonimizado,
});
const cutoff = () => new Date(Date.now() - ANOS_GUARDA * 365.25 * D);
/** Cliente ativo, cadastrado há mais de 5 anos e sem pedido nos últimos 5 anos. */
const inactiveWhere = () => ({ anonymizedAt: null, createdAt: { lt: cutoff() }, orders: { none: { createdAt: { gte: cutoff() } } } });

export async function lgpdRoutes(app: FastifyInstance) {
  const guard = { preHandler: requirePermission('clientes:lgpd') };

  app.get('/api/lgpd/resumo', guard, async () => {
    const now = new Date();
    const [clientes, comConsentimento, anonimizados, inativos, abertos, vencendo, atrasados] = await Promise.all([
      prisma.customer.count({ where: { anonymizedAt: null } }),
      prisma.customer.count({ where: { anonymizedAt: null, marketingConsent: true } }),
      prisma.customer.count({ where: { anonymizedAt: { not: null } } }),
      prisma.customer.count({ where: inactiveWhere() }),
      prisma.lgpdRequest.count({ where: { status: 'ABERTO' } }),
      prisma.lgpdRequest.count({ where: { status: 'ABERTO', prazo: { gte: now, lte: new Date(now.getTime() + 3 * D) } } }),
      prisma.lgpdRequest.count({ where: { status: 'ABERTO', prazo: { lt: now } } }),
    ]);
    return { clientes, comConsentimento, anonimizados, inativos, abertos, vencendo, atrasados };
  });

  app.get('/api/lgpd/pedidos', guard, async () => {
    const rows = await prisma.lgpdRequest.findMany({ orderBy: [{ status: 'asc' }, { prazo: 'asc' }], take: 300 });
    return rows.map(view);
  });

  app.post('/api/lgpd/pedidos', guard, async (req) => {
    const b = z.object({
      tipo: z.enum(TIPOS, 'Escolha o que o cliente pediu.'),
      canal: z.enum(CANAIS, 'Escolha por onde o pedido chegou.'),
      customerId: z.string().uuid('Cliente não encontrado.').nullish(),
      titular: z.string().trim().max(120).optional().default(''),
      detalhes: z.string().trim().min(5, 'Conte em poucas palavras o que foi pedido.').max(500),
    }).parse(req.body);
    let titular = b.titular;
    if (b.customerId) {
      const c = await prisma.customer.findUnique({ where: { id: b.customerId } });
      if (!c) throw notFound('Cliente');
      if (c.anonymizedAt) throw new AppError(409, 'Este cliente já foi anonimizado.');
      titular = c.name;
    } else if (titular.length < 2) throw new AppError(400, 'Escolha o cliente ou escreva o nome de quem pediu.');
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const r = await tx.lgpdRequest.create({
        data: { tipo: b.tipo, canal: b.canal, customerId: b.customerId ?? null, titular, detalhes: b.detalhes, prazo: new Date(now.getTime() + PRAZO_DIAS * D), porNome: req.user!.name },
      });
      // Na auditoria vai o protocolo e o tipo, não o nome (se o cliente for anonimizado, o nome some de lá também).
      await audit(tx, req, 'lgpd_pedido_registrado', 'customer', b.customerId ?? null, undefined, { protocolo: protocolo(r), tipo: r.tipo, canal: r.canal });
      return view(r);
    });
  });

  app.post('/api/lgpd/pedidos/:id/concluir', guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid('Pedido não encontrado.') }).parse(req.params);
    const b = z.object({
      resposta: z.string().trim().min(10, 'Escreva o que foi feito e como o cliente foi avisado (mínimo 10 letras).').max(500),
      anonimizar: z.boolean().optional().default(false),
    }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM lgpd_requests WHERE id = ${id} FOR UPDATE`;
      const r = await tx.lgpdRequest.findUnique({ where: { id } });
      if (!r) throw notFound('Pedido');
      if (r.status !== 'ABERTO') throw new AppError(409, 'Este pedido já foi concluído. Atualize a tela.');
      let anonimizado = false;
      if (b.anonimizar && r.tipo === 'EXCLUSAO' && r.customerId) {
        anonimizado = await anonymizeCustomer(tx, req, r.customerId, `Pedido ${protocolo(r)}`);
      }
      // Retirar o consentimento é automático: o cliente sai da lista de ofertas na hora.
      if (r.tipo === 'REVOGAR_CONSENTIMENTO' && r.customerId) {
        await tx.customer.updateMany({ where: { id: r.customerId, marketingConsent: true }, data: { marketingConsent: false, consentAt: null } });
      }
      const done = await tx.lgpdRequest.update({
        where: { id },
        data: { status: 'CONCLUIDO', resposta: b.resposta, concluidoEm: new Date(), concluidoPorNome: req.user!.name, anonimizado: anonimizado || r.anonimizado },
      });
      await audit(tx, req, 'lgpd_pedido_concluido', 'customer', r.customerId, { status: 'ABERTO' }, { status: 'CONCLUIDO', protocolo: protocolo(r), tipo: r.tipo, anonimizado });
      return view(done);
    });
  });

  app.get('/api/lgpd/inativos', guard, async () => {
    const rows = await prisma.customer.findMany({
      where: inactiveWhere(), orderBy: { createdAt: 'asc' }, take: 500,
      select: { id: true, name: true, city: true, createdAt: true, _count: { select: { orders: true } }, orders: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    return rows.map((c) => ({ id: c.id, name: c.name, city: c.city ?? '-', orders: c._count.orders, lastOrderAt: c.orders[0]?.createdAt ?? c.createdAt }));
  });

  app.post('/api/lgpd/inativos/anonimizar', guard, async (req) => {
    const { ids } = z.object({ ids: z.array(z.string().uuid()).min(1, 'Escolha pelo menos um cliente.').max(500) }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      // Confere de novo dentro da transação: quem fez pedido agora há pouco não é anonimizado.
      const still = await tx.customer.findMany({ where: { id: { in: ids }, ...inactiveWhere() }, select: { id: true } });
      let n = 0;
      for (const c of still) if (await anonymizeCustomer(tx, req, c.id, `Sem pedido há mais de ${ANOS_GUARDA} anos`)) n++;
      return { anonimizados: n, ignorados: ids.length - n };
    }, { timeout: 60_000 });
  });

  app.get('/api/lgpd/encarregado', guard, async () => {
    const s = await prisma.setting.findUnique({ where: { key: 'lgpd:encarregado' } });
    return (s?.value as { nome: string; contato: string } | undefined) ?? { nome: '', contato: '' };
  });

  app.put('/api/lgpd/encarregado', guard, async (req) => {
    const b = z.object({
      nome: z.string().trim().min(2, 'Escreva o nome do responsável.').max(100),
      contato: z.string().trim().min(5, 'Escreva um e-mail ou WhatsApp para contato.').max(120),
    }).parse(req.body);
    const before = await prisma.setting.findUnique({ where: { key: 'lgpd:encarregado' } });
    await prisma.$transaction(async (tx) => {
      await tx.setting.upsert({ where: { key: 'lgpd:encarregado' }, create: { key: 'lgpd:encarregado', value: b }, update: { value: b } });
      await audit(tx, req, 'lgpd_encarregado_alterado', 'system', null, before?.value, b);
    });
    return b;
  });
}
