/** Página que o cliente abre pelo link do recibo (no sistema real fica na "caixa na nuvem", como o orçamento). */
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, FileText, MessageCircle, SearchX, ShieldCheck, X } from 'lucide-react';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import logo from '../lib/quote/logo.svg?raw';
import { receiptHtml, receiptNo, receiptTotals } from '../lib/receipt/html';
import { readReceiptLinks, writeReceiptLinks, type PublishedReceipt } from './receipts';
import { SHOP_PHONE } from './quotes';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dBR = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00-03:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

function BackToCrm() {
  return <button className="cq-back" onClick={() => { window.location.hash = '#/pedidos'; }}>← Voltar ao CRM (protótipo)</button>;
}

export function ClientReceipt({ token }: { token: string }) {
  const [rec, setRec] = useState<PublishedReceipt | null | undefined>(undefined);
  const [doc, setDoc] = useState(false);
  useEffect(() => {
    const links = readReceiptLinks();
    const r = links[token] ?? null;
    if (r && new Date(r.expiresAt) > new Date() && !r.openedAt) { r.openedAt = new Date().toISOString(); writeReceiptLinks({ ...links, [token]: r }); }
    setRec(r);
  }, [token]);
  const html = useMemo(() => (rec ? receiptHtml(rec.data) : ''), [rec]);
  if (rec === undefined) return null;

  const head = (title: string, sub: string) => (
    <div className="cq-top"><div className="in">
      <span className="logo" dangerouslySetInnerHTML={{ __html: logo }} aria-label="ClubGraf" role="img" />
      <h1>{title}</h1><p>{sub}</p>
    </div></div>
  );
  const ask = (text: string) => `https://wa.me/${SHOP_PHONE}?text=${encodeURIComponent(text)}`;

  if (!rec) {
    return (
      <div className="cq"><BackToCrm />{head('Recibo não encontrado', 'Confira se o link foi copiado inteiro.')}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><SearchX size={20} /> Não achamos este recibo. Peça o link de novo pelo WhatsApp.</p>
          <a className="cq-btn whats" href={ask('Olá! Não consegui abrir o link do recibo.')} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar com a ClubGraf</a>
        </div></main>
      </div>
    );
  }
  const r = rec.data;
  const t = receiptTotals(r);
  const no = receiptNo(r.number);
  if (new Date(rec.expiresAt) < new Date()) {
    return (
      <div className="cq"><BackToCrm />{head('Este link venceu', `Recibo nº ${no}`)}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><Clock size={20} /> O link ficou disponível até {dBR(rec.expiresAt)}. Por segurança, depois disso o recibo sai da internet.</p>
          <a className="cq-btn whats" href={ask(`Olá! O link do recibo nº ${no} venceu. Pode me mandar de novo?`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Pedir o recibo de novo</a>
        </div></main>
      </div>
    );
  }
  return (
    <div className="cq"><BackToCrm />
      {head(`Olá, ${r.customer.name.split(' ')[0]}!`, `Aqui está seu recibo nº ${no}, do pedido nº ${r.orderNumber}.`)}
      <main className="cq-main">
        <div className="cq-card">
          <div className="cq-total">
            <div><div className="cq-muted">Recebemos</div><div className="v" data-testid="cr-pago">{brl(t.paid)}</div></div>
            <div className="cq-muted" style={{ textAlign: 'right' }}>Emitido em<br /><b style={{ color: '#16161b' }}>{dBR(r.date)}</b></div>
          </div>
          <p className="cq-muted" style={{ margin: '8px 0 0', display: 'flex', gap: 6 }}>
            {t.settled ? <><CheckCircle2 size={16} color="#12805C" /> Pedido quitado. Obrigado!</> : <>Pagamento parcial. Falta {brl(t.open)} deste pedido.</>}
          </p>
        </div>
        <div className="cq-card">
          {r.payments.map((p, k) => <div className="cq-row" key={k}><span>{dBR(p.date)} · {p.method}</span><b style={{ whiteSpace: 'nowrap' }}>{brl(p.amountCents)}</b></div>)}
        </div>
        <button className="cq-btn red" onClick={() => setDoc(true)}><FileText size={18} /> Ver recibo completo (PDF)</button>
        <a className="cq-btn" href={ask(`Olá! Tenho uma dúvida sobre o recibo nº ${no}.`)} target="_blank" rel="noreferrer">Tirar uma dúvida</a>
        <p className="cq-muted" style={{ display: 'flex', gap: 6, margin: '4px 4px 0' }}>
          <ShieldCheck size={16} style={{ flex: 'none' }} /> Este link é só seu e vale até {dBR(rec.expiresAt)}. Baixe o PDF para guardar. ClubGraf · @clubgrafslz
        </p>
      </main>
      {doc && (
        <div className="cq-doc" role="dialog" aria-label="Recibo completo">
          <div className="bar">
            <button className="cq-btn" onClick={() => setDoc(false)}><X size={16} /> Fechar</button>
            <button className="cq-btn red" onClick={() => { const w = (document.getElementById('cr-frame') as HTMLIFrameElement | null)?.contentWindow; try { w?.print(); } catch { /* bloqueado */ } }}><Download size={16} /> Baixar PDF</button>
          </div>
          <div className="cq-doc-scroll"><ScaledSheet id="cr-frame" className="cq-sheet" html={html} title={`Recibo nº ${no}`} /></div>
        </div>
      )}
    </div>
  );
}
