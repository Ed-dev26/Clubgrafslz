/**
 * Restaura um backup. ATENÇÃO: substitui os dados atuais pelos do backup.
 * Uso: npm run restore -- "C:/ClubGrafCRM/backups/crm_2026-11-29_2200.cgbk" --confirmar
 * Antes de restaurar, faz um backup do estado atual (para poder voltar).
 */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { env } from '../src/env.js';
import { prisma } from '../src/lib/db.js';
import { decryptFile } from './_crypt.js';
import { pgBin, pgConn, run } from './_pg.js';
import { runBackup } from './backup.js';

const file = process.argv[2];
if (!file || !existsSync(file) || !process.argv.includes('--confirmar')) {
  console.error('Uso: npm run restore -- "<arquivo .cgbk>" --confirmar');
  console.error('Pare o CRM antes (tarefa "ClubGraf CRM") para ninguém usar durante a restauração.');
  process.exit(1);
}

const tmp = join(tmpdir(), `crm-restore-${process.pid}.dump`);
try {
  console.log('1/3 Fazendo backup do estado atual antes de restaurar...');
  await runBackup('antes-de-restaurar');
  console.log('2/3 Abrindo o backup...');
  await decryptFile(file, tmp, env.BACKUP_PASSWORD);
  console.log('3/3 Restaurando...');
  const { dbUrl, env: pgEnv } = pgConn();
  await run(pgBin('pg_restore'), ['--clean', '--if-exists', '--no-owner', '--single-transaction', '--dbname', dbUrl, tmp], pgEnv);
  console.log('Restauração concluída. Rode "npm run db:grants" e inicie o CRM de novo.');
} catch (e) {
  console.error('RESTAURAÇÃO FALHOU (o banco continua como estava):', (e as Error).message);
  process.exitCode = 1;
} finally {
  if (existsSync(tmp)) rmSync(tmp);
  await prisma.$disconnect();
}
