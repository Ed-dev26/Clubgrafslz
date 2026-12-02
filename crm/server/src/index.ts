import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { env, isProd } from './env.js';
import { buildApp } from './app.js';
import { prisma } from './lib/db.js';
import { iniciarSentry, encerrarSentry } from './lib/sentry.js';
import { startOutbox } from './lib/outbox.js';

iniciarSentry();

mkdirSync(env.LOG_DIR, { recursive: true });

const app = await buildApp({
  logger: {
    level: 'info',
    // Nunca grava cookies nem senhas no log.
    redact: ['req.headers.cookie', 'req.headers.authorization', 'req.body.password', 'req.body.current', 'req.body.next'],
    ...(isProd ? { file: join(env.LOG_DIR, 'crm.log') } : {}),
  },
});

// Envios na fila (sem internet) e "cliente abriu": a cada 5 minutos.
const outbox = startOutbox((m) => app.log.info(m));

const shutdown = async () => {
  clearInterval(outbox);
  await app.close();
  await prisma.$disconnect();
  await encerrarSentry();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: env.PORT, host: env.HOST });
console.log(`CRM ClubGraf rodando na porta ${env.PORT}`);
