/**
 * Páginas que o cliente abre pelo link (orçamento e recibo), em HTML puro, sem JavaScript.
 * Mesmo visual aprovado no protótipo (ClientQuote/ClientReceipt). O CRM monta a página e manda
 * para a caixa na nuvem; a caixa só guarda e entrega (e apaga depois de 30 dias).
 */
import logo from '../lib/quote/logo.svg?raw';
import { quoteTotals, type QuoteData } from '../lib/quote/html';
import { receiptNo, receiptTotals, type ReceiptData } from '../lib/receipt/html';
import type { ConfirmationData } from '../lib/orderdocs/html';

export const SHOP_PHONE = '5598981572897';

const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dBR = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00-03:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const ask = (text: string) => `https://wa.me/${SHOP_PHONE}?text=${encodeURIComponent(text)}`;

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f4f4f7;color:#16161b;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.top{background:linear-gradient(120deg,#f0323a,#e01b24 45%,#b3111a);color:#fff;padding:18px 16px 56px}.in,main{max-width:560px;margin:0 auto}
.logo{background:#fff;border-radius:12px;padding:8px 12px;display:inline-flex}.logo svg{height:34px;width:auto}
h1{font-size:22px;margin:16px 0 4px}.top p{margin:0;opacity:.9}main{padding:0 16px 32px;margin-top:-40px;display:grid;gap:12px}
.card{background:#fff;border-radius:18px;padding:16px;box-shadow:0 8px 30px rgba(20,20,30,.08)}.tot{display:flex;justify-content:space-between;align-items:end;gap:10px}
.tot .v{font-size:28px;font-weight:800}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #ececf0;font-size:14px}.row:last-child{border-bottom:0}
.muted{color:#6b6b76;font-size:13px}.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border-radius:999px;padding:14px;font-weight:700;font-size:15px;border:1px solid #ececf0;background:#fff;color:#16161b;text-decoration:none}
.btn.whats{background:#128c4a;border-color:#128c4a;color:#fff}.btn.red{background:#e01b24;border-color:#e01b24;color:#fff}b.nw{white-space:nowrap}`;

function shell(title: string, h1: string, sub: string, body: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="top"><div class="in"><span class="logo" role="img" aria-label="ClubGraf">${logo}</span><h1>${esc(h1)}</h1><p>${esc(sub)}</p></div></div>
<main>${body}</main></body></html>`;
}

/** Página do orçamento. `pdfUrl` é o PDF completo guardado junto na caixa. */
export function clientQuotePage(q: QuoteData, o: { expiresAt: string; pdfUrl: string }) {
  const t = quoteTotals(q);
  const numero = `${q.number}${q.version > 1 ? ` (versão ${q.version})` : ''}`;
  const first = q.customer.name.split(' ')[0];
  const rows = q.items.map((i) => `<div class="row"><span>${i.quantity.toLocaleString('pt-BR')}× ${esc(i.name)}</span><b class="nw">${brl(i.quantity * i.unitPriceCents)}</b></div>`).join('')
    + (q.discountCents > 0 ? `<div class="row"><span>Desconto</span><b>− ${brl(q.discountCents)}</b></div>` : '')
    + (q.shippingCents > 0 ? `<div class="row"><span>Entrega</span><b>${brl(q.shippingCents)}</b></div>` : '')
    + `<div class="row"><span>Prazo de entrega</span><b>${esc(q.deadline)}</b></div>`;
  return shell(`Orçamento nº ${numero} · ClubGraf`, `Olá, ${first}!`, `Aqui está seu orçamento nº ${numero}.`, `
<div class="card"><div class="tot"><div><div class="muted">Total</div><div class="v">${brl(t.total)}</div></div>
<div class="muted" style="text-align:right">Válido até<br><b style="color:#16161b">${dBR(q.validUntil)}</b></div></div>
${q.condition === '50' ? `<p class="muted" style="margin:8px 0 0">Sinal de 50% (${brl(t.deposit)}) para confirmar e o restante na retirada.</p>` : ''}</div>
<div class="card">${rows}</div>
<a class="btn whats" href="${ask(`Olá! Aprovo o orçamento nº ${numero} no valor de ${brl(t.total)}.`)}">Aprovar pelo WhatsApp</a>
<a class="btn red" href="${esc(o.pdfUrl)}">Ver orçamento completo (PDF)</a>
<a class="btn" href="${ask(`Olá! Tenho uma dúvida sobre o orçamento nº ${q.number}.`)}">Tirar uma dúvida</a>
<p class="muted" style="margin:4px 4px 0">Este link é só seu e vale até ${dBR(o.expiresAt)}. Depois disso o orçamento é apagado da internet. ClubGraf · @clubgrafslz</p>`);
}

/** Página do recibo. */
export function clientReceiptPage(r: ReceiptData, o: { expiresAt: string; pdfUrl: string }) {
  const t = receiptTotals(r);
  const no = receiptNo(r.number);
  const rows = r.payments.map((p) => `<div class="row"><span>${dBR(p.date)} · ${esc(p.method)}</span><b class="nw">${brl(p.amountCents)}</b></div>`).join('');
  return shell(`Recibo nº ${no} · ClubGraf`, `Olá, ${r.customer.name.split(' ')[0]}!`, `Aqui está seu recibo nº ${no}, do pedido nº ${r.orderNumber}.`, `
<div class="card"><div class="tot"><div><div class="muted">Recebemos</div><div class="v">${brl(t.paid)}</div></div>
<div class="muted" style="text-align:right">Emitido em<br><b style="color:#16161b">${dBR(r.date)}</b></div></div>
<p class="muted" style="margin:8px 0 0">${t.settled ? 'Pedido quitado. Obrigado!' : `Pagamento parcial. Falta ${brl(t.open)} deste pedido.`}</p></div>
<div class="card">${rows}</div>
<a class="btn red" href="${esc(o.pdfUrl)}">Ver recibo completo (PDF)</a>
<a class="btn" href="${ask(`Olá! Tenho uma dúvida sobre o recibo nº ${no}.`)}">Tirar uma dúvida</a>
<p class="muted" style="margin:4px 4px 0">Este link é só seu e vale até ${dBR(o.expiresAt)}. Baixe o PDF para guardar. ClubGraf · @clubgrafslz</p>`);
}

/** Página do pedido confirmado: o cliente confere o que vai ser produzido e responde pelo WhatsApp. */
export function clientConfirmPage(d: ConfirmationData, o: { expiresAt: string; pdfUrl: string }) {
  const no = String(d.orderNumber);
  const open = Math.max(0, d.totalCents - d.paidCents);
  const rows = d.items.map((i) => `<div class="row"><span>${i.quantity.toLocaleString('pt-BR')}× ${esc(i.name)}${i.spec ? `<br><span class="muted">${esc(i.spec)}</span>` : ''}</span><b class="nw">${brl(i.quantity * (i.unitPriceCents ?? 0))}</b></div>`).join('');
  return shell(`Pedido nº ${no} confirmado · ClubGraf`, `Olá, ${d.customer.name.split(' ')[0]}!`, `Seu pedido nº ${no} está confirmado. Confira o que vamos produzir.`, `
<div class="card"><div class="tot"><div><div class="muted">Entrega prevista</div><div class="v">${d.dueDate ? dBR(d.dueDate) : 'A combinar'}</div></div>
<div class="muted" style="text-align:right">Falta pagar<br><b style="color:#16161b">${brl(open)}</b></div></div>
<p class="muted" style="margin:8px 0 0">${d.artApprovedAt ? `Arte aprovada em ${dBR(d.artApprovedAt)}.` : 'Arte aguardando sua aprovação.'}</p></div>
<div class="card">${rows}</div>
<a class="btn whats" href="${ask(`Olá! Conferi o pedido nº ${no}: está tudo certo.`)}">Está tudo certo</a>
<a class="btn" href="${ask(`Olá! No pedido nº ${no} preciso mudar uma coisa: `)}">Quero mudar algo</a>
<a class="btn red" href="${esc(o.pdfUrl)}">Ver pedido completo (PDF)</a>
<p class="muted" style="margin:4px 4px 0">Este link é só seu e vale até ${dBR(o.expiresAt)}. ClubGraf · @clubgrafslz</p>`);
}

/** Páginas genéricas que a caixa na nuvem mostra quando o link venceu ou não existe. */
export function clientExpiredPage(kind: 'o' | 'r' | 'c') {
  const what = kind === 'o' ? 'orçamento' : kind === 'r' ? 'recibo' : 'resumo do pedido';
  return shell('Link vencido · ClubGraf', 'Este link venceu', `Por segurança, depois de 30 dias o ${what} sai da internet.`, `
<div class="card"><p style="margin:0 0 12px">Peça o ${what} de novo pelo WhatsApp, que a gente manda um link novo.</p>
<a class="btn whats" href="${ask(`Olá! O link do ${what} venceu. Pode me mandar de novo?`)}">Pedir de novo pelo WhatsApp</a></div>`);
}
export function clientNotFoundPage() {
  return shell('Link não encontrado · ClubGraf', 'Link não encontrado', 'Confira se o link foi copiado inteiro.', `
<div class="card"><p style="margin:0 0 12px">Não achamos este documento. Peça o link de novo pelo WhatsApp.</p>
<a class="btn whats" href="${ask('Olá! Não consegui abrir o link que vocês mandaram.')}">Falar com a ClubGraf</a></div>`);
}
