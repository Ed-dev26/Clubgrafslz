/**
 * Backup pela tarefa agendada do Windows (todo dia 22h) e antes das atualizações.
 * Uso: npm run backup            (ou: npm run backup -- antes-de-atualizar)
 */
import { prisma } from '../src/lib/db.js';
import { runBackup } from '../src/lib/backup.js';

try {
  const r = await runBackup({ label: process.argv[2] ?? '' });
  console.log(`Backup ok: ${r.file}${r.copyHd ? ' + HD externo' : ''}${r.copyCloud ? ' + Google Drive' : ''}`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
