/**
 * Caixa na nuvem (crm/nuvem): só o CRM grava, o cliente só lê o próprio link, "abriu" é registrado,
 * link vencido some e a limpeza diária apaga o que passou de 30 dias.
 */
import { describe, expect, it } from 'vitest';
import { cleanup, handle } from '../../nuvem/src/caixa.js';
import { memBucket } from './helpers/nuvem.js';

const DAY = 86400000;
const KEY = 'chave-de-teste-bem-longa';
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';
const pdf = Buffer.from('%PDF-1.7 teste').toString('base64');
const now = Date.parse('2026-12-02T12:00:00Z');

function setup() {
  const m = memBucket();
  const env = { CAIXA: m.bucket, CHAVE: KEY };
  const call = (method: string, path: string, body?: object, auth: string | null = KEY, at = now) =>
    handle(new Request(`https://caixa.test${path}`, { method, headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, at);
  const put = (extra: object = {}, auth: string | null = KEY) => call('PUT', `/o/${TOKEN}`, { expiresAt: new Date(now + 30 * DAY).toISOString(), page: '<p>Olá, Ana</p>', pdf, fileName: 'Orcamento 12.pdf', ...extra }, auth);
  return { ...m, env, call, put };
}

describe('caixa na nuvem', () => {
  it('só grava com a chave certa', async () => {
    const t = setup();
    expect((await t.put({}, null)).status).toBe(401);
    expect((await t.put({}, 'chave-errada-bem-longa--')).status).toBe(401);
    expect((await t.put()).status).toBe(201);
    expect(t.store.has(`o/${TOKEN}/page.html`)).toBe(true);
  });

  it('recusa dados ruins: PDF falso, validade acima de 31 dias, link inventado', async () => {
    const t = setup();
    expect((await t.put({ pdf: Buffer.from('<script>').toString('base64') })).status).toBe(400);
    expect((await t.put({ expiresAt: new Date(now + 40 * DAY).toISOString() })).status).toBe(400);
    expect((await t.call('PUT', '/o/curto', { page: 'x' })).status).toBe(404);
    expect((await t.call('GET', '/x/../../etc/passwd')).status).toBe(404);
  });

  it('cliente abre a página (segura, fora do Google) e o PDF; "abriu" fica registrado uma vez', async () => {
    const t = setup();
    await t.put();
    const r = await t.call('GET', `/o/${TOKEN}`, undefined, null);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('Olá, Ana');
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(r.headers.get('x-robots-tag')).toContain('noindex');
    const p = await t.call('GET', `/o/${TOKEN}/pdf`, undefined, null);
    expect(p.headers.get('content-type')).toBe('application/pdf');
    expect(p.headers.get('content-disposition')).toContain('Orcamento-12.pdf');
    await t.call('GET', `/o/${TOKEN}`, undefined, null, now + DAY);
    const o = await t.call('POST', '/api/opened', { keys: [`o/${TOKEN}`, 'r/naoexisteeeeeeeeeeeee'] });
    expect(await o.json()).toEqual({ [`o/${TOKEN}`]: new Date(now).toISOString() });
    expect((await t.call('POST', '/api/opened', { keys: [] }, null)).status).toBe(401);
  });

  it('link que não existe e link vencido mostram página própria; vencido é apagado', async () => {
    const t = setup();
    const nf = await t.call('GET', '/r/NaoExisteNaoExiste12', undefined, null);
    expect(nf.status).toBe(404);
    expect(await nf.text()).toContain('Link não encontrado');
    await t.put();
    const ex = await t.call('GET', `/o/${TOKEN}`, undefined, null, now + 31 * DAY);
    expect(ex.status).toBe(410);
    expect(await ex.text()).toContain('Este link venceu');
    expect(t.store.size).toBe(0);
  });

  it('LGPD: o CRM apaga um link na hora (só com a chave)', async () => {
    const t = setup();
    await t.put();
    expect((await t.call('DELETE', `/o/${TOKEN}`, undefined, null)).status).toBe(401);
    expect((await t.call('DELETE', `/o/${TOKEN}`)).status).toBe(200);
    expect(t.store.size).toBe(0);
  });

  it('limpeza diária apaga só o que venceu', async () => {
    const t = setup();
    await t.put();
    await t.call('PUT', `/r/${TOKEN}`, { expiresAt: new Date(now + 2 * DAY).toISOString(), page: 'r', pdf });
    expect(await cleanup(t.env, now + 10 * DAY)).toBe(2);
    expect([...t.store.keys()].every((k) => k.startsWith('o/'))).toBe(true);
  });
});
