import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { env } from '../env.js';

/** Separa a senha da URL para não aparecer na lista de processos. */
export function pgConn(url = env.DIRECT_DATABASE_URL) {
  const u = new URL(url);
  const password = decodeURIComponent(u.password);
  u.password = '';
  u.search = '';
  return { dbUrl: u.toString(), env: { ...process.env, PGPASSWORD: password } };
}

export function pgBin(name: 'pg_dump' | 'pg_restore' | 'psql') {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  return env.PG_BIN ? join(env.PG_BIN, exe) : exe;
}

export function run(cmd: string, args: string[], extraEnv: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { env: extraEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(new Error(`Não consegui rodar ${cmd}: ${e.message}. Confira PG_BIN no .env.`)));
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} terminou com erro ${code}: ${err.trim()}`))));
  });
}

/**
 * Esvazia o banco antes de restaurar (apaga e recria o esquema public).
 * Assim um backup antigo (de antes de uma atualização) volta inteiro, sem brigar com tabelas novas.
 */
export function resetSchema(dbUrl: string, pgEnv: NodeJS.ProcessEnv) {
  return run(pgBin('psql'), ['--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '--dbname', dbUrl, '-c',
    'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; REVOKE ALL ON SCHEMA public FROM PUBLIC;'], pgEnv);
}
