/**
 * Restaura um backup. ATENÇÃO: substitui os dados atuais pelos do backup.
 * Uso: npm run restore -- "C:/ClubGrafCRM/backups/crm_2026-11-29_2200.cgbk" --confirmar
 * (No Windows, use o atalho "Restaurar backup" na pasta C:\ClubGrafCRM, que para o CRM, restaura e liga de novo.)
 *
 * Passos: 1) backup de segurança do estado atual  2) abre e confere o arquivo escolhido
 * 3) esvazia o banco e restaura  4) se der errado, volta o backup de segurança
 * 5) atualiza o banco para a versão atual do CRM (migrações e permissões).
 */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { env } from '../src/env.js';
import { prisma } from '../src/lib/db.js';
import { decryptFile } from '../src/lib/backupCrypt.js';
import { pgBin, pgConn, resetSchema, run } from '../src/lib/pgtools.js';
import { runBackup } from '../src/lib/backup.js';

const file = process.argv[2];
if (!file || !existsSync(file) || !process.argv.includes('--confirmar')) {
  console.error('Uso: npm run restore -- "<arquivo .cgbk>" --confirmar');
  console.error('Pare o CRM antes (tarefa "ClubGraf CRM") para ninguém usar durante a restauração.');
  process.exit(1);
}

const tmp = join(tmpdir(), `crm-restore-${process.pid}.dump`);
const tmpSafe = join(tmpdir(), `crm-restore-${process.pid}-seguranca.dump`);
const { dbUrl, env: pgEnv } = pgConn();
// Backup trazido de outro PC: a senha vem do .env antigo (pendrive). Sem ela, usa a deste PC.
const filePassword = process.env.CRM_BACKUP_PASSWORD || env.BACKUP_PASSWORD;
const restoreDump = async (dump: string) => {
  await resetSchema(dbUrl, pgEnv);
  await run(pgBin('pg_restore'), ['--no-owner', '--single-transaction', '--dbname', dbUrl, dump], pgEnv);
};

let safety = '';
try {
  console.log('1/5 Fazendo backup de segurança do estado atual...');
  safety = join(env.BACKUP_DIR, (await runBackup({ label: 'antes-de-restaurar' })).file!);
  console.log('2/5 Abrindo e conferindo o backup escolhido...');
  await decryptFile(file, tmp, filePassword);
  const list = await run(pgBin('pg_restore'), ['--list', tmp], pgEnv);
  if (!list.includes('TABLE DATA') || !list.includes('customers')) throw new Error('Este arquivo não tem os dados do CRM.');
  await prisma.$disconnect();
  console.log('3/5 Restaurando...');
  try {
    await restoreDump(tmp);
  } catch (e) {
    console.error('A restauração falhou. Voltando o backup de segurança...');
    await decryptFile(safety, tmpSafe, env.BACKUP_PASSWORD);
    await restoreDump(tmpSafe);
    throw new Error(`${(e as Error).message}\nO banco voltou a ser como estava antes.`);
  }
  console.log('4/5 Atualizando o banco para esta versão do CRM...');
  const m = spawnSync('npm', ['run', 'db:migrate'], { stdio: 'inherit', shell: true, cwd: join(import.meta.dirname, '..') });
  if (m.status !== 0) throw new Error('Os dados voltaram, mas a atualização do banco falhou. Rode "npm run db:migrate" na pasta server.');
  console.log('5/5 Restauração concluída. Ligue o CRM de novo.');
} catch (e) {
  console.error('RESTAURAÇÃO FALHOU:', (e as Error).message);
  if (safety) console.error(`Backup de segurança guardado em: ${safety}`);
  process.exitCode = 1;
} finally {
  for (const f of [tmp, tmpSafe]) if (existsSync(f)) rmSync(f);
  await prisma.$disconnect();
}
