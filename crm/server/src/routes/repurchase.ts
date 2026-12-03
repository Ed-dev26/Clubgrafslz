/**
 * Lembrete de recompra (Pacote 3 "Cliente volta", aprovado no protótipo).
 * Para cada cliente e produto comprado em 2 dias diferentes ou mais (pedidos entregues), calcula o
 * intervalo médio entre as compras e avisa a partir de 7 dias antes da próxima compra esperada.
 * Some depois de 60 dias de atraso, se a equipe marcou "Não oferecer mais", ou por 15 dias depois de oferecer.
 */
import type { FastifyInstance } from 'fastify';
import type { RepurchaseMark } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { decrypt } from '../lib/crypto.js';
import { requirePermission } from '../auth.js';

const DAY = 86400000;
const SHOP_NAME = 'ClubGraf';
const ymd = (d: Date | number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(d));
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY);
const addDays = (d: string, n: number) => ymd(Date.parse(d + 'T12:00:00Z') + n * DAY);
/** Fim do dia N dias depois de hoje, no horário da loja. */
const untilDate = (n: number) => new Date(Date.parse(addDays(ymd(Date.now()), n) + 'T23:59:59-03:00'));

export interface Reminder {
  key: string; interval: number; lastDate: string; nextDate: string; lateBy: number; times: number; lastQuantity: number; lastOrderNumber: number;
  customer: { id: string; name: string; hasPhone: boolean; consent: boolean };
  product: { id: string; name: string; priceCents: number | null };
  offeredAt: Date | null;
}

/** Calcula os lembretes de hoje. Só olha pedidos entregues nos últimos 3 anos. */
export async function repurchaseReminders(): Promise<Reminder[]> {
  const t = ymd(Date.now());
  const items = await prisma.orderItem.findMany({
    where: { order: { status: 'ENTREGUE', createdAt: { gte: new Date(Date.now() - 3 * 365 * DAY) }, customer: { anonymizedAt: null } }, product: { active: true } },
    select: { productId: true, quantity: true, order: { select: { customerId: true, createdAt: true, number: true } } },
    orderBy: { order: { createdAt: 'asc' } },
  });
  const groups = new Map<string, { date: string; quantity: number; number: number }[]>();
  for (const i of items) {
    const k = `${i.order.customerId}:${i.productId}`;
    const g = groups.get(k) ?? [];
    g.push({ date: ymd(i.order.createdAt), quantity: i.quantity, number: i.order.number });
    groups.set(k, g);
  }
  const marks = new Map((await prisma.repurchaseMark.findMany()).map((m) => [`${m.customerId}:${m.productId}`, m]));
  const now = new Date();
  const due: { key: string; interval: number; last: string; next: string; lateBy: number; times: number; qty: number; number: number; mark?: RepurchaseMark }[] = [];
  for (const [key, ps] of groups) {
    const dates = [...new Set(ps.map((p) => p.date))].sort();
    if (dates.length < 2) continue; // com uma compra só, ainda não dá para saber o ritmo do cliente
    const gaps = dates.slice(1).map((d, i) => days(dates[i]!, d));
    const interval = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
    if (interval < 7) continue;
    const last = dates.at(-1)!;
    const next = addDays(last, interval);
    const lateBy = days(next, t); // positivo = já passou da hora
    if (lateBy < -7 || lateBy > 60) continue;
    const mark = marks.get(key);
    if (mark && (mark.action === 'NAO' || (mark.until && mark.until > now))) continue;
    const lastP = ps.filter((p) => p.date === last).at(-1)!;
    due.push({ key, interval, last, next, lateBy, times: dates.length, qty: lastP.quantity, number: lastP.number, mark });
  }
  if (!due.length) return [];
  const [customers, products] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: [...new Set(due.map((d) => d.key.split(':')[0]!))] } }, select: { id: true, name: true, phoneLast4: true, marketingConsent: true } }),
    prisma.product.findMany({ where: { id: { in: [...new Set(due.map((d) => d.key.split(':')[1]!))] } }, select: { id: true, name: true, priceCents: true } }),
  ]);
  const cById = new Map(customers.map((c) => [c.id, c]));
  const pById = new Map(products.map((p) => [p.id, p]));
  return due.flatMap((d) => {
    const [cid, pid] = d.key.split(':') as [string, string];
    const c = cById.get(cid), p = pById.get(pid);
    if (!c || !p) return [];
    return [{
      key: d.key, interval: d.interval, lastDate: d.last, nextDate: d.next, lateBy: d.lateBy, times: d.times, lastQuantity: d.qty, lastOrderNumber: d.number,
      customer: { id: c.id, name: c.name, hasPhone: !!c.phoneLast4, consent: c.marketingConsent },
      product: p,
      offeredAt: d.mark?.action === 'OFERECI' ? d.mark.at : null,
    }];
  }).sort((a, b) => b.lateBy - a.lateBy || a.customer.name.localeCompare(b.customer.name));
}

const keyParam = z.object({ key: z.string().regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/i, { message: 'Lembrete não encontrado. Atualize a tela.' }) });

export async function repurchaseRoutes(app: FastifyInstance) {
  app.get('/api/repurchase', { preHandler: requirePermission('clientes:ver') }, async () => {
    const rows = await repurchaseReminders();
    return { total: rows.length, rows };
  });

  /** Só age sobre um lembrete que está na lista de hoje (não dá para marcar qualquer cliente/produto). */
  const current = async (key: string) => {
    const row = (await repurchaseReminders()).find((r) => r.key === key);
    if (!row) throw new AppError(404, 'Lembrete não encontrado. Atualize a tela.');
    return row;
  };

  app.post('/api/repurchase/:key/dismiss', { preHandler: requirePermission('clientes:editar') }, async (req) => {
    const { key } = keyParam.parse(req.params);
    const row = await current(key);
    const data = { action: 'NAO', until: null, at: new Date(), userName: req.user!.name };
    await prisma.$transaction(async (tx) => {
      await tx.repurchaseMark.upsert({ where: { customerId_productId: { customerId: row.customer.id, productId: row.product.id } }, create: { customerId: row.customer.id, productId: row.product.id, ...data }, update: data });
      await audit(tx, req, 'recompra_dispensada', 'customer', row.customer.id, undefined, { produto: row.product.name });
    });
    return { ok: true };
  });

  app.post('/api/repurchase/:key/offer', { preHandler: requirePermission('clientes:editar') }, async (req) => {
    const { key } = keyParam.parse(req.params);
    const row = await current(key);
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: row.customer.id } });
    // LGPD: oferta ativa só para quem autorizou promoções.
    if (!c.marketingConsent) throw new AppError(409, `${c.name} não autorizou receber promoções. Ofereça quando o cliente entrar em contato.`);
    if (!c.phoneEnc) throw new AppError(400, 'O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.');
    const phone = decrypt(c.phoneEnc);
    const data = { action: 'OFERECI', until: untilDate(15), at: new Date(), userName: req.user!.name };
    await prisma.$transaction(async (tx) => {
      await tx.repurchaseMark.upsert({ where: { customerId_productId: { customerId: c.id, productId: row.product.id } }, create: { customerId: c.id, productId: row.product.id, ...data }, update: data });
      await audit(tx, req, 'recompra_oferecida', 'customer', c.id, undefined, { produto: row.product.name });
    });
    const first = c.type === 'PF' ? c.name.split(' ')[0] : c.name;
    const months = Math.max(1, Math.round(row.interval / 30));
    const message = `Olá, ${first}! Aqui é da ${SHOP_NAME}. Faz uns ${row.interval < 60 ? `${row.interval} dias` : `${months} meses`} que você levou ${row.product.name} (${row.lastQuantity.toLocaleString('pt-BR')} un.). Quer que a gente prepare de novo, igual da última vez? Se preferir não receber esse tipo de aviso, é só responder SAIR.`;
    return { ok: true, message, waUrl: `https://wa.me/55${phone}?text=${encodeURIComponent(message)}` };
  });
}
