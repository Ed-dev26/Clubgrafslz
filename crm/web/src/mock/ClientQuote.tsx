/**
 * Página que o cliente abre pelo link do orçamento. No sistema real ela fica na "caixa na nuvem"
 * (fora do PC servidor); no protótipo é simulada aqui, lendo o que o CRM "subiu".
 */
import { useEffect, useMemo, useState } from 'react';
import { Clock, Download, FileText, MessageCircle, SearchX, ShieldCheck, X } from 'lucide-react';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import logo from '../lib/quote/logo.svg?raw';
import { quoteHtml, quoteTotals } from '../lib/quote/html';
import { readLinks, SHOP_PHONE, writeLinks, type PublishedQuote } from './quotes';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

function BackToCrm() {
  return <button className="cq-back" onClick={() => { window.location.hash = '#/pedidos'; }}>← Voltar ao CRM (protótipo)</button>;
}

export function ClientQuote({ token }: { token: string }) {
  const [rec, setRec] = useState<PublishedQuote | null | undefined>(undefined);
  const [doc, setDoc] = useState(false);

  useEffect(() => {
    const links = readLinks();
    const r = links[token] ?? null;
    // Marca "cliente abriu" (só a primeira vez e só se o link ainda vale).
    if (r && new Date(r.expiresAt) > new Date() && !r.openedAt) { r.openedAt = new Date().toISOString(); writeLinks({ ...links, [token]: r }); }
    setRec(r);
  }, [token]);

  const html = useMemo(() => (rec ? quoteHtml(rec.data) : ''), [rec]);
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
      <div className="cq"><BackToCrm />{head('Orçamento não encontrado', 'Confira se o link foi copiado inteiro.')}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><SearchX size={20} /> Não achamos este orçamento. Peça o link de novo pelo WhatsApp.</p>
          <a className="cq-btn whats" href={ask('Olá! Não consegui abrir o link do orçamento.')} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar com a ClubGraf</a>
        </div></main>
      </div>
    );
  }
  const q = rec.data;
  const t = quoteTotals(q);
  const expired = new Date(rec.expiresAt) < new Date();
  const first = q.customer.name.split(' ')[0];
  const numero = `${q.number}${q.version > 1 ? ` (versão ${q.version})` : ''}`;

  if (expired) {
    return (
      <div className="cq"><BackToCrm />{head('Este link venceu', `Orçamento nº ${numero}`)}
        <main className="cq-main"><div className="cq-card" style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, display: 'flex', gap: 8 }}><Clock size={20} /> O link ficou disponível até {dBR(rec.expiresAt)}. Por segurança, depois disso o orçamento sai da internet.</p>
          <a className="cq-btn whats" href={ask(`Olá! O link do orçamento nº ${q.number} venceu. Pode me mandar de novo?`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Pedir um orçamento atualizado</a>
        </div></main>
      </div>
    );
  }

  return (
    <div className="cq"><BackToCrm />
      {head(`Olá, ${first}!`, `Aqui está seu orçamento nº ${numero}.`)}
      <main className="cq-main">
        <div className="cq-card">
          <div className="cq-total">
            <div><div className="cq-muted">Total</div><div className="v" data-testid="cq-total">{brl(t.total)}</div></div>
            <div className="cq-muted" style={{ textAlign: 'right' }}>Válido até<br /><b style={{ color: '#16161b' }}>{dBR(q.validUntil)}</b></div>
          </div>
          {q.condition === '50' && <p className="cq-muted" style={{ margin: '8px 0 0' }}>Sinal de 50% ({brl(t.deposit)}) para confirmar e o restante na retirada.</p>}
        </div>
        <div className="cq-card">
          {q.items.map((i, k) => (
            <div className="cq-row" key={k}><span>{i.quantity}× {i.name}</span><b style={{ whiteSpace: 'nowrap' }}>{brl(i.quantity * i.unitPriceCents)}</b></div>
          ))}
          {q.discountCents > 0 && <div className="cq-row"><span>Desconto</span><b>− {brl(q.discountCents)}</b></div>}
          {q.shippingCents > 0 && <div className="cq-row"><span>Entrega</span><b>{brl(q.shippingCents)}</b></div>}
          <div className="cq-row"><span>Prazo de entrega</span><b>{q.deadline}</b></div>
        </div>
        <a className="cq-btn whats" href={ask(`Olá! Aprovo o orçamento nº ${numero} no valor de ${brl(t.total)}.`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Aprovar pelo WhatsApp</a>
        <button className="cq-btn red" onClick={() => setDoc(true)}><FileText size={18} /> Ver orçamento completo (PDF)</button>
        <a className="cq-btn" href={ask(`Olá! Tenho uma dúvida sobre o orçamento nº ${q.number}.`)} target="_blank" rel="noreferrer">Tirar uma dúvida</a>
        <p className="cq-muted" style={{ display: 'flex', gap: 6, margin: '4px 4px 0' }}>
          <ShieldCheck size={16} style={{ flex: 'none' }} /> Este link é só seu e vale até {dBR(rec.expiresAt)}. Depois disso o orçamento é apagado da internet. ClubGraf · @clubgrafslz
        </p>
      </main>
      {doc && (
        <div className="cq-doc" role="dialog" aria-label="Orçamento completo">
          <div className="bar">
            <button className="cq-btn" onClick={() => setDoc(false)}><X size={16} /> Fechar</button>
            <button className="cq-btn red" onClick={() => { const w = (document.getElementById('cq-frame') as HTMLIFrameElement | null)?.contentWindow; try { w?.print(); } catch { /* bloqueado */ } }}><Download size={16} /> Baixar PDF</button>
          </div>
          <div className="cq-doc-scroll"><ScaledSheet id="cq-frame" className="cq-sheet" html={html} title={`Orçamento nº ${numero}`} /></div>
        </div>
      )}
    </div>
  );
}
