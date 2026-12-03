/** Página que o cliente abre pelo link do pedido confirmado (no sistema real fica na "caixa na nuvem", como o orçamento). */
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, FileText, MessageCircle, SearchX, ShieldCheck, X } from 'lucide-react';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import logo from '../lib/quote/logo.svg?raw';
import { confirmationHtml } from '../lib/orderdocs/html';
import { readConfirmLinks, writeConfirmLinks, type PublishedConfirmation } from './orderdocs';
import { SHOP_PHONE } from './quotes';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dBR = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00-03:00' : iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

function BackToCrm() {
  return <button className="cq-back" onClick={() => { window.location.hash = '#/pedidos'; }}>← Voltar ao CRM (protótipo)</button>;
}

export function ClientConfirm({ token }: { token: string }) {
  const [rec, setRec] = useState<PublishedConfirmation | null | undefined>(undefined);
  const [doc, setDoc] = useState(false);
  useEffect(() => {
    const links = readConfirmLinks();
    const r = links[token] ?? null;
    if (r && new Date(r.expiresAt) > new Date() && !r.openedAt) { r.openedAt = new Date().toISOString(); writeConfirmLinks({ ...links, [token]: r }); }
    setRec(r);
  }, [token]);
  const html = useMemo(() => (rec ? confirmationHtml(rec.data) : ''), [rec]);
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
      <div className="cq"><BackToCrm />{head('Pedido não encontrado', 'Confira se o link foi copiado inteiro.')}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><SearchX size={20} /> Não achamos este pedido. Peça o link de novo pelo WhatsApp.</p>
          <a className="cq-btn whats" href={ask('Olá! Não consegui abrir o link do meu pedido.')} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar com a ClubGraf</a>
        </div></main>
      </div>
    );
  }
  const r = rec.data;
  const no = String(r.orderNumber);
  const open = Math.max(0, r.totalCents - r.paidCents);
  if (new Date(rec.expiresAt) < new Date()) {
    return (
      <div className="cq"><BackToCrm />{head('Este link venceu', `Pedido nº ${no}`)}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><Clock size={20} /> O link ficou disponível até {dBR(rec.expiresAt)}. Por segurança, depois disso o resumo sai da internet.</p>
          <a className="cq-btn whats" href={ask(`Olá! O link do pedido nº ${no} venceu. Pode me mandar de novo?`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Pedir de novo</a>
        </div></main>
      </div>
    );
  }
  return (
    <div className="cq"><BackToCrm />
      {head(`Olá, ${r.customer.name.split(' ')[0]}!`, `Seu pedido nº ${no} está confirmado. Confira o que vamos produzir.`)}
      <main className="cq-main">
        <div className="cq-card">
          <div className="cq-total">
            <div><div className="cq-muted">Entrega prevista</div><div className="v" data-testid="cc-prazo">{r.dueDate ? dBR(r.dueDate) : 'A combinar'}</div></div>
            <div className="cq-muted" style={{ textAlign: 'right' }}>Falta pagar<br /><b style={{ color: '#16161b' }}>{brl(open)}</b></div>
          </div>
          <p className="cq-muted" style={{ margin: '8px 0 0', display: 'flex', gap: 6 }}>
            {r.artApprovedAt ? <><CheckCircle2 size={16} color="#12805C" /> Arte aprovada em {dBR(r.artApprovedAt)}.</> : <>Arte aguardando sua aprovação.</>}
          </p>
        </div>
        <div className="cq-card">
          {r.items.map((i, k) => <div className="cq-row" key={k}><span>{i.quantity.toLocaleString('pt-BR')}× {i.name}{i.spec && <span className="cq-muted" style={{ display: 'block' }}>{i.spec}</span>}</span><b style={{ whiteSpace: 'nowrap' }}>{brl(i.quantity * (i.unitPriceCents ?? 0))}</b></div>)}
        </div>
        <a className="cq-btn whats" href={ask(`Olá! Conferi o pedido nº ${no}: está tudo certo.`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Está tudo certo</a>
        <a className="cq-btn" href={ask(`Olá! No pedido nº ${no} preciso mudar uma coisa: `)} target="_blank" rel="noreferrer">Quero mudar algo</a>
        <button className="cq-btn red" onClick={() => setDoc(true)}><FileText size={18} /> Ver pedido completo (PDF)</button>
        <p className="cq-muted" style={{ display: 'flex', gap: 6, margin: '4px 4px 0' }}>
          <ShieldCheck size={16} style={{ flex: 'none' }} /> Este link é só seu e vale até {dBR(rec.expiresAt)}. ClubGraf · @clubgrafslz
        </p>
      </main>
      {doc && (
        <div className="cq-doc" role="dialog" aria-label="Pedido completo">
          <div className="bar">
            <button className="cq-btn" onClick={() => setDoc(false)}><X size={16} /> Fechar</button>
            <button className="cq-btn red" onClick={() => { const w = (document.getElementById('cc-frame') as HTMLIFrameElement | null)?.contentWindow; try { w?.print(); } catch { /* bloqueado */ } }}><Download size={16} /> Baixar PDF</button>
          </div>
          <div className="cq-doc-scroll"><ScaledSheet id="cc-frame" className="cq-sheet" html={html} title={`Pedido nº ${no}`} /></div>
        </div>
      )}
    </div>
  );
}
