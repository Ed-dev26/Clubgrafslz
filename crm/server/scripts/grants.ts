/**
 * Dá ao usuário do sistema (clubgraf_app) só as permissões necessárias.
 * Ele NÃO pode: apagar ou alterar a auditoria, apagar lançamentos, apagar clientes, mudar tabelas.
 * Roda automaticamente depois de cada migração.
 */
import { PrismaClient } from '@prisma/client';
import { env } from '../src/env.js';

const prisma = new PrismaClient({ datasourceUrl: env.DIRECT_DATABASE_URL });
const app = new URL(env.DATABASE_URL).username;
const owner = new URL(env.DIRECT_DATABASE_URL).username;

if (app === owner) {
  console.log(`Aviso: DATABASE_URL e DIRECT_DATABASE_URL usam o mesmo usuário (${app}). Ok para desenvolvimento; em produção use usuários separados.`);
} else {
  const q = (s: string) => prisma.$executeRawUnsafe(s);
  const role = `"${app.replace(/"/g, '')}"`;
  await q(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
  await q(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await q(`GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO ${role}`);
  await q(`REVOKE UPDATE ON audit_log, order_events, backup_runs, product_price_changes, receipts, quote_versions, sales_follow_ups FROM ${role}`);
  // LGPD: o sistema só consegue apagar dados pessoais da auditoria por esta função (ver migração backup_lgpd).
  await q(`GRANT EXECUTE ON FUNCTION lgpd_redigir_auditoria(text) TO ${role}`);
  // Produto só é apagado se nunca entrou em pedido (a chave estrangeira impede o resto).
  await q(`GRANT DELETE ON sessions, order_items, products, product_price_changes TO ${role}`);
  await q(`REVOKE ALL ON _prisma_migrations FROM ${role}`);
  await q(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
  console.log(`Permissões aplicadas para ${app}.`);
}
await prisma.$disconnect();
