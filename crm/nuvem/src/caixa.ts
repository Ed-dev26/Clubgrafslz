/**
 * Caixa na nuvem da ClubGraf (Cloudflare Worker + R2, plano grátis).
 * Guarda por 30 dias a página e o PDF que o cliente abre pelo link (orçamento "o", recibo "r").
 * Só o CRM (com a chave) grava; o cliente só lê o próprio link (código aleatório de 128 bits).
 * Todo dia apaga o que venceu (LGPD). Lógica separada do Cloudflare para dar para testar.
 */
import { EXPIRED_C, EXPIRED_O, EXPIRED_R, NOT_FOUND } from './pages';

/** O pedaço do R2 que a caixa usa (o teste usa uma versão em memória). */
export interface Bucket {
  get(key: string): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer>; customMetadata?: Record<string, string> } | null>;
  head(key: string): Promise<{ customMetadata?: Record<string, string> } | null>;
  put(key: string, value: string | ArrayBuffer | Uint8Array, opts?: { customMetadata?: Record<string, string>; httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
  list(opts?: { cursor?: string; include?: ('customMetadata')[] }): Promise<{ objects: { key: string; customMetadata?: Record<string, string> }[]; truncated: boolean; cursor?: string }>;
}
export interface Env { CAIXA: Bucket; CHAVE: string }

const DAY = 86400000;
const PATH = /^\/(o|r|c)\/([A-Za-z0-9_-]{16,64})(\/pdf)?$/;
const SAFE = {
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
};
const html = (body: string, status = 200) => new Response(body, { status, headers: { ...SAFE, 'content-type': 'text/html; charset=utf-8' } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Comparação em tempo constante (não dá para adivinhar a chave pelo tempo de resposta). */
function sameKey(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const authorized = (req: Request, env: Env) => sameKey(req.headers.get('authorization') ?? '', `Bearer ${env.CHAVE}`);

async function removeDoc(env: Env, base: string) {
  await env.CAIXA.delete([`${base}/page.html`, `${base}/doc.pdf`, `${base}/opened`]);
}

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/api/opened' && req.method === 'POST') {
    if (!authorized(req, env)) return json({ erro: 'não autorizado' }, 401);
    const { keys } = (await req.json().catch(() => ({}))) as { keys?: unknown };
    if (!Array.isArray(keys) || keys.length > 500) return json({ erro: 'lista inválida' }, 400);
    const out: Record<string, string> = {};
    for (const k of keys) {
      if (typeof k !== 'string' || !/^(o|r|c)\/[A-Za-z0-9_-]{16,64}$/.test(k)) continue;
      const o = await env.CAIXA.get(`${k}/opened`);
      if (o) out[k] = await o.text();
    }
    return json(out);
  }

  const m = url.pathname.match(PATH);
  if (!m) return html(NOT_FOUND, 404);
  const [, kind, token, pdf] = m as unknown as [string, 'o' | 'r' | 'c', string, string | undefined];
  const base = `${kind}/${token}`;

  if (req.method === 'PUT' && !pdf) {
    if (!authorized(req, env)) return json({ erro: 'não autorizado' }, 401);
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > 8_000_000) return json({ erro: 'documento grande demais' }, 413);
    const b = (await req.json().catch(() => null)) as { expiresAt?: string; page?: string; pdf?: string; fileName?: string } | null;
    const exp = Date.parse(b?.expiresAt ?? '');
    if (!b || typeof b.page !== 'string' || typeof b.pdf !== 'string' || !exp || exp <= now || exp > now + 31 * DAY || b.page.length > 1_000_000) return json({ erro: 'dados inválidos' }, 400);
    const bytes = Uint8Array.from(atob(b.pdf), (c) => c.charCodeAt(0));
    if (String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') return json({ erro: 'PDF inválido' }, 400);
    const fileName = (b.fileName ?? 'documento.pdf').replace(/[^\w.-]+/g, '-').slice(0, 80);
    const meta = { expiresAt: new Date(exp).toISOString() };
    await env.CAIXA.put(`${base}/page.html`, b.page, { customMetadata: meta, httpMetadata: { contentType: 'text/html; charset=utf-8' } });
    await env.CAIXA.put(`${base}/doc.pdf`, bytes, { customMetadata: { ...meta, fileName }, httpMetadata: { contentType: 'application/pdf' } });
    return json({ ok: true }, 201);
  }

  // LGPD: o CRM pede para apagar quando o cliente é anonimizado.
  if (req.method === 'DELETE' && !pdf) {
    if (!authorized(req, env)) return json({ erro: 'não autorizado' }, 401);
    await removeDoc(env, base);
    return json({ ok: true });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ erro: 'método não permitido' }, 405);
  const obj = await env.CAIXA.get(`${base}/${pdf ? 'doc.pdf' : 'page.html'}`);
  if (!obj) return html(NOT_FOUND, 404);
  const exp = Date.parse(obj.customMetadata?.expiresAt ?? '');
  if (!exp || exp <= now) {
    await removeDoc(env, base);
    return html(kind === 'o' ? EXPIRED_O : kind === 'r' ? EXPIRED_R : EXPIRED_C, 410);
  }
  if (pdf) {
    const name = obj.customMetadata?.fileName ?? 'documento.pdf';
    return new Response(await obj.arrayBuffer(), { headers: { ...SAFE, 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${name}"` } });
  }
  // Marca "cliente abriu" só na primeira vez.
  if (!(await env.CAIXA.head(`${base}/opened`))) await env.CAIXA.put(`${base}/opened`, new Date(now).toISOString(), { customMetadata: { expiresAt: new Date(exp).toISOString() } });
  return html(await obj.text());
}

/** Limpeza diária: apaga tudo que já venceu. */
export async function cleanup(env: Env, now = Date.now()): Promise<number> {
  let cursor: string | undefined;
  let removed = 0;
  do {
    const page = await env.CAIXA.list({ cursor, include: ['customMetadata'] });
    const old = page.objects.filter((o) => { const e = Date.parse(o.customMetadata?.expiresAt ?? ''); return !e || e <= now; }).map((o) => o.key);
    if (old.length) { await env.CAIXA.delete(old); removed += old.length; }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return removed;
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
  scheduled: async (_e: unknown, env: Env) => { await cleanup(env); },
};
