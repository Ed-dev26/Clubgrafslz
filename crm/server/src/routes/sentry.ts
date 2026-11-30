// Ponte do Sentry para as telas do CRM.
// As telas não falam direto com a internet (segurança): mandam o erro para o servidor, que repassa ao sentry.io.
// Só repassa para o DSN configurado em SENTRY_DSN_WEB (não vira um proxy aberto).
import type { FastifyInstance } from 'fastify';
import { env } from '../env.js';

function destino(dsn: string) {
  try {
    const u = new URL(dsn);
    const projeto = u.pathname.replace(/^\//, '');
    if (u.protocol !== 'https:' || !/^\d+$/.test(projeto)) return null;
    return `https://${u.host}/api/${projeto}/envelope/`;
  } catch {
    return null;
  }
}

export async function sentryRoutes(app: FastifyInstance) {
  const dsnWeb = env.SENTRY_DSN_WEB;
  const url = dsnWeb ? destino(dsnWeb) : null;

  // O navegador manda o envelope sem tipo definido: aceita como texto só nestas rotas.
  app.addContentTypeParser('*', { parseAs: 'string', bodyLimit: 500_000 }, (_req, body, done) => done(null, body));

  app.get('/api/monitoramento', async () => ({ dsn: url ? dsnWeb : '' }));

  app.post('/api/monitoramento/envio', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!url) return reply.status(204).send();
    const corpo = typeof req.body === 'string' ? req.body : '';
    let cabecalho: { dsn?: string };
    try {
      cabecalho = JSON.parse(corpo.slice(0, corpo.indexOf('\n')));
    } catch {
      return reply.status(400).send({ erro: 'Envio inválido.' });
    }
    if (cabecalho.dsn !== dsnWeb) return reply.status(400).send({ erro: 'Envio inválido.' });
    try {
      const r = await fetch(url, { method: 'POST', body: corpo, headers: { 'content-type': 'application/x-sentry-envelope' }, signal: AbortSignal.timeout(5000) });
      return reply.status(r.ok ? 200 : 502).send({});
    } catch {
      // Sem internet no PC servidor: o erro é descartado e o CRM segue normal.
      return reply.status(202).send({});
    }
  });
}
