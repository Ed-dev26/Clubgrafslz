/**
 * Backup criptografado do banco. Roda todo dia às 22h (tarefa agendada do Windows) e antes de cada atualização.
 * 1) pg_dump  2) criptografa (AES-256-GCM)  3) testa abrir e ler o backup  4) copia para a 2ª pasta  5) apaga antigos
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { env } from '../src/env.js';
import { prisma } from '../src/lib/db.js';
import { encryptFile, decryptFile } from './_crypt.js';
import { pgBin, pgConn, run } from './_pg.js';

const KEEP_DAILY = 30;
const KEEP_MONTHLY = 12;

function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Mantém os últimos 30 backups e o primeiro de cada mês dos últimos 12 meses. */
export function prune(dir: string) {
  const files = readdirSync(dir).filter((f) => /^crm_\d{4}-\d{2}-\d{2}_\d{4}.*\.cgbk$/.test(f)).sort().reverse();
  const keep = new Set(files.slice(0, KEEP_DAILY));
  const months = new Map<string, string>();
  for (const f of [...files].reverse()) { const m = f.slice(4, 11); if (!months.has(m)) months.set(m, f); }
  [...months.values()].sort().reverse().slice(0, KEEP_MONTHLY).forEach((f) => keep.add(f));
  for (const f of files) if (!keep.has(f)) rmSync(join(dir, f));
}

export async function runBackup(label = '') {
  mkdirSync(env.BACKUP_DIR, { recursive: true });
  const name = `crm_${stamp()}${label ? '_' + label : ''}.cgbk`;
  const tmpDump = join(tmpdir(), `crm-${process.pid}.dump`);
  const tmpCheck = join(tmpdir(), `crm-${process.pid}-check.dump`);
  const dest = join(env.BACKUP_DIR, name);
  const { dbUrl, env: pgEnv } = pgConn();
  try {
    await run(pgBin('pg_dump'), ['--format=custom', '--no-owner', '--file', tmpDump, '--dbname', dbUrl], pgEnv);
    await encryptFile(tmpDump, dest, env.BACKUP_PASSWORD);
    // Teste: o backup precisa abrir com a senha e ser lido pelo pg_restore.
    await decryptFile(dest, tmpCheck, env.BACKUP_PASSWORD);
    const list = await run(pgBin('pg_restore'), ['--list', tmpCheck], pgEnv);
    if (!list.includes('TABLE DATA') || !list.includes('audit_log')) throw new Error('Backup incompleto: tabelas não encontradas.');
    let copied = false;
    if (env.BACKUP_COPY_DIR) {
      try {
        mkdirSync(env.BACKUP_COPY_DIR, { recursive: true });
        copyFileSync(dest, join(env.BACKUP_COPY_DIR, name));
        prune(env.BACKUP_COPY_DIR);
        copied = true;
      } catch (e) {
        console.warn('Aviso: não consegui copiar para BACKUP_COPY_DIR (HD externo desconectado?):', (e as Error).message);
      }
    }
    prune(env.BACKUP_DIR);
    const info = { at: new Date().toISOString(), ok: true, file: basename(dest), sizeBytes: statSync(dest).size, copied, verified: true };
    await prisma.setting.upsert({ where: { key: 'backup:last' }, create: { key: 'backup:last', value: info }, update: { value: info } });
    await prisma.auditLog.create({ data: { action: 'backup_ok', entity: 'system', after: info } });
    console.log(`Backup ok: ${dest}${copied ? ' (+ cópia)' : ''}`);
    return dest;
  } catch (e) {
    const msg = (e as Error).message;
    await prisma.auditLog.create({ data: { action: 'backup_falhou', entity: 'system', after: { erro: msg } } }).catch(() => {});
    await prisma.setting
      .upsert({ where: { key: 'backup:failed' }, create: { key: 'backup:failed', value: { at: new Date().toISOString(), erro: msg } }, update: { value: { at: new Date().toISOString(), erro: msg } } })
      .catch(() => {});
    if (existsSync(dest)) rmSync(dest);
    throw e;
  } finally {
    for (const f of [tmpDump, tmpCheck]) if (existsSync(f)) rmSync(f);
  }
}

if (process.argv[1] && basename(process.argv[1]).startsWith('backup')) {
  runBackup(process.argv[2] ?? '')
    .then(() => prisma.$disconnect())
    .catch(async (e) => {
      console.error('BACKUP FALHOU:', e.message);
      await prisma.$disconnect();
      process.exit(1);
    });
}
