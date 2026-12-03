/**
 * Recibo de pagamento no visual do orçamento aprovado da ClubGraf (mesmo cabeçalho, cores e rodapé).
 * O mesmo HTML serve para a prévia, para imprimir e (no servidor) para gerar o PDF.
 */
import css from '../quote/template.css?raw';
import logo from '../quote/logo.svg?raw';
import chips from '../quote/chips.html?raw';
import ic0 from '../quote/ic0.svg?raw';
import { reaisPorExtenso } from './extenso';

export interface ReceiptPayment { date: string; method: string; description: string; amountCents: number }
export interface ReceiptData {
  number: number;
  date: string; // ISO da emissão
  orderNumber: number;
  replaces: number | null; // recibo anterior do mesmo pedido, quando os pagamentos mudaram
  customer: { name: string; doc: string | null; docLabel: string; city: string | null };
  items: { name: string; unit: string; quantity: number; unitPriceCents: number }[];
  discountCents: number;
  orderTotalCents: number;
  payments: ReceiptPayment[];
  issuedBy: string;
  shopAddress: string;
}

const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = (c: number) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dBR = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00-03:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const dLong = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: 'long', year: 'numeric' });

export function receiptTotals(r: Pick<ReceiptData, 'payments' | 'orderTotalCents'>) {
  const paid = r.payments.reduce((s, p) => s + p.amountCents, 0);
  const open = Math.max(0, r.orderTotalCents - paid);
  return { paid, open, settled: open === 0 };
}
export const receiptNo = (n: number) => String(n).padStart(4, '0');
export const receiptFileName = (r: Pick<ReceiptData, 'number' | 'customer'>) =>
  `Recibo-ClubGraf-${receiptNo(r.number)}-${r.customer.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;

const extra = `
.rc-say{margin-top:12px;border:1px solid var(--line);border-radius:14px;padding:12px 16px;font-size:14px;line-height:1.6;color:var(--ink2)}
.rc-say b{color:var(--ink)}
.rc-say .amt{font-size:15px;font-weight:800;color:var(--ink);white-space:nowrap}
.rc-say .ext{font-style:italic}
.rc-stamp{align-self:flex-start;margin:4px 0 2px 4px;display:inline-flex;align-items:center;gap:6px;border:2px solid #12805C;color:#12805C;border-radius:10px;padding:4px 12px;font-weight:900;letter-spacing:.14em;font-size:13px;transform:rotate(-4deg)}
.rc-stamp.part{border-color:#B45309;color:#B45309}
.rc-state{display:flex;flex-direction:column;gap:8px;justify-content:center}
.rc-state p{margin:0;font-size:11px;color:var(--muted)}
.items td.dt{white-space:nowrap;color:var(--ink2)}
.rc-when .pi svg{fill:none;stroke:var(--red);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.sign.shop .cap span:first-child{font-weight:700;color:var(--ink2)}
`;

export function receiptHtml(r: ReceiptData): string {
  const t = receiptTotals(r);
  const pays = r.payments.map((p) => `<tr>
    <td class="dt">${dBR(p.date)}</td>
    <td><span class="desc">${esc(p.description)}</span></td>
    <td class="ctr"><span class="pill">${esc(p.method)}</span></td>
    <td class="num sub">${brl(p.amountCents)}</td></tr>`).join('');
  const items = r.items.map((it, i) => `<tr>
    <td><span class="badge n">${String(i + 1).padStart(2, '0')}</span></td>
    <td><span class="desc">${esc(it.name)}</span></td>
    <td class="ctr"><span class="pill">${esc(it.unit)}</span></td>
    <td class="num">${it.quantity.toLocaleString('pt-BR')}</td>
    <td class="num sub">${brl(it.quantity * it.unitPriceCents)}</td></tr>`).join('');
  const doc = r.customer.doc ? `, ${esc(r.customer.docLabel)} ${esc(r.customer.doc)},` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(receiptFileName(r))}</title><style>${css}${extra}</style></head><body>
<div class="sheet" id="sheet">
  <div class="top">
    <div class="lg">${logo}</div>
    <div class="band"><div class="k">COMPROVANTE DE PAGAMENTO</div><div class="t">Recibo</div>
      <div class="no">Nº <b data-r="numero">${receiptNo(r.number)}</b> <span class="ver">· pedido ${r.orderNumber}</span></div></div>
  </div>
  <div class="pad">
    <div class="strip">
      <div class="co"><b>ClubGraf Soluções Gráficas</b>CNPJ 55.550.929/0001-86 · ${esc(r.shopAddress)}</div>
      <div class="chips">${chips}</div>
    </div>
    <div class="rc-say" data-r="declaracao">
      Recebemos de <b>${esc(r.customer.name)}</b>${doc} a quantia de <span class="amt">${brl(t.paid)}</span>
      <span class="ext">(${esc(reaisPorExtenso(t.paid))})</span>, referente ao pagamento ${t.settled ? 'total' : 'parcial'} do <b>pedido nº ${r.orderNumber}</b>, conforme os itens abaixo.
    </div>
    <div class="sec"><div class="h">Produtos e serviços do pedido</div>
      <table class="items"><thead><tr><th style="width:34px">Item</th><th>Produto / Serviço</th><th class="ctr">Und.</th><th class="num">Qtd.</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${items}</tbody></table>
      ${r.discountCents ? `<div class="isum"><span>Desconto: <b>− ${brl(r.discountCents)}</b></span></div>` : ''}
    </div>
    <div class="sec"><div class="h">Pagamentos recebidos</div>
      <table class="items" data-r="pagamentos"><thead><tr><th style="width:80px">Data</th><th>Descrição</th><th class="ctr">Forma</th><th class="num">Valor</th></tr></thead>
      <tbody>${pays}</tbody></table>
    </div>
    <div class="grid2">
      <div class="rc-state">
        <span class="rc-stamp${t.settled ? '' : ' part'}" data-r="situacao">${t.settled ? 'PEDIDO QUITADO' : 'PAGAMENTO PARCIAL'}</span>
        <p>${t.settled ? 'Não há valor em aberto neste pedido.' : `Ainda falta receber <b>${brl(t.open)}</b> deste pedido.`}${r.replaces ? ` Este recibo substitui o recibo nº ${receiptNo(r.replaces)}.` : ''}</p>
      </div>
      <div class="total">
        <div class="r"><span>Total do pedido</span><span>${brl(r.orderTotalCents)}</span></div>
        <div class="r"><span>Falta receber</span><span>${brl(t.open)}</span></div>
        <div class="g"><span class="tag">RECEBIDO</span><span class="v" data-r="total">${brl(t.paid)}</span></div>
      </div>
    </div>
    <div class="bottom">
      <div class="pix rc-when" style="background:var(--panel)"><span class="pi">${ic0}</span><div><small>Emitido em</small><div class="k" style="color:var(--ink)">${dBR(r.date)}</div><small>${esc(r.shopAddress)}, ${dLong(r.date)} · por ${esc(r.issuedBy)}</small></div></div>
      <div class="sign shop"><div class="ln"></div><div class="cap"><span>ClubGraf Soluções Gráficas</span><span>Assinatura / carimbo</span></div></div>
    </div>
    <div class="spacer"></div>
  </div>
  <div class="foot"><span class="ty">Obrigado pela preferência!</span><span>clubgrafslz@gmail.com · @clubgrafslz · (98) 98157-2897</span></div>
</div></body></html>`;
}
