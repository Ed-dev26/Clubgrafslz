/**
 * "Caixa na nuvem" (Cloudflare R2 + Worker, ver crm/nuvem): guarda por 30 dias a página e o PDF que o
 * cliente abre pelo link (orçamento, recibo, pedido confirmado). O CRM fica na rede da gráfica; só a cópia do documento
 * vai para a nuvem, nunca o banco. Sem a caixa configurada (ou sem internet), o envio fica na fila.
 */
import { env } from '../env.js';

export type DocKind = 'r' | 'o' | 'c';

export const cloudReady = () => !!(env.CLOUD_BOX_URL && env.CLOUD_BOX_KEY);
const base = () => env.CLOUD_BOX_URL.replace(/\/$/, '');
export const linkFor = (kind: DocKind, token: string) => `${base()}/${kind}/${token}`;
const auth = () => ({ authorization: `Bearer ${env.CLOUD_BOX_KEY}` });

/** Publica página + PDF. Devolve false se não deu (sem caixa, sem internet ou erro): quem chamou deixa na fila. */
export async function publishDoc(kind: DocKind, token: string, expiresAt: Date, doc: { page: string; pdf: Buffer; fileName: string }): Promise<boolean> {
  if (!cloudReady()) return false;
  try {
    const r = await fetch(linkFor(kind, token), {
      method: 'PUT',
      headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({ expiresAt: expiresAt.toISOString(), page: doc.page, pdf: doc.pdf.toString('base64'), fileName: doc.fileName }),
      signal: AbortSignal.timeout(15_000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Quando o cliente abriu cada link (só os que já abriram). Sem internet = vazio. */
export async function fetchOpened(tokens: { kind: DocKind; token: string }[]): Promise<Record<string, string>> {
  if (!cloudReady() || !tokens.length) return {};
  try {
    const r = await fetch(`${base()}/api/opened`, {
      method: 'POST', headers: { ...auth(), 'content-type': 'application/json' },
      body: JSON.stringify({ keys: tokens.map((t) => `${t.kind}/${t.token}`) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return {};
    const j = (await r.json()) as Record<string, string>;
    // Volta "o/abc" -> data; o CRM usa só o token.
    return Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'string' && !Number.isNaN(Date.parse(v))).map(([k, v]) => [k.split('/')[1]!, v]));
  } catch {
    return {};
  }
}

/** Apaga um link da caixa (LGPD). true = apagado (ou já não existia). */
export async function deleteDoc(key: string): Promise<boolean> {
  if (!cloudReady()) return false;
  try {
    const r = await fetch(`${base()}/${key}`, { method: 'DELETE', headers: auth(), signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch {
    return false;
  }
}
