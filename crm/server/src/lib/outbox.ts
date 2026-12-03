/**
 * Saída de documentos para o cliente (orçamento, recibo e pedido confirmado):
 * - monta página do link + PDF com o mesmo código da tela;
 * - WhatsApp: publica na caixa na nuvem (a equipe abre o WhatsApp com a mensagem pronta);
 * - e-mail: manda pelo Gmail com o PDF anexado (e o link, se a caixa estiver configurada);
 * - sem internet: fica "na fila" e este módulo tenta de novo a cada 5 minutos;
 * - de tempos em tempos pergunta à caixa quais links o cliente já abriu.
 */
import type { Customer, OrderConfirmation, QuoteVersion, Receipt } from '@prisma/client';
import { prisma } from './db.js';
import { decrypt } from './crypto.js';
import { docs, type ConfirmationData, type QuoteData, type ReceiptData } from './docs.js';
import { htmlToPdf } from './pdf.js';
import { cloudReady, deleteDoc, fetchOpened, linkFor, publishDoc, type DocKind } from './cloudbox.js';
import { mailReady, sendMail } from './mailer.js';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dBR = (d: Date | string) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Cliente como sai no documento: CNPJ inteiro, CPF mascarado (o PDF pode ir para a nuvem). */
export function docCustomer(c: Customer) {
  return { name: c.name, ...docs.docForQuote({ type: c.type, document: c.documentEnc ? decrypt(c.documentEnc) : null }), city: c.city, email: c.email };
}
export const firstName = (c: Pick<Customer, 'type' | 'name'>) => (c.type === 'PF' ? c.name.split(' ')[0]! : c.name);

export interface Built { kind: DocKind; token: string; expiresAt: Date; page: string; docHtml: string; fileName: string; subject: string; message: string }

export function buildQuoteDoc(v: QuoteVersion, c: Customer): Built & { data: QuoteData } {
  const data = { ...(v.data as unknown as Omit<QuoteData, 'customer'>), customer: docCustomer(c) } as QuoteData;
  const link = cloudReady() ? linkFor('o', v.token) : '';
  const numero = `${data.number}${data.version > 1 ? ` (versão ${data.version})` : ''}`;
  return {
    data, kind: 'o', token: v.token, expiresAt: v.expiresAt,
    page: docs.clientQuotePage(data, { expiresAt: v.expiresAt.toISOString(), pdfUrl: `${link}/pdf` }),
    docHtml: docs.quoteHtml(data), fileName: `${docs.quoteFileName(data)}.pdf`,
    subject: `Orçamento nº ${numero} · ClubGraf`,
    message: `Olá, ${firstName(c)}! Segue o orçamento nº ${numero} da ClubGraf, no valor de ${brl(v.totalCents)}${link ? `: ${link}` : '.'}\nVálido até ${dBR(data.validUntil)}. Qualquer dúvida, é só responder aqui.`,
  };
}

export function buildReceiptDoc(r: Receipt, c: Customer): Built & { data: ReceiptData } {
  const data = { ...(r.data as unknown as Omit<ReceiptData, 'customer'>), customer: { ...docCustomer(c) } } as ReceiptData;
  const link = cloudReady() ? linkFor('r', r.token) : '';
  const t = docs.receiptTotals(data);
  const no = docs.receiptNo(r.number);
  return {
    data, kind: 'r', token: r.token, expiresAt: r.expiresAt,
    page: docs.clientReceiptPage(data, { expiresAt: r.expiresAt.toISOString(), pdfUrl: `${link}/pdf` }),
    docHtml: docs.receiptHtml(data), fileName: `${docs.receiptFileName(data)}.pdf`,
    subject: `Recibo nº ${no} · ClubGraf`,
    message: `Olá, ${firstName(c)}! Segue o recibo nº ${no} da ClubGraf, do pedido nº ${data.orderNumber}: recebemos ${brl(t.paid)}${t.settled ? ' (pedido quitado)' : `, falta ${brl(t.open)}`}.${link ? ` ${link}` : ''}\nObrigado pela preferência!`,
  };
}

/** Pedido confirmado: o conteúdo foi guardado no envio; nome e documento vêm do cadastro (somem se anonimizar). */
export function buildConfirmationDoc(k: OrderConfirmation, c: Customer): Built & { data: ConfirmationData } {
  const dc = docCustomer(c);
  const data = { ...(k.data as unknown as Omit<ConfirmationData, 'customer'>), customer: { name: dc.name, doc: dc.doc, docLabel: dc.docLabel, city: dc.city } } as ConfirmationData;
  const link = cloudReady() ? linkFor('c', k.token) : '';
  return {
    data, kind: 'c', token: k.token, expiresAt: k.expiresAt,
    page: docs.clientConfirmPage(data, { expiresAt: k.expiresAt.toISOString(), pdfUrl: `${link}/pdf` }),
    docHtml: docs.confirmationHtml(data), fileName: `${docs.confirmationFileName(data)}.pdf`,
    subject: `Pedido nº ${data.orderNumber} confirmado · ClubGraf`,
    message: `Olá, ${firstName(c)}! Seu pedido nº ${data.orderNumber} na ClubGraf está confirmado. Confira o que vamos produzir (medidas, quantidade e prazo${data.dueDate ? `: entrega até ${dBR(data.dueDate)}` : ''})${link ? `: ${link}` : '.'}\nSe algo estiver diferente, é só responder esta mensagem.`,
  };
}

// Um envio por vez (o PDF também é um por vez): dois cliques não mandam o e-mail duas vezes.
let lock: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn);
  lock = run.catch(() => undefined);
  return run;
}

/** Entrega um documento. true = saiu (publicado e/ou e-mail aceito); false = fica na fila. */
export function deliver(b: Built, channel: 'whatsapp' | 'email', emailTo: string | null): Promise<boolean> {
  return serial(async () => {
    if (b.expiresAt <= new Date()) return false;
    const needCloud = channel === 'whatsapp' || cloudReady();
    if (channel === 'whatsapp' && !cloudReady()) return false;
    if (channel === 'email' && !mailReady()) return false;
    let pdf: Buffer;
    try { pdf = await htmlToPdf(b.docHtml); } catch { return false; }
    if (needCloud && !(await publishDoc(b.kind, b.token, b.expiresAt, { page: b.page, pdf, fileName: b.fileName }))) return false;
    if (channel === 'whatsapp') return true;
    const html = `<p>${esc(b.message).replace(/\n/g, '<br>').replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>')}</p><p style="color:#6b6b76">O PDF está anexado. ClubGraf · @clubgrafslz · (98) 98157-2897</p>`;
    return sendMail({ to: emailTo!, subject: b.subject, text: b.message, html, attachment: { filename: b.fileName, content: pdf } });
  });
}

/** Tenta de novo o que ficou na fila (sem internet, caixa ou Gmail fora do ar). */
export async function processQueue(): Promise<{ sent: number; left: number }> {
  let sent = 0, left = 0;
  const now = new Date();
  const qs = await prisma.quoteSend.findMany({ where: { status: 'NA_FILA', version: { expiresAt: { gt: now } } }, include: { version: { include: { order: { include: { customer: true } } } } }, orderBy: { at: 'asc' } });
  for (const s of qs) {
    const c = s.version.order.customer;
    if (c.anonymizedAt) { left++; continue; }
    const ok = await deliver(buildQuoteDoc(s.version, c), s.channel as 'whatsapp' | 'email', c.email);
    if (ok) { await prisma.quoteSend.update({ where: { id: s.id }, data: { status: 'ENVIADO' } }); sent++; } else left++;
  }
  const rs = await prisma.receiptSend.findMany({ where: { status: 'NA_FILA', receipt: { expiresAt: { gt: now } } }, include: { receipt: { include: { order: { include: { customer: true } } } } }, orderBy: { at: 'asc' } });
  for (const s of rs) {
    const c = s.receipt.order.customer;
    if (c.anonymizedAt) { left++; continue; }
    const ok = await deliver(buildReceiptDoc(s.receipt, c), s.channel as 'whatsapp' | 'email', c.email);
    if (ok) { await prisma.receiptSend.update({ where: { id: s.id }, data: { status: 'ENVIADO' } }); sent++; } else left++;
  }
  const cs = await prisma.orderConfirmation.findMany({ where: { status: 'NA_FILA', expiresAt: { gt: now } }, include: { order: { include: { customer: true } } }, orderBy: { at: 'asc' } });
  for (const s of cs) {
    const c = s.order.customer;
    if (c.anonymizedAt) { left++; continue; }
    const ok = await deliver(buildConfirmationDoc(s, c), s.channel as 'whatsapp' | 'email', c.email);
    if (ok) { await prisma.orderConfirmation.update({ where: { id: s.id }, data: { status: 'ENVIADO' } }); sent++; } else left++;
  }
  return { sent, left };
}

/** Pergunta à caixa quais links o cliente abriu e guarda a data. */
export async function syncOpened(): Promise<number> {
  if (!cloudReady()) return 0;
  const now = new Date();
  const [q, r, k] = await Promise.all([
    prisma.quoteSend.findMany({ where: { status: 'ENVIADO', openedAt: null, version: { expiresAt: { gt: now } } }, select: { version: { select: { token: true } } } }),
    prisma.receiptSend.findMany({ where: { status: 'ENVIADO', openedAt: null, receipt: { expiresAt: { gt: now } } }, select: { receipt: { select: { token: true } } } }),
    prisma.orderConfirmation.findMany({ where: { status: 'ENVIADO', openedAt: null, expiresAt: { gt: now } }, select: { token: true } }),
  ]);
  const keys = [...new Set(q.map((x) => `o/${x.version.token}`)), ...new Set(r.map((x) => `r/${x.receipt.token}`)), ...k.map((x) => `c/${x.token}`)].map((k) => ({ kind: k[0] as DocKind, token: k.slice(2) }));
  const opened = await fetchOpened(keys);
  let n = 0;
  for (const [token, at] of Object.entries(opened)) {
    n += (await prisma.quoteSend.updateMany({ where: { openedAt: null, version: { token } }, data: { openedAt: new Date(at) } })).count;
    n += (await prisma.receiptSend.updateMany({ where: { openedAt: null, receipt: { token } }, data: { openedAt: new Date(at) } })).count;
    n += (await prisma.orderConfirmation.updateMany({ where: { openedAt: null, token }, data: { openedAt: new Date(at) } })).count;
  }
  return n;
}

/** LGPD: apaga da caixa na nuvem os documentos de clientes anonimizados. Sem internet, tenta de novo depois. */
export async function processPurges(): Promise<number> {
  if (!cloudReady()) return 0;
  let n = 0;
  for (const p of await prisma.cloudPurge.findMany({ where: { done: null }, take: 200 })) {
    if (await deleteDoc(p.key)) { await prisma.cloudPurge.update({ where: { key: p.key }, data: { done: new Date() } }); n++; }
  }
  return n;
}

/** Liga a fila no servidor (a cada 5 minutos). Não roda nos testes. */
export function startOutbox(log: (msg: string) => void) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await processQueue();
      if (r.sent) log(`Fila de envios: ${r.sent} enviado(s), ${r.left} aguardando.`);
      await processPurges();
      await syncOpened();
    } catch (e) {
      log(`Fila de envios: erro (${(e as Error).message}). Tento de novo em 5 minutos.`);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 30_000);
  return setInterval(tick, 5 * 60_000);
}
