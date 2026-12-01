/**
 * Backup criptografado do banco. Roda todo dia às 22h (tarefa do Windows), antes de cada atualização
 * e quando o administrador aperta "Fazer backup agora".
 * 1) pg_dump  2) criptografa (AES-256-GCM)  3) testa abrir e ler  4) copia para HD externo e Google Drive  5) apaga antigos
 * Cada tentativa (boa ou ruim) vira uma linha em backup_runs, que não pode ser alterada.
 */
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, rmSync, statSync, writeSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { env } from '../env.js';
import { prisma } from './db.js';
import { decryptFile, encryptFile } from './backupCrypt.js';
import { pgBin, pgConn, resetSchema, run } from './pgtools.js';
import { AppError } from './errors.js';

export const KEEP_DAILY = 30;
export const KEEP_MONTHLY = 12;
const LOCK_STALE_MS = 30 * 60_000;

/** Data e hora no horário de São Luís (UTC-3), para o nome do arquivo. */
export function stamp(d = new Date()) {
  const s = new Date(d.getTime() - 3 * 3600_000).toISOString();
  return `${s.slice(0, 10)}_${s.slice(11, 13)}${s.slice(14, 16)}${s.slice(17, 19)}`;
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

/** Trava por arquivo: o backup das 22h e o da tela nunca rodam ao mesmo tempo (nem em processos diferentes). */
function takeLock() {
  mkdirSync(env.BACKUP_DIR, { recursive: true });
  const lock = join(env.BACKUP_DIR, '.backup.lock');
  if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) rmSync(lock, { force: true });
  try {
    const fd = openSync(lock, 'wx');
    writeSync(fd, String(process.pid));
    closeSync(fd);
  } catch {
    throw new AppError(409, 'Já tem um backup em andamento. Aguarde terminar.');
  }
  return () => rmSync(lock, { force: true });
}

function copyTo(dir: string, src: string, name: string) {
  if (!dir) return false;
  try {
    mkdirSync(dir, { recursive: true });
    copyFileSync(src, join(dir, name));
    prune(dir);
    return true;
  } catch (e) {
    console.warn(`Aviso: não consegui copiar o backup para ${dir}:`, (e as Error).message);
    return false;
  }
}

/** Mensagem curta e sem detalhes técnicos para a tela. O detalhe completo vai para o log. */
function friendly(msg: string) {
  if (/ENOSPC|no space/i.test(msg)) return 'Pouco espaço no disco do PC servidor.';
  if (/Não consegui rodar/.test(msg)) return 'Não encontrei o PostgreSQL para copiar o banco (confira PG_BIN no .env).';
  if (/password authentication|autenticação/i.test(msg)) return 'Senha do banco errada no .env.';
  if (/Backup incompleto/.test(msg)) return 'O backup ficou incompleto e foi descartado.';
  return 'O backup não terminou. Veja o arquivo de log no PC servidor.';
}

export async function runBackup(opts: { manual?: boolean; byName?: string | null; label?: string } = {}) {
  const unlock = takeLock();
  const started = Date.now();
  // Nome com segundos e nunca repetido: um backup jamais escreve por cima de outro.
  const base = `crm_${stamp()}${opts.label ? '_' + opts.label : ''}`;
  let name = `${base}.cgbk`;
  for (let i = 2; existsSync(join(env.BACKUP_DIR, name)); i++) name = `${base}_${i}.cgbk`;
  const tmpDump = join(tmpdir(), `crm-${process.pid}-${started}.dump`);
  const tmpCheck = join(tmpdir(), `crm-${process.pid}-${started}-check.dump`);
  const dest = join(env.BACKUP_DIR, name);
  const { dbUrl, env: pgEnv } = pgConn();
  try {
    await run(pgBin('pg_dump'), ['--format=custom', '--no-owner', '--file', tmpDump, '--dbname', dbUrl], pgEnv);
    await encryptFile(tmpDump, dest, env.BACKUP_PASSWORD);
    // Teste: o backup precisa abrir com a senha e ser lido pelo pg_restore.
    await decryptFile(dest, tmpCheck, env.BACKUP_PASSWORD);
    const list = await run(pgBin('pg_restore'), ['--list', tmpCheck], pgEnv);
    if (!list.includes('TABLE DATA') || !list.includes('audit_log')) throw new Error('Backup incompleto: tabelas não encontradas.');
    const copyHd = copyTo(env.BACKUP_COPY_DIR, dest, name);
    const copyCloud = copyTo(env.BACKUP_CLOUD_DIR, dest, name);
    prune(env.BACKUP_DIR);
    const r = await prisma.backupRun.create({
      data: {
        ok: true, manual: !!opts.manual, byName: opts.byName ?? null, file: basename(dest), sizeBytes: BigInt(statSync(dest).size),
        seconds: Math.round((Date.now() - started) / 1000), copyPc: true, copyHd, copyCloud,
      },
    });
    await prisma.auditLog.create({ data: { action: 'backup_ok', entity: 'system', userName: opts.byName ?? null, after: { arquivo: r.file, manual: r.manual, hd: copyHd, nuvem: copyCloud } } });
    return r;
  } catch (e) {
    const msg = (e as Error).message;
    console.error('BACKUP FALHOU:', msg);
    if (existsSync(dest)) rmSync(dest);
    await prisma.backupRun.create({ data: { ok: false, manual: !!opts.manual, byName: opts.byName ?? null, seconds: Math.round((Date.now() - started) / 1000), error: friendly(msg) } }).catch(() => {});
    await prisma.auditLog.create({ data: { action: 'backup_falhou', entity: 'system', userName: opts.byName ?? null, after: { erro: friendly(msg) } } }).catch(() => {});
    throw new AppError(500, `O backup falhou: ${friendly(msg)}`);
  } finally {
    for (const f of [tmpDump, tmpCheck]) if (existsSync(f)) rmSync(f);
    unlock();
  }
}

export interface VerifyResult { at: string; ok: boolean; file: string; minutes: number; counts: { clientes: number; pedidos: number; lancamentos: number; auditoria: number }; erro?: string }

/** Banco separado só para o teste semanal (nunca o banco de verdade). */
export function verifyDbUrl() {
  if (env.VERIFY_DATABASE_URL) return env.VERIFY_DATABASE_URL;
  const u = new URL(env.DIRECT_DATABASE_URL);
  u.pathname = '/clubgraf_verificacao';
  return u.toString();
}

/**
 * Teste semanal de restauração: abre o backup mais novo num banco separado e conta o que voltou.
 * Prova que, se o PC queimar, o backup realmente funciona.
 */
export async function verifyLatestBackup(): Promise<VerifyResult> {
  const started = Date.now();
  const files = existsSync(env.BACKUP_DIR) ? readdirSync(env.BACKUP_DIR).filter((f) => f.endsWith('.cgbk')).sort().reverse() : [];
  const file = files[0];
  const target = verifyDbUrl();
  if (new URL(target).pathname === new URL(env.DIRECT_DATABASE_URL).pathname) throw new Error('O banco de teste não pode ser o banco de verdade.');
  const tmp = join(tmpdir(), `crm-verificar-${process.pid}.dump`);
  let result: VerifyResult;
  try {
    if (!file) throw new Error('Nenhum backup encontrado para testar.');
    await decryptFile(join(env.BACKUP_DIR, file), tmp, env.BACKUP_PASSWORD);
    const { dbUrl, env: pgEnv } = pgConn(target);
    await resetSchema(dbUrl, pgEnv);
    await run(pgBin('pg_restore'), ['--no-owner', '--no-privileges', '--single-transaction', '--dbname', dbUrl, tmp], pgEnv);
    const count = async (table: string) => Number((await run(pgBin('psql'), ['--no-psqlrc', '-tAc', `SELECT count(*) FROM ${table}`, '--dbname', dbUrl], pgEnv)).trim());
    const counts = { clientes: await count('customers'), pedidos: await count('orders'), lancamentos: await count('financial_entries'), auditoria: await count('audit_log') };
    // Confere com o banco de verdade: o backup não pode ter menos clientes do que havia quando foi feito (só pode ter crescido depois).
    const live = await prisma.customer.count();
    if (counts.clientes > live) throw new Error('O backup tem mais clientes do que o banco atual: confira se é o arquivo certo.');
    result = { at: new Date().toISOString(), ok: true, file, minutes: Math.max(1, Math.round((Date.now() - started) / 60000)), counts };
  } catch (e) {
    result = { at: new Date().toISOString(), ok: false, file: file ?? '-', minutes: Math.round((Date.now() - started) / 60000), counts: { clientes: 0, pedidos: 0, lancamentos: 0, auditoria: 0 }, erro: (e as Error).message };
  } finally {
    if (existsSync(tmp)) rmSync(tmp);
  }
  await prisma.setting.upsert({ where: { key: 'backup:verify' }, create: { key: 'backup:verify', value: { ...result } }, update: { value: { ...result } } });
  await prisma.auditLog.create({ data: { action: result.ok ? 'backup_testado' : 'backup_teste_falhou', entity: 'system', after: { arquivo: result.file, ...result.counts, ...(result.erro && { erro: result.erro }) } } });
  return result;
}

export async function diskSpace() {
  try {
    mkdirSync(env.BACKUP_DIR, { recursive: true });
    const s = await statfs(env.BACKUP_DIR);
    return { freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize };
  } catch {
    return null;
  }
}
