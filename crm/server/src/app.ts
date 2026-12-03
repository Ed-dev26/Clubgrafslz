import Fastify, { type FastifyServerOptions } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from './lib/errors.js';
import { isProd } from './env.js';
import { registerAuthHooks } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { customerRoutes } from './routes/customers.js';
import { orderRoutes } from './routes/orders.js';
import { productRoutes } from './routes/products.js';
import { repurchaseRoutes } from './routes/repurchase.js';
import { receiptRoutes } from './routes/receipts.js';
import { orderDocsRoutes } from './routes/orderdocs.js';
import { salesRoutes } from './routes/sales.js';
import { quoteRoutes } from './routes/quotes.js';
import { processPurges } from './lib/outbox.js';
import { financeRoutes } from './routes/finance.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { userRoutes } from './routes/users.js';
import { auditRoutes } from './routes/audit.js';
import { systemRoutes } from './routes/system.js';
import { lgpdRoutes } from './routes/lgpd.js';
import { sentryRoutes } from './routes/sentry.js';
import { registrarErro } from './lib/sentry.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({ trustProxy: '127.0.0.1', bodyLimit: 1_000_000, ...opts });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"], // o Sentry das telas passa pelo próprio servidor (/api/monitoramento)
        frameAncestors: ["'none'"],
        // Sem HTTPS (só em desenvolvimento) não forçamos https nos arquivos.
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
  });
  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  registerAuthHooks(app);

  // LGPD: depois de anonimizar um cliente, apaga já os documentos dele da caixa na nuvem (sem internet, a fila tenta depois).
  app.addHook('onResponse', async (req, reply) => {
    if (reply.statusCode === 200 && req.method === 'POST' && /\/(anonymize|anonimizar|concluir)$/.test(req.url.split('?')[0]!)) void processPurges().catch(() => undefined);
  });

  // Erros: mensagem clara para o usuário e um código para achar o detalhe no log.
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.status(400).send({ erro: first ? `${first.path.join('.') || 'dados'}: ${first.message}` : 'Dados inválidos.' });
    }
    if (err instanceof AppError) return reply.status(err.status).send({ erro: err.message, detalhes: err.details });
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return reply.status(409).send({ erro: 'Já existe um registro com esses dados.' });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.status(429).send({ erro: 'Muitas tentativas. Aguarde um minuto.' });
    if (status && status < 500) return reply.status(status).send({ erro: 'Requisição inválida.' });
    const code = 'E-' + randomBytes(3).toString('hex').toUpperCase();
    req.log.error({ err, code }, 'erro inesperado');
    registrarErro(err, code);
    return reply.status(500).send({ erro: 'Algo deu errado. Nada foi perdido. Informe este código ao suporte:', codigo: code });
  });

  await app.register(authRoutes);
  await app.register(customerRoutes);
  await app.register(orderRoutes);
  await app.register(productRoutes);
  await app.register(repurchaseRoutes);
  await app.register(receiptRoutes);
  await app.register(orderDocsRoutes);
  await app.register(salesRoutes);
  await app.register(quoteRoutes);
  await app.register(financeRoutes);
  await app.register(dashboardRoutes);
  await app.register(userRoutes);
  await app.register(auditRoutes);
  await app.register(systemRoutes);
  await app.register(lgpdRoutes);
  await app.register(sentryRoutes);

  app.get('/api/health', async () => ({ ok: true }));

  // Em produção o servidor também entrega as telas (pasta web/dist).
  const webDist = join(here, '..', '..', 'web', 'dist');
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.status(404).send({ erro: 'Rota não encontrada.' });
      return reply.sendFile('index.html');
    });
  }

  return app;
}
