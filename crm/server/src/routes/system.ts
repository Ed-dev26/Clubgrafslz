import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/db.js';
import { env } from '../env.js';
import { requirePermission } from '../auth.js';
import { diskSpace, KEEP_DAILY, KEEP_MONTHLY, runBackup } from '../lib/backup.js';
import type { BackupRun } from '@prisma/client';

const H = 3600_000;
const view = (r: BackupRun) => ({
  id: r.id, at: r.at, ok: r.ok, manual: r.manual, by: r.byName, sizeBytes: r.sizeBytes === null ? null : Number(r.sizeBytes), seconds: r.seconds,
  copies: { pc: r.copyPc, hd: r.copyHd, nuvem: r.copyCloud }, error: r.error,
});

/** Próximo backup automático: hoje às 22h (São Luís, UTC-3) ou amanhã, se já passou. */
function nextAt(now = Date.now()) {
  const local = new Date(now - 3 * H);
  const t = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 22 + 3);
  return new Date(t > now ? t : t + 24 * H);
}

export async function systemRoutes(app: FastifyInstance) {
  const guard = { preHandler: requirePermission('sistema:backup') };

  app.get('/api/system/backup', guard, async () => {
    const [history, lastOk, verify, disk] = await Promise.all([
      prisma.backupRun.findMany({ orderBy: { at: 'desc' }, take: 14 }),
      prisma.backupRun.findFirst({ where: { ok: true }, orderBy: { at: 'desc' } }),
      prisma.setting.findUnique({ where: { key: 'backup:verify' } }),
      diskSpace(),
    ]);
    const last = history[0] ?? null;
    const ageH = lastOk ? (Date.now() - lastOk.at.getTime()) / H : null;
    const status = !lastOk ? 'nunca' : last && !last.ok ? 'falhou' : ageH! > 30 ? 'atrasado' : 'ok';
    return {
      status, last: last && view(last), lastOk: lastOk && view(lastOk), nextAt: nextAt(), history: history.map(view),
      verify: verify?.value ?? null, disk, keep: { daily: KEEP_DAILY, monthly: KEEP_MONTHLY },
      configured: { hd: !!env.BACKUP_COPY_DIR, nuvem: !!env.BACKUP_CLOUD_DIR },
    };
  });

  // "Fazer backup agora": mesmo processo das 22h. A trava impede dois backups ao mesmo tempo.
  app.post('/api/system/backup', { ...guard, config: { rateLimit: { max: 6, timeWindow: '10 minutes' } } }, async (req) =>
    view(await runBackup({ manual: true, byName: req.user!.name })));
}
