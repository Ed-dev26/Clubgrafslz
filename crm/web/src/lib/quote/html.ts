/**
 * Orçamento no modelo aprovado da ClubGraf (modelo-orcamento-clubgraf), preenchido com os dados do pedido.
 * O mesmo HTML serve para a prévia na tela, para imprimir e (no servidor) para gerar o PDF.
 */
import css from './template.css?raw';
import logo from './logo.svg?raw';
import chips from './chips.html?raw';
import pix from './pix.svg?raw';
import ic0 from './ic0.svg?raw';
import ic1 from './ic1.svg?raw';
import ic2 from './ic2.svg?raw';

export interface QuoteData {
  number: number;
  version: number;
  date: string; // ISO
  validUntil: string; // ISO
  deadline: string; // texto, ex.: "Até 05/12" ou "2 a 5 dias úteis"
  customer: { name: string; doc: string | null; docLabel: string; city: string | null; email: string | null };
  items: { name: string; detail?: string | null; unit: string; quantity: number; unitPriceCents: number }[];
  discountCents: number;
  shippingCents: number;
  condition: '50' | '100';
  method: string;
  notes: string[];
  pixKey: string;
  shopAddress: string;
}

const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = (c: number) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

export function quoteTotals(q: Pick<QuoteData, 'items' | 'discountCents' | 'shippingCents' | 'condition'>) {
  const products = q.items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0);
  const total = Math.max(0, products - q.discountCents + q.shippingCents);
  const deposit = q.condition === '50' ? Math.round(total / 2) : total;
  return { products, total, deposit, rest: total - deposit, quantity: q.items.reduce((s, i) => s + i.quantity, 0) };
}

export const quoteFileName = (q: Pick<QuoteData, 'number' | 'version' | 'customer'>) =>
  `Orcamento-ClubGraf-${q.number}${q.version > 1 ? `-v${q.version}` : ''}-${q.customer.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;

function val(v: string | null | undefined) {
  return v ? `<span class="val">${esc(v)}</span>` : '<span class="val vazio">—</span>';
}

export function quoteHtml(q: QuoteData): string {
  const t = quoteTotals(q);
  const pay = q.condition === '50'
    ? [['Sinal · 50%', t.deposit, `Vence ${dBR(q.date)}`, ''], ['Restante · 50%', t.rest, 'Na retirada', ' alt']]
    : [['Pagamento à vista', t.total, `Vence ${dBR(q.date)}`, '']];
  const rows = q.items.map((it, i) => `<tr>
    <td><span class="badge n">${String(i + 1).padStart(2, '0')}</span></td>
    <td><span class="desc">${esc(it.name)}</span>${it.detail ? `<span class="med">${esc(it.detail)}</span>` : ''}</td>
    <td class="ctr"><span class="pill">${esc(it.unit)}</span></td>
    <td class="num">${it.quantity.toLocaleString('pt-BR')}</td>
    <td class="num vu">${brl(it.unitPriceCents)}</td>
    <td class="num sub">${brl(it.quantity * it.unitPriceCents)}</td></tr>`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(quoteFileName(q))}</title><style>${css}</style></head><body>
<div class="sheet" id="sheet">
  <div class="top">
    <div class="lg">${logo}</div>
    <div class="band"><div class="k">PROPOSTA DE</div><div class="t">Orçamento</div>
      <div class="no">Nº <b data-q="numero">${q.number}</b>${q.version > 1 ? ` <span class="ver">· versão ${q.version}</span>` : ''}</div></div>
  </div>
  <div class="pad">
    <div class="strip">
      <div class="co"><b>ClubGraf Soluções Gráficas</b>CNPJ 55.550.929/0001-86 · ${esc(q.shopAddress)}</div>
      <div class="chips">${chips}</div>
    </div>
    <div class="meta">
      <div class="m"><span class="ic">${ic0}</span><div><label>Data</label><div class="v">${dBR(q.date)}</div></div></div>
      <div class="m"><span class="ic">${ic1}</span><div><label>Válido até</label><div class="v" data-q="validade">${dBR(q.validUntil)}</div></div></div>
      <div class="m"><span class="ic">${ic2}</span><div><label>Prazo de entrega</label><div class="v" data-q="prazo">${esc(q.deadline)}</div></div></div>
    </div>
    <div class="sec"><div class="h">Dados do cliente</div>
      <div class="client">
        <div class="c s5"><span class="lb">Cliente</span>${val(q.customer.name)}</div>
        <div class="c s4"><span class="lb">${esc(q.customer.docLabel)}</span>${val(q.customer.doc)}</div>
        <div class="c s3"><span class="lb">Cidade</span>${val(q.customer.city)}</div>
        <div class="c s12" style="grid-column:span 12"><span class="lb">E-mail</span>${val(q.customer.email)}</div>
      </div>
    </div>
    <div class="sec"><div class="h">Produtos e serviços</div>
      <table class="items"><thead><tr><th style="width:34px">Item</th><th>Produto / Serviço</th><th class="ctr">Und.</th><th class="num">Qtd.</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="isum"><span>Itens: <b>${q.items.length}</b></span><span>Quantidade total: <b>${t.quantity.toLocaleString('pt-BR')}</b></span><span>Produtos: <b>${brl(t.products)}</b></span></div>
    </div>
    <div class="grid2">
      <div><div class="h">Dados do pagamento</div>
        <div class="paycfg"><span class="opt"><b>Condição:</b> ${q.condition === '50' ? '50% de sinal + 50% na retirada' : '100% à vista'}</span><span class="opt"><b>Forma:</b> ${esc(q.method)}</span></div>
        <div class="inst${pay.length === 1 ? ' one' : ''}">${pay.map(([l, v, d, alt]) => `<div class="card${alt}"><span class="lb">${l}</span><div class="amt">${brl(v as number)}</div><div class="det"><b>${esc(d as string)}</b> · ${esc(q.method)}</div></div>`).join('')}</div>
      </div>
      <div class="total">
        <div class="r"><span>Produtos</span><span>${brl(t.products)}</span></div>
        <div class="r"><span>Desconto</span><span>− ${brl(q.discountCents)}</span></div>
        <div class="r"><span>Entrega</span><span>${brl(q.shippingCents)}</span></div>
        <div class="g"><span class="tag">TOTAL</span><span class="v" data-q="total">${brl(t.total)}</span></div>
      </div>
    </div>
    ${q.notes.length ? `<div class="sec obs"><div class="h">Observações</div><ol>${q.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ol></div>` : ''}
    <div class="bottom">
      <div class="pix"><span class="pi">${pix}</span><div><small>Chave PIX</small><div class="k">${esc(q.pixKey)}</div><small>Envie o comprovante pelo WhatsApp</small></div></div>
      <div class="sign"><div class="ln"></div><div class="cap"><span>Assinatura do cliente (aprovação)</span><span style="white-space:nowrap">Data: ____/____/______</span></div></div>
    </div>
    <div class="spacer"></div>
  </div>
  <div class="foot"><span class="ty">Obrigado pela preferência!</span><span>clubgrafslz@gmail.com · @clubgrafslz · (98) 98157-2897</span></div>
</div></body></html>`;
}

export const DEFAULT_NOTES = [
  'O pedido só é confirmado após o pagamento de 50% do valor (sinal). Se preferir, pague o total no ato do pedido.',
  'Para retirar o pedido, quite os 50% restantes via PIX, dinheiro, transferência ou cartão.',
  'Pagamento no cartão de crédito tem acréscimo da taxa da maquininha.',
  'Prazo de produção: de 2 a 5 dias úteis, contados após a aprovação do layout.',
  'Criação de arte: até 3 alterações sem custo. Alterações após o sinal podem mudar o valor final.',
  'Entrega por motoboy: valor sob consulta, conforme o bairro.',
  'As cores podem variar levemente entre a tela e o material impresso.',
  'Orçamento válido até a data indicada acima.',
];
