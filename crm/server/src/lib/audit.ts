import type { Prisma } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { prisma } from './db.js';

type Tx = Prisma.TransactionClient | typeof prisma;

// Campos que nunca vão para o log de auditoria, nem criptografados.
const HIDDEN = new Set(['passwordHash', 'documentEnc', 'phoneEnc', 'documentHash', 'tokenHash']);

function clean(obj: unknown): Prisma.InputJsonValue | undefined {
  if (obj === undefined || obj === null) return undefined;
  return JSON.parse(
    JSON.stringify(obj, (k, v) => (HIDDEN.has(k) ? '[protegido]' : typeof v === 'bigint' ? v.toString() : v)),
  );
}

/** Registra uma ação. Use dentro da mesma transação da alteração para não perder o registro. */
export async function audit(
  tx: Tx,
  req: FastifyRequest | null,
  action: string,
  entity: string,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
) {
  await tx.auditLog.create({
    data: {
      userId: req?.user?.id ?? null,
      userName: req?.user?.name ?? null,
      action,
      entity,
      entityId,
      before: clean(before),
      after: clean(after),
      ip: req?.ip ?? null,
    },
  });
}
