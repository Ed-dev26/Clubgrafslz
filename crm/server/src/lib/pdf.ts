/**
 * PDF do orçamento e do recibo, feito pelo Microsoft Edge que já vem no Windows (modo invisível).
 * Nada para instalar e nada sai da rede da gráfica. Em Linux (testes), usa o Chromium.
 * Um PDF por vez, com tempo limite: se o navegador travar, dá erro claro e o resto do CRM segue.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { env } from '../env.js';
import { AppError } from './errors.js';

function candidates(): string[] {
  const list = [env.PDF_BROWSER];
  if (process.platform === 'win32') {
    for (const base of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (base) list.push(join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    }
  } else {
    try {
      for (const d of readdirSync('/opt/pw-browsers')) if (d.startsWith('chromium-')) list.push(`/opt/pw-browsers/${d}/chrome-linux64/chrome`, `/opt/pw-browsers/${d}/chrome-linux/chrome`);
    } catch { /* sem a pasta */ }
    list.push('/usr/bin/microsoft-edge', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome');
  }
  return list.filter((p): p is string => !!p);
}

export function findBrowser(): string | null {
  return candidates().find((p) => existsSync(p)) ?? null;
}

let queue: Promise<unknown> = Promise.resolve();

/** Gera o PDF (A4, sem cabeçalho/rodapé do navegador) a partir do HTML do documento. */
export function htmlToPdf(html: string, timeoutMs = env.PDF_TIMEOUT_MS): Promise<Buffer> {
  const run = queue.then(() => render(html, timeoutMs));
  queue = run.catch(() => undefined);
  return run;
}

async function render(html: string, timeoutMs: number): Promise<Buffer> {
  const browser = findBrowser();
  if (!browser) throw new AppError(503, 'Não achei o Microsoft Edge neste computador para gerar o PDF. Use "Imprimir" e escolha "Salvar como PDF".');
  const dir = await mkdtemp(join(tmpdir(), 'clubgraf-pdf-'));
  try {
    const src = join(dir, 'doc.html');
    const out = join(dir, 'doc.pdf');
    await writeFile(src, html, 'utf8');
    const args = [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000',
      // Perfil separado: não mexe no Edge que a equipe usa.
      `--user-data-dir=${join(dir, 'perfil')}`,
      '--no-pdf-header-footer', `--print-to-pdf=${out}`,
      // Linux só roda nos testes (CI bloqueia o sandbox do Chrome); o HTML é sempre nosso, nunca de fora.
      ...(process.platform !== 'win32' ? ['--no-sandbox'] : []),
      pathToFileURL(src).href,
    ];
    await new Promise<void>((ok, fail) => {
      const p = spawn(browser, args, { stdio: 'ignore', windowsHide: true });
      const timer = setTimeout(() => { p.kill('SIGKILL'); fail(new AppError(504, 'O PDF demorou demais para ficar pronto. Tente de novo.')); }, timeoutMs);
      p.on('error', (e) => { clearTimeout(timer); fail(e); });
      p.on('exit', () => { clearTimeout(timer); ok(); });
    });
    const pdf = await readFile(out).catch(() => null);
    if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') throw new AppError(500, 'Não consegui gerar o PDF. Use "Imprimir" e escolha "Salvar como PDF".');
    return pdf;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
