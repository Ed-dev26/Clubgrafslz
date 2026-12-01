import { createHmac, timingSafeEqual } from 'node:crypto';

const GRAPH = 'https://graph.facebook.com/v21.0';

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

async function graphPost(body: unknown): Promise<void> {
  try {
    const res = await fetch(`${GRAPH}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error('WhatsApp API erro', res.status, await res.text());
  } catch (err) {
    console.error('WhatsApp API inacessível:', (err as Error).message); // nunca derruba o servidor
  }
}

export const sendText = (to: string, text: string) =>
  graphPost({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text, preview_url: false } });

/** Marca como lida e mostra "digitando…" enquanto o bot pensa. */
export const markReadTyping = (messageId: string) =>
  graphPost({ messaging_product: 'whatsapp', status: 'read', message_id: messageId, typing_indicator: { type: 'text' } });

/** Valida o header X-Hub-Signature-256 contra o corpo bruto. */
export function validSignature(rawBody: Buffer, header: string | undefined): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', env('WHATSAPP_APP_SECRET')).update(rawBody).digest();
  const got = Buffer.from(header.slice(7), 'hex');
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export type IncomingMessage = { id: string; from: string; name?: string; type: string; text?: string };

/** Extrai as mensagens recebidas do payload do webhook. */
export function parseWebhook(payload: any): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const names = new Map<string, string>((value.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
      for (const m of value.messages ?? []) {
        const text = m.type === 'text' ? m.text?.body
          : m.type === 'interactive' ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title)
          : undefined;
        out.push({ id: m.id, from: m.from, name: names.get(m.from), type: m.type, text });
      }
    }
  }
  return out;
}
