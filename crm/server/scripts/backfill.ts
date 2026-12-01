/**
 * Completa dados novos em cadastros antigos, depois de cada migração.
 * Pode rodar várias vezes: só mexe no que ainda falta.
 * - Índice de busca do telefone (fase 2): para clientes cadastrados antes da busca por WhatsApp.
 */
import { PrismaClient } from '@prisma/client';
import { env } from '../src/env.js';
import { decrypt, phoneTailIndex } from '../src/lib/crypto.js';

const prisma = new PrismaClient({ datasourceUrl: env.DIRECT_DATABASE_URL });
try {
  const pending = await prisma.customer.findMany({ where: { phoneEnc: { not: null }, phoneTailHash: null }, select: { id: true, phoneEnc: true } });
  for (const c of pending) {
    await prisma.customer.update({ where: { id: c.id }, data: { phoneTailHash: phoneTailIndex(decrypt(c.phoneEnc!)) } });
  }
  if (pending.length) console.log(`Busca por WhatsApp: ${pending.length} clientes antigos preparados.`);
} finally {
  await prisma.$disconnect();
}
