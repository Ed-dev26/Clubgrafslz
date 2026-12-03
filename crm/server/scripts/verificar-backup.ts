/**
 * Teste semanal de restauração (tarefa do Windows, domingo 23h): abre o backup mais novo
 * num banco separado (clubgraf_verificacao) e confere se clientes, pedidos e lançamentos voltaram.
 */
import { prisma } from '../src/lib/db.js';
import { verifyLatestBackup } from '../src/lib/backup.js';

const r = await verifyLatestBackup();
console.log(r.ok ? `Teste ok (${r.file}): ${r.counts.clientes} clientes, ${r.counts.pedidos} pedidos, ${r.counts.lancamentos} lançamentos.` : `TESTE FALHOU: ${r.erro}`);
if (!r.ok) process.exitCode = 1;
await prisma.$disconnect();
