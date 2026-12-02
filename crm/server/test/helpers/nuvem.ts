/** Caixa na nuvem de mentira para os testes: o código real do Worker (crm/nuvem) com um R2 em memória. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { handle, type Bucket } from '../../../nuvem/src/caixa.js';

export function memBucket() {
  const store = new Map<string, { body: Uint8Array; meta: Record<string, string> }>();
  const enc = new TextEncoder();
  const obj = (v: { body: Uint8Array; meta: Record<string, string> }) => ({
    customMetadata: v.meta,
    text: async () => new TextDecoder().decode(v.body),
    arrayBuffer: async () => v.body.buffer.slice(v.body.byteOffset, v.body.byteOffset + v.body.byteLength) as ArrayBuffer,
  });
  const bucket: Bucket = {
    get: async (k) => (store.has(k) ? obj(store.get(k)!) : null),
    head: async (k) => (store.has(k) ? { customMetadata: store.get(k)!.meta } : null),
    put: async (k, v, o) => { store.set(k, { body: typeof v === 'string' ? enc.encode(v) : v instanceof Uint8Array ? v : new Uint8Array(v), meta: o?.customMetadata ?? {} }); },
    delete: async (keys) => { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); },
    list: async () => ({ objects: [...store.entries()].map(([key, v]) => ({ key, customMetadata: v.meta })), truncated: false }),
  };
  return { bucket, store };
}

export async function startFakeCloud(chave: string) {
  const { bucket, store } = memBucket();
  const env = { CAIXA: bucket, CHAVE: chave };
  let calls = 0;
  const srv = createServer(async (req, res) => {
    calls++;
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const r = await handle(new Request(`http://x${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: ['GET', 'HEAD'].includes(req.method!) ? undefined : Buffer.concat(chunks) }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, store, calls: () => calls, close: () => new Promise<void>((ok) => srv.close(() => ok())) };
}
