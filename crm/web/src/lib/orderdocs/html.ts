/**
 * Documentos do pedido (Leva 1): ordem de serviço, pedido confirmado e comprovante de entrega,
 * e a resposta ao cliente (LGPD). Mesmo visual do orçamento e do recibo da ClubGraf.
 * O mesmo HTML serve para a prévia, para imprimir e (no servidor) para gerar o PDF.
 */
import css from '../quote/template.css?raw';
import logo from '../quote/logo.svg?raw';
import chips from '../quote/chips.html?raw';
import ic0 from '../quote/ic0.svg?raw';
import ic1 from '../quote/ic1.svg?raw';
import ic2 from '../quote/ic2.svg?raw';

export interface DocItem { name: string; unit: string; quantity: number; spec: string | null; unitPriceCents?: number }
export interface DocCustomer { name: string; doc: string | null; docLabel: string; city: string | null }

export interface WorkOrderData {
  orderNumber: number; createdAt: string; dueDate: string | null; stage: string; customerName: string;
  items: DocItem[]; notes: string | null; artApprovedAt: string | null; printedBy: string; printedAt: string;
}
export interface ConfirmationData {
  orderNumber: number; date: string; customer: DocCustomer; items: DocItem[]; discountCents: number; totalCents: number;
  paidCents: number; dueDate: string | null; artApprovedAt: string | null; notes: string | null; issuedBy: string; shopAddress: string;
}
export interface DeliveryData {
  orderNumber: number; customer: DocCustomer; items: DocItem[]; deliveredAt: string;
  receiver: { name: string; doc: string | null; isCustomer: boolean }; totalCents: number | null; paidCents: number | null;
  registeredBy: string; shopAddress: string;
}
export interface LgpdData {
  protocol: string | null; requestedAt: string; answeredAt: string; answeredBy: string; channel: string;
  customer: { name: string; type: 'PF' | 'PJ'; document: string | null; phone: string | null; email: string | null; city: string | null; origin: string | null; createdAt: string };
  legalBasis: string; marketingConsent: boolean;
  orders: { number: number; date: string; status: string; items: string; totalCents: number }[];
  payments: { date: string; method: string; description: string; amountCents: number }[];
  links: { date: string; what: string; channel: string; expiresAt: string; state: string }[];
  encarregado: { nome: string; contato: string };
}

const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl = (c: number) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dBR = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00-03:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
const tBR = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', minute: '2-digit' });
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const val = (v: string | null | undefined) => (v ? `<span class="val">${esc(v)}</span>` : '<span class="val vazio">—</span>');

export const workOrderFileName = (d: Pick<WorkOrderData, 'orderNumber'>) => `OS-ClubGraf-${d.orderNumber}`;
export const confirmationFileName = (d: Pick<ConfirmationData, 'orderNumber' | 'customer'>) => `Pedido-confirmado-ClubGraf-${d.orderNumber}-${slug(d.customer.name)}`;
export const deliveryFileName = (d: Pick<DeliveryData, 'orderNumber' | 'customer'>) => `Comprovante-entrega-ClubGraf-${d.orderNumber}-${slug(d.customer.name)}`;
export const lgpdFileName = (d: Pick<LgpdData, 'customer' | 'protocol'>) => `Dados-do-cliente-LGPD-${d.protocol ?? ''}-${slug(d.customer.name)}`.replace('--', '-');

const extra = `
.spec{display:block;margin-top:3px;font-size:12px;color:var(--ink2);white-space:pre-wrap}
.spec.vazio{color:#B45309;font-style:italic}
.chk{display:inline-block;width:18px;height:18px;border:2px solid var(--line);border-radius:5px;vertical-align:middle}
.osnote{border:1.5px dashed var(--line);border-radius:14px;padding:12px 16px;font-size:14px;line-height:1.55;min-height:70px;white-space:pre-wrap}
.osnote.vazio{color:var(--muted)}
.say{margin-top:12px;border:1px solid var(--line);border-radius:14px;padding:12px 16px;font-size:14px;line-height:1.6;color:var(--ink2)}
.say b{color:var(--ink)}
.signs{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:22px}
.signs .sign{width:auto}
.kv{display:grid;grid-template-columns:repeat(2,1fr);gap:8px 18px;font-size:13px}
.kv div{border-bottom:1px solid var(--line);padding:6px 0}
.kv span{display:block;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.lg-list{margin:0;padding-left:18px;font-size:13px;line-height:1.6}
.small{font-size:11.5px;color:var(--muted)}
.stamp{display:inline-flex;align-items:center;gap:6px;border:2px solid #12805C;color:#12805C;border-radius:10px;padding:4px 12px;font-weight:900;letter-spacing:.14em;font-size:13px;transform:rotate(-3deg)}
.stamp.warn{border-color:#B45309;color:#B45309}
`;

function shell(title: string, kicker: string, big: string, no: string, body: string, foot = 'Obrigado pela preferência!') {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${css}${extra}</style></head><body>
<div class="sheet" id="sheet">
  <div class="top">
    <div class="lg">${logo}</div>
    <div class="band"><div class="k">${kicker}</div><div class="t">${big}</div><div class="no">${no}</div></div>
  </div>
  <div class="pad">
    <div class="strip">
      <div class="co"><b>ClubGraf Soluções Gráficas</b>CNPJ 55.550.929/0001-86 · São Luís - MA</div>
      <div class="chips">${chips}</div>
    </div>
    ${body}
    <div class="spacer"></div>
  </div>
  <div class="foot"><span class="ty">${foot}</span><span>clubgrafslz@gmail.com · @clubgrafslz · (98) 98157-2897</span></div>
</div></body></html>`;
}
const meta = (cells: [string, string, string][]) =>
  `<div class="meta">${cells.map(([ic, l, v]) => `<div class="m"><span class="ic">${ic}</span><div><label>${l}</label><div class="v">${v}</div></div></div>`).join('')}</div>`;
const specCell = (i: DocItem, emptyWarn: boolean) =>
  `<span class="desc">${esc(i.name)}</span>${i.spec ? `<span class="spec">${esc(i.spec)}</span>` : emptyWarn ? '<span class="spec vazio">Sem especificação: confirme medidas, material e acabamento.</span>' : ''}`;

/** Ordem de serviço: ficha da Produção. Sem valores. */
export function workOrderHtml(d: WorkOrderData): string {
  const rows = d.items.map((i, k) => `<tr>
    <td><span class="badge n">${String(k + 1).padStart(2, '0')}</span></td>
    <td>${specCell(i, true)}</td>
    <td class="ctr"><span class="pill">${esc(i.unit)}</span></td>
    <td class="num"><b>${i.quantity.toLocaleString('pt-BR')}</b></td>
    <td class="ctr"><span class="chk"></span></td></tr>`).join('');
  return shell(workOrderFileName(d), 'FICHA DE PRODUÇÃO', 'Ordem de serviço', `Nº <b>${d.orderNumber}</b> <span class="ver">· ${esc(d.stage)}</span>`, `
    ${meta([[ic0, 'Entrada', dBR(d.createdAt)], [ic1, 'Arte aprovada', d.artApprovedAt ? dBR(d.artApprovedAt) : 'Aguardando'], [ic2, 'Entregar até', d.dueDate ? dBR(d.dueDate) : 'Sem prazo']])}
    <div class="sec"><div class="h">Cliente</div><div class="client"><div class="c s12" style="grid-column:span 12"><span class="lb">Nome</span>${val(d.customerName)}</div></div></div>
    <div class="sec"><div class="h">O que produzir</div>
      <table class="items" data-d="itens"><thead><tr><th style="width:34px">Item</th><th>Produto e especificação (medidas, material, acabamento)</th><th class="ctr">Und.</th><th class="num">Qtd.</th><th class="ctr" style="width:60px">Feito</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
    <div class="sec"><div class="h">Observações para a produção</div><div class="osnote${d.notes ? '' : ' vazio'}" data-d="obs">${d.notes ? esc(d.notes) : 'Nenhuma observação.'}</div></div>
    <div class="signs">
      <div class="sign"><div class="ln"></div><div class="cap"><span>Produzido por</span><span>Data: ____/____</span></div></div>
      <div class="sign"><div class="ln"></div><div class="cap"><span>Conferido por (qualidade)</span><span>Data: ____/____</span></div></div>
    </div>
    <p class="small" style="margin-top:14px">Impresso em ${dBR(d.printedAt)} às ${tBR(d.printedAt)} por ${esc(d.printedBy)}. Uso interno: esta ficha não tem valores.</p>`, 'Confira tudo antes de entregar.');
}

/** Pedido confirmado: o que foi aprovado, para o cliente conferir antes da produção. */
export function confirmationHtml(d: ConfirmationData): string {
  const rows = d.items.map((i, k) => `<tr>
    <td><span class="badge n">${String(k + 1).padStart(2, '0')}</span></td>
    <td>${specCell(i, false)}</td>
    <td class="ctr"><span class="pill">${esc(i.unit)}</span></td>
    <td class="num">${i.quantity.toLocaleString('pt-BR')}</td>
    <td class="num sub">${brl(i.quantity * (i.unitPriceCents ?? 0))}</td></tr>`).join('');
  const open = Math.max(0, d.totalCents - d.paidCents);
  const doc = d.customer.doc ? `, ${esc(d.customer.docLabel)} ${esc(d.customer.doc)}` : '';
  return shell(confirmationFileName(d), 'CONFIRMAÇÃO DO', 'Pedido confirmado', `Nº <b>${d.orderNumber}</b>`, `
    ${meta([[ic0, 'Confirmado em', dBR(d.date)], [ic1, 'Arte aprovada', d.artApprovedAt ? dBR(d.artApprovedAt) : 'Aguardando'], [ic2, 'Entrega prevista', d.dueDate ? dBR(d.dueDate) : 'A combinar']])}
    <div class="say" data-d="declaracao">Olá, <b>${esc(d.customer.name)}</b>${doc}. Este é o resumo do que você aprovou e do que vamos produzir.
      <b>Confira com atenção:</b> se algo estiver diferente (medida, cor, texto, quantidade), avise pelo WhatsApp antes do início da produção.</div>
    <div class="sec"><div class="h">O que vamos produzir</div>
      <table class="items" data-d="itens"><thead><tr><th style="width:34px">Item</th><th>Produto e especificação</th><th class="ctr">Und.</th><th class="num">Qtd.</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${rows}</tbody></table>
      ${d.discountCents ? `<div class="isum"><span>Desconto: <b>− ${brl(d.discountCents)}</b></span></div>` : ''}
    </div>
    ${d.notes ? `<div class="sec obs"><div class="h">Combinado com você</div><ol><li>${esc(d.notes)}</li></ol></div>` : ''}
    <div class="grid2">
      <div><div class="h">Pagamento</div>
        <div class="paycfg"><span class="opt"><b>Já pago:</b> ${brl(d.paidCents)}</span><span class="opt"><b>Na retirada:</b> ${brl(open)}</span></div>
        <p class="small" style="margin:10px 0 0">${open ? 'O restante é pago na retirada (PIX, dinheiro, transferência ou cartão).' : 'Pedido já quitado. Obrigado!'}</p>
      </div>
      <div class="total">
        <div class="r"><span>Total do pedido</span><span>${brl(d.totalCents)}</span></div>
        <div class="r"><span>Já pago</span><span>${brl(d.paidCents)}</span></div>
        <div class="g"><span class="tag">FALTA</span><span class="v" data-d="falta">${brl(open)}</span></div>
      </div>
    </div>
    <p class="small" style="margin-top:14px">Emitido por ${esc(d.issuedBy)} em ${dBR(d.date)}. Prazo contado a partir da aprovação da arte. As cores podem variar levemente entre a tela e o impresso.</p>`);
}

/** Comprovante de entrega: quem retirou, quando, com espaço para assinatura. */
export function deliveryHtml(d: DeliveryData): string {
  const rows = d.items.map((i, k) => `<tr>
    <td><span class="badge n">${String(k + 1).padStart(2, '0')}</span></td>
    <td><span class="desc">${esc(i.name)}</span>${i.spec ? `<span class="spec">${esc(i.spec)}</span>` : ''}</td>
    <td class="ctr"><span class="pill">${esc(i.unit)}</span></td>
    <td class="num"><b>${i.quantity.toLocaleString('pt-BR')}</b></td></tr>`).join('');
  const open = d.totalCents !== null && d.paidCents !== null ? Math.max(0, d.totalCents - d.paidCents) : null;
  const who = d.receiver.isCustomer ? `<b>${esc(d.receiver.name)}</b>` : `<b>${esc(d.receiver.name)}</b>${d.receiver.doc ? ` (documento ${esc(d.receiver.doc)})` : ''}, em nome de <b>${esc(d.customer.name)}</b>,`;
  return shell(deliveryFileName(d), 'COMPROVANTE DE', 'Entrega', `Pedido nº <b>${d.orderNumber}</b>`, `
    ${meta([[ic0, 'Data da entrega', dBR(d.deliveredAt)], [ic1, 'Horário', tBR(d.deliveredAt)], [ic2, 'Local', esc(d.shopAddress)]])}
    <div class="say" data-d="declaracao">Eu, ${who} declaro que recebi da ClubGraf Soluções Gráficas os produtos do <b>pedido nº ${d.orderNumber}</b> listados abaixo, conferidos e em perfeitas condições.</div>
    <div class="sec"><div class="h">Produtos entregues</div>
      <table class="items" data-d="itens"><thead><tr><th style="width:34px">Item</th><th>Produto</th><th class="ctr">Und.</th><th class="num">Qtd.</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
    ${open !== null ? `<div style="margin-top:14px">${open ? `<span class="stamp warn" data-d="pagamento">FALTA PAGAR ${brl(open)}</span>` : '<span class="stamp" data-d="pagamento">PEDIDO QUITADO</span>'}</div>` : ''}
    <div class="signs">
      <div class="sign"><div class="ln"></div><div class="cap"><span>${esc(d.receiver.name)}</span><span>Quem recebeu</span></div></div>
      <div class="sign"><div class="ln"></div><div class="cap"><span>ClubGraf Soluções Gráficas</span><span>Entregue por ${esc(d.registeredBy)}</span></div></div>
    </div>
    <p class="small" style="margin-top:14px">Guarde este comprovante. Problemas no material devem ser avisados em até 7 dias pelo WhatsApp.</p>`);
}

const STATUS: Record<string, string> = { ORCAMENTO: 'Orçamento', ARTE: 'Arte', APROVACAO: 'Aprovação', PRODUCAO: 'Produção', PRONTO: 'Pronto', ENTREGUE: 'Entregue', CANCELADO: 'Cancelado' };
const BASE: Record<string, string> = { CONTRATO: 'Execução de contrato (para fazer e entregar os pedidos)', CONSENTIMENTO: 'Consentimento', OBRIGACAO_LEGAL: 'Obrigação legal' };

/** Resposta ao cliente (LGPD, art. 18 e 19): todos os dados que a gráfica tem dele. Só impresso, nunca vai para a nuvem. */
export function lgpdHtml(d: LgpdData): string {
  const c = d.customer;
  const orders = d.orders.length
    ? `<table class="items"><thead><tr><th>Pedido</th><th>Data</th><th>Produtos</th><th class="ctr">Situação</th><th class="num">Valor</th></tr></thead><tbody>${d.orders.map((o) => `<tr><td>${o.number}</td><td>${dBR(o.date)}</td><td><span class="desc">${esc(o.items)}</span></td><td class="ctr"><span class="pill">${STATUS[o.status] ?? esc(o.status)}</span></td><td class="num">${brl(o.totalCents)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="small">Nenhum pedido.</p>';
  const pays = d.payments.length
    ? `<table class="items"><thead><tr><th>Data</th><th>Descrição</th><th class="ctr">Forma</th><th class="num">Valor</th></tr></thead><tbody>${d.payments.map((p) => `<tr><td>${dBR(p.date)}</td><td><span class="desc">${esc(p.description)}</span></td><td class="ctr"><span class="pill">${esc(p.method)}</span></td><td class="num">${brl(p.amountCents)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="small">Nenhum pagamento registrado.</p>';
  const links = d.links.length
    ? `<table class="items"><thead><tr><th>Data</th><th>Documento</th><th class="ctr">Por</th><th>Situação do link</th></tr></thead><tbody>${d.links.map((l) => `<tr><td>${dBR(l.date)}</td><td>${esc(l.what)}</td><td class="ctr"><span class="pill">${esc(l.channel)}</span></td><td>${esc(l.state)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="small">Nenhum documento enviado por link.</p>';
  return shell(lgpdFileName(d), 'RESPOSTA AO TITULAR · LGPD', 'Seus dados', d.protocol ? `Protocolo <b>${esc(d.protocol)}</b>` : `Emitido em <b>${dBR(d.answeredAt)}</b>`, `
    ${meta([[ic0, 'Pedido feito em', dBR(d.requestedAt)], [ic1, 'Respondido em', dBR(d.answeredAt)], [ic2, 'Prazo da lei', '15 dias']])}
    <div class="say" data-d="declaracao">Olá, <b>${esc(c.name)}</b>. Você pediu para ver os dados que a ClubGraf tem sobre você (Lei 13.709/2018, LGPD, art. 18). Abaixo está <b>tudo</b> o que guardamos, para que usamos e com quem compartilhamos. Pedido recebido por ${esc(d.channel)}.</div>
    <div class="sec"><div class="h">1. Dados de cadastro</div>
      <div class="kv" data-d="cadastro">
        <div><span>Nome</span>${esc(c.name)}</div><div><span>${c.type === 'PJ' ? 'CNPJ' : 'CPF'}</span>${esc(c.document) || '—'}</div>
        <div><span>WhatsApp</span>${esc(c.phone) || '—'}</div><div><span>E-mail</span>${esc(c.email) || '—'}</div>
        <div><span>Cidade</span>${esc(c.city) || '—'}</div><div><span>Como conheceu a ClubGraf</span>${esc(c.origin) || '—'}</div>
        <div><span>Cliente desde</span>${dBR(c.createdAt)}</div><div><span>Promoções pelo WhatsApp</span>${d.marketingConsent ? 'Autorizou' : 'Não autorizou'}</div>
      </div>
    </div>
    <div class="sec"><div class="h">2. Para que usamos e por qual motivo legal</div>
      <ul class="lg-list"><li><b>Base legal:</b> ${esc(BASE[d.legalBasis] ?? d.legalBasis)}.</li>
      <li>Fazer orçamentos, produzir e entregar seus pedidos, emitir recibos e falar com você sobre eles.</li>
      ${d.marketingConsent ? '<li>Enviar promoções pelo WhatsApp, porque você autorizou. Você pode cancelar quando quiser.</li>' : '<li>Não enviamos promoções, porque você não autorizou.</li>'}</ul>
    </div>
    <div class="sec"><div class="h">3. Pedidos</div>${orders}</div>
    <div class="sec"><div class="h">4. Pagamentos</div>${pays}</div>
    <div class="sec"><div class="h">5. Documentos enviados por link</div>${links}
      <p class="small">Os links ficam numa caixa na nuvem só por 30 dias e depois são apagados. Na nuvem vai só o documento (com CPF mascarado), nunca o cadastro.</p></div>
    <div class="sec"><div class="h">6. Com quem compartilhamos</div>
      <ul class="lg-list"><li><b>Cloudflare</b> (caixa na nuvem): guarda por 30 dias os orçamentos e recibos enviados por link.</li>
      <li><b>Google (Gmail)</b>: entrega os e-mails com os documentos, quando enviados por e-mail.</li>
      <li><b>WhatsApp</b>: a conversa com a gráfica. Não vendemos nem repassamos seus dados a ninguém.</li></ul>
    </div>
    <div class="sec"><div class="h">7. Seus direitos</div>
      <ul class="lg-list"><li>Pedir correção de algum dado errado.</li><li>Cancelar a autorização de promoções.</li>
      <li>Pedir a exclusão: apagamos nome, documento e contatos. Valores dos pedidos ficam sem identificação, porque a lei fiscal exige guardar por 5 anos.</li>
      <li>Responsável pelos dados na ClubGraf: <b>${esc(d.encarregado.nome)}</b> · ${esc(d.encarregado.contato)}.</li></ul>
    </div>
    <div class="signs">
      <div class="sign"><div class="ln"></div><div class="cap"><span>${esc(d.answeredBy)}</span><span>ClubGraf Soluções Gráficas</span></div></div>
      <div class="sign"><div class="ln"></div><div class="cap"><span>${esc(c.name)}</span><span>Recebi em ____/____/______</span></div></div>
    </div>
    <p class="small" style="margin-top:14px">Documento pessoal e confidencial. Entregue em mãos ou por canal seguro. Não é enviado por link.</p>`, 'Seus dados, suas regras.');
}
