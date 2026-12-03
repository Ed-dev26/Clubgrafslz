import type { FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { audit } from './audit.js';

type Tx = Prisma.TransactionClient;

/**
 * LGPD: anonimiza um cliente (pedido de exclusão ou cadastro parado há mais de 5 anos).
 * Pedidos e lançamentos continuam (exigência fiscal), mas sem nome nem contato.
 * Também apaga o nome e os contatos dele dos registros antigos da auditoria e dos pedidos LGPD,
 * pela função protegida lgpd_redigir_auditoria (o sistema não consegue alterar a auditoria de outro jeito).
 * Devolve false se o cliente já estava anonimizado.
 */
export async function anonymizeCustomer(tx: Tx, req: FastifyRequest | null, id: string, motivo: string) {
  await tx.$queryRaw`SELECT id FROM customers WHERE id = ${id} FOR UPDATE`;
  const before = await tx.customer.findUnique({ where: { id }, select: { anonymizedAt: true } });
  if (!before || before.anonymizedAt) return false;
  const name = `Cliente anonimizado ${id.slice(0, 8)}`;
  await tx.customer.update({
    where: { id },
    data: {
      name, documentEnc: null, documentHash: null, documentLast4: null, phoneEnc: null, phoneLast4: null, phoneTailHash: null,
      email: null, city: null, marketingConsent: false, consentAt: null, anonymizedAt: new Date(),
    },
  });
  await tx.lgpdRequest.updateMany({ where: { customerId: id }, data: { titular: name } });
  // Orçamentos e recibos dele que ainda estão na caixa na nuvem: entram na lista para apagar já.
  const now = new Date();
  const [qv, rc, cf] = await Promise.all([
    tx.quoteVersion.findMany({ where: { order: { customerId: id }, expiresAt: { gt: now } }, select: { token: true } }),
    tx.receipt.findMany({ where: { order: { customerId: id }, expiresAt: { gt: now } }, select: { token: true } }),
    tx.orderConfirmation.findMany({ where: { order: { customerId: id }, expiresAt: { gt: now } }, select: { token: true } }),
  ]);
  const keys = [...qv.map((v) => `o/${v.token}`), ...rc.map((r) => `r/${r.token}`), ...cf.map((k) => `c/${k.token}`)];
  // Quem retirou o pedido no lugar do cliente também sai (nome e CPF mascarado).
  await tx.orderDelivery.updateMany({ where: { order: { customerId: id } }, data: { receiverName: null, receiverDoc: null } });
  // Pacote Vendas: o texto livre do motivo de perda pode citar a pessoa; o motivo escolhido (Preço, Prazo...) fica.
  await tx.salesLead.updateMany({ where: { order: { customerId: id } }, data: { lostNote: null } });
  if (keys.length) await tx.cloudPurge.createMany({ data: keys.map((key) => ({ key })), skipDuplicates: true });
  const [{ n }] = await tx.$queryRaw<{ n: number }[]>`SELECT lgpd_redigir_auditoria(${id}) AS n`;
  // O novo registro não guarda o nome antigo: só o motivo e quantos registros antigos foram limpos.
  await audit(tx, req, 'lgpd_anonimizacao', 'customer', id, undefined, { motivo, registrosLimpos: n });
  return true;
}
