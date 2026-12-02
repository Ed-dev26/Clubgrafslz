/**
 * "Caixa na nuvem": guarda por 30 dias a página que o cliente abre pelo link (recibo, orçamento).
 * O CRM fica na rede da gráfica; só a cópia do documento vai para a nuvem, nunca o banco.
 * Sem a caixa configurada (ou sem internet), o envio fica na fila e sai depois.
 */
import { env } from '../env.js';

export type DocKind = 'r' | 'o';

export const cloudReady = () => !!(env.CLOUD_BOX_URL && env.CLOUD_BOX_KEY);
export const linkFor = (kind: DocKind, token: string) => `${env.CLOUD_BOX_URL.replace(/\/$/, '')}/${kind}/${token}`;

/** Publica o documento. Devolve false se não deu (sem caixa, sem internet ou erro): quem chamou deixa na fila. */
export async function publishDoc(kind: DocKind, token: string, expiresAt: Date, payload: unknown): Promise<boolean> {
  if (!cloudReady()) return false;
  try {
    const r = await fetch(linkFor(kind, token), {
      method: 'PUT',
      headers: { authorization: `Bearer ${env.CLOUD_BOX_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ expiresAt: expiresAt.toISOString(), payload }),
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}
