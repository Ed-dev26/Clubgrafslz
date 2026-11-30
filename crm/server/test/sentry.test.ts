/** Sentry: filtro de dados pessoais (LGPD) e ponte das telas. Não precisa de banco. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

const DSN_WEB = 'https://chave123@o99.ingest.sentry.io/4242';
process.env.SENTRY_DSN_WEB = DSN_WEB;
process.env.DATABASE_URL ??= 'postgresql://x:y@localhost:5432/z';
process.env.DIRECT_DATABASE_URL ??= 'postgresql://x:y@localhost:5432/z';
process.env.DATA_KEY ??= Buffer.alloc(32, 1).toString('base64');
process.env.BACKUP_PASSWORD ??= 'senha-de-teste';

const { limparEvento, limparTexto } = await import('../src/lib/sentry.js');
const { buildApp } = await import('../src/app.js');

describe('Sentry: nada de dados pessoais', () => {
  it('apaga e-mail, telefone, CPF, CNPJ e endereço do banco', () => {
    const t = limparTexto('Maria maria@gmail.com (98) 98157-2897 cpf 123.456.789-09 cnpj 55.550.929/0001-86 postgresql://u:s@h/db');
    expect(t).toBe('Maria [email] [telefone] cpf [cpf] cnpj [cnpj] [banco]');
  });

  it('remove usuário, cabeçalhos, corpo, query e o texto da consulta do Prisma', () => {
    const ev = limparEvento({
      type: undefined,
      user: { id: '1', email: 'a@b.com', ip_address: '10.0.0.5' },
      server_name: 'PC-DA-GRAFICA',
      request: { method: 'POST', url: 'http://crm/api/clientes?busca=joana', headers: { cookie: 'crm_sessao=abc' }, data: { nome: 'Joana' } },
      extra: { qualquer: 'coisa' },
      exception: { values: [{ type: 'PrismaClientValidationError', value: '\nInvalid `prisma.customer.create()` invocation:\n{ data: { name: "Joana Silva", phone: "98981572897" } }' }] },
    });
    const json = JSON.stringify(ev);
    expect(json).not.toMatch(/Joana|98981572897|crm_sessao|a@b\.com|10\.0\.0\.5|PC-DA-GRAFICA|busca=/);
    expect(ev.exception?.values?.[0].value).toBe('Invalid `prisma.customer.create()` invocation:');
    expect(ev.request).toEqual({ method: 'POST', url: 'http://crm/api/clientes' });
  });
});

describe('ponte do Sentry para as telas', () => {
  let app: FastifyInstance;
  const envios: { url: string; body: string }[] = [];
  beforeAll(async () => {
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      envios.push({ url, body: init.body });
      return new Response('{}', { status: 200 });
    });
    app = await buildApp();
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await app.close();
  });

  const envelope = (dsn: string) => `${JSON.stringify({ dsn, sent_at: new Date().toISOString() })}\n{"type":"event"}\n{"message":"oi"}`;

  it('entrega o DSN das telas', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/monitoramento' });
    expect(r.json()).toEqual({ dsn: DSN_WEB });
  });

  it('repassa ao sentry.io só o DSN configurado', async () => {
    const ok = await app.inject({ method: 'POST', url: '/api/monitoramento/envio', headers: { 'x-crm': '1', 'content-type': 'text/plain;charset=UTF-8' }, payload: envelope(DSN_WEB) });
    expect(ok.statusCode).toBe(200);
    expect(envios.at(-1)?.url).toBe('https://o99.ingest.sentry.io/api/4242/envelope/');

    const outro = await app.inject({ method: 'POST', url: '/api/monitoramento/envio', headers: { 'x-crm': '1', 'content-type': 'text/plain' }, payload: envelope('https://x@evil.example/1') });
    expect(outro.statusCode).toBe(400);
    expect(envios).toHaveLength(1);
  });

  it('exige o cabeçalho anti-CSRF', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/monitoramento/envio', headers: { 'content-type': 'text/plain' }, payload: envelope(DSN_WEB) });
    expect(r.statusCode).toBe(403);
  });
});
