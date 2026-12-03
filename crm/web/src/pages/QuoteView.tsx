/** Gerador de orçamento: prévia no modelo da ClubGraf, imprimir/PDF e envio por link (WhatsApp e e-mail). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import { CheckCircle2, Clock, Copy, ExternalLink, Eye, FileText, Mail, MessageCircle, Printer, WifiOff } from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { IS_MOCK } from '../mock/config';
import { useApi } from '../lib/useApi';
import { queueBanner, queuedMessage, type SendSetup } from '../lib/queueText';
import { dateTime, date } from '../lib/format';
import { ErrorBox, Loading, Modal } from '../components/ui';
import { buildQuote, METHODS, quoteKey, VALID_DAYS, type QuoteCustomer, type QuoteOrder, type QuoteSettings } from '../lib/quote/build';
import { quoteFileName, quoteHtml, quoteTotals } from '../lib/quote/html';
import { FULL_UPFRONT_BELOW_CENTS, paymentRule } from '../lib/payment';

interface SendRow { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; version: number; status: 'ENVIADO' | 'NA_FILA'; link: string; openedAt: string | null; expiresAt: string | null }
interface QuoteInfo {
  order: QuoteOrder & { id: string; status: string };
  customer: QuoteCustomer & { phone: string | null; hasPhone: boolean };
  settings: QuoteSettings;
  versions: { version: number; at: string; by: string; totalCents: number; key: string; expiresAt: string }[];
  sends: SendRow[];
  internet: boolean;
  setup?: SendSetup;
}
interface SendResult extends QuoteInfo { status: 'ENVIADO' | 'NA_FILA'; version: number; link: string; message: string; to: string; waUrl: string | null }

// Dentro de uma moldura (protótipo publicado), abrir aba nova pode ser bloqueado: abre na mesma.
const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const toCents = (s: string) => { const t = s.replace(/\./g, '').replace(',', '.'); const n = Number(t); return t && Number.isFinite(n) ? Math.round(n * 100) : 0; };
const fromCents = (c: number) => (c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');

export function QuoteView({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { data, error, reload } = useApi<QuoteInfo>(`/api/orders/${orderId}/quote`);
  const [s, setS] = useState<QuoteSettings | null>(null);
  const [ship, setShip] = useState('');
  const [notesText, setNotesText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const [info, setInfo] = useState<QuoteInfo | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const q = info ?? data;

  useEffect(() => {
    if (data && !s) { setS(data.settings); setShip(fromCents(data.settings.shippingCents)); setNotesText(data.settings.notes.join('\n')); }
  }, [data, s]);

  const settings: QuoteSettings | null = s && { ...s, shippingCents: toCents(ship), notes: notesText.split('\n').map((n) => n.trim()).filter(Boolean) };
  // Regra da gráfica: abaixo de R$ 150 o pedido é pago todo adiantado (a tela não deixa escolher 50%).
  if (settings && q) {
    const t = q.order.items.reduce((a, i) => a + i.quantity * i.unitPriceCents, 0) - q.order.discountCents + settings.shippingCents;
    if (paymentRule(t).condition === '100') settings.condition = '100';
  }
  const last = q?.versions.at(-1);
  const preview = useMemo(() => {
    if (!q || !settings) return null;
    const draft = buildQuote(q.order, q.customer, settings, (last?.version ?? 0) + 1, new Date().toISOString());
    const same = last && last.key === quoteKey(draft, settings.validDays) && new Date(last.expiresAt) > new Date();
    const d = same ? { ...draft, version: last.version } : draft;
    return { data: d, html: quoteHtml(d), same: !!same, total: quoteTotals(d).total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, JSON.stringify(settings)]);

  async function send(channel: 'whatsapp' | 'email') {
    if (!settings) return;
    setBusy(channel); setMsg(null); setResult(null);
    try {
      const r = await api<SendResult>(`/api/orders/${orderId}/quote/send`, { method: 'POST', body: { channel, settings } });
      setInfo(r);
      setResult(r);
      if (r.status === 'NA_FILA') setMsg({ tone: 'warn', text: queuedMessage(channel, r.setup) });
      else if (channel === 'email') setMsg({ tone: 'ok', text: `E-mail enviado para ${r.to} com o link e o PDF anexado.` });
      else setMsg({ tone: 'ok', text: 'Link criado. Abra o WhatsApp: a conversa já vem com a mensagem pronta, é só apertar Enviar.' });
    } catch (e) {
      setMsg({ tone: 'error', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function print() {
    // CRM instalado: PDF pronto, feito pelo PC servidor (igual ao que o cliente recebe).
    if (!IS_MOCK) {
      if (!settings) return;
      setBusy('pdf'); setMsg(null);
      try { await openPdf(`/api/orders/${orderId}/quote/pdf`, { settings }); } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
      return;
    }
    const w = frame.current?.contentWindow;
    try {
      if (!w) throw new Error();
      w.focus();
      w.print();
    } catch {
      setMsg({ tone: 'warn', text: 'Este navegador bloqueou a impressão aqui. No CRM instalado, o botão baixa o PDF pronto.' });
    }
  }

  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); setMsg({ tone: 'ok', text: 'Link copiado.' }); } catch { setMsg({ tone: 'warn', text: `Copie o link: ${link}` }); }
  }

  const title = q ? `Orçamento do pedido #${q.order.number}` : 'Orçamento';
  return (
    <Modal title={title} onClose={onClose} wide>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {(!q || !settings || !preview) && !error ? <Loading /> : q && settings && preview && (
        <div className="quote-grid">
          <div className="form quote-side">
            <div className="quote-sum">
              <div><div className="cell-sub">Cliente</div><b>{q.customer.name}</b></div>
              <div><div className="cell-sub">Total</div><b className="num" data-testid="orc-total">{brl(preview.total)}</b></div>
              <div><div className="cell-sub">Versão</div><b>{preview.data.version}</b>{!preview.same && last && <small className="cell-sub"> (nova)</small>}</div>
            </div>
            {!preview.same && last && <div className="alert warn" role="status">O orçamento mudou depois da versão {last.version}. O próximo envio vira a versão {preview.data.version} com um link novo.</div>}
            {queueBanner(q.internet, q.setup) && <div className="alert warn" role="status"><WifiOff size={16} /> {queueBanner(q.internet, q.setup)}</div>}

            <div className="row2">
              <div className="field">
                <label htmlFor="orc-validade">Validade</label>
                <select id="orc-validade" className="input" value={settings.validDays} onChange={(e) => setS({ ...s!, validDays: Number(e.target.value) })}>
                  {VALID_DAYS.map((d) => <option key={d} value={d}>{d} dias</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="orc-entrega">Entrega (R$)</label>
                <input id="orc-entrega" className="input num" inputMode="decimal" placeholder="0,00" value={ship} onChange={(e) => setShip(e.target.value.replace(/[^\d,.]/g, ''))} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="orc-prazo">Prazo de entrega</label>
              <input id="orc-prazo" className="input" maxLength={60} value={settings.deadline} onChange={(e) => setS({ ...s!, deadline: e.target.value })} />
            </div>
            <div className="row2">
              <div className="field">
                <label htmlFor="orc-cond">Condição</label>
                <select id="orc-cond" className="input" value={preview.total < FULL_UPFRONT_BELOW_CENTS ? '100' : settings.condition} onChange={(e) => setS({ ...s!, condition: e.target.value as '50' | '100' })}>
                  <option value="50" disabled={preview.total < FULL_UPFRONT_BELOW_CENTS}>50% na encomenda + 50% na retirada</option>
                  <option value="100">100% adiantado</option>
                </select>
                {preview.total < FULL_UPFRONT_BELOW_CENTS && <small className="cell-sub" data-testid="regra-100">Pedido abaixo de R$ 150: a gráfica cobra o valor todo adiantado.</small>}
              </div>
              <div className="field">
                <label htmlFor="orc-forma">Forma de pagamento</label>
                <select id="orc-forma" className="input" value={settings.method} onChange={(e) => setS({ ...s!, method: e.target.value })}>
                  {METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <details className="quote-notes">
              <summary>Observações do orçamento ({settings.notes.length})</summary>
              <label htmlFor="orc-obs" className="cell-sub">Uma por linha. Saem numeradas no orçamento.</label>
              <textarea id="orc-obs" className="input" rows={8} value={notesText} onChange={(e) => setNotesText(e.target.value)} />
            </details>

            <div className="quote-actions">
              <button className="btn primary whats" disabled={!!busy || !q.customer.hasPhone} onClick={() => send('whatsapp')}>
                <MessageCircle size={16} /> {busy === 'whatsapp' ? 'Criando link...' : 'Enviar por WhatsApp'}
              </button>
              <button className="btn" disabled={!!busy || !q.customer.email} onClick={() => send('email')}>
                <Mail size={16} /> {busy === 'email' ? 'Enviando...' : 'Enviar por e-mail'}
              </button>
              <button className="btn" onClick={print}><Printer size={16} /> Imprimir / PDF</button>
            </div>
            {(!q.customer.hasPhone || !q.customer.email) && (
              <p className="cell-sub" style={{ margin: 0 }}>
                {!q.customer.hasPhone && 'Cliente sem WhatsApp no cadastro. '}
                {!q.customer.email && 'Cliente sem e-mail no cadastro. '}
                Para enviar, complete o cadastro em Clientes.
              </p>
            )}
            {msg && <div className={`alert ${msg.tone === 'ok' ? 'ok' : msg.tone === 'warn' ? 'warn' : 'error'}`} role={msg.tone === 'error' ? 'alert' : 'status'}>{msg.text}</div>}
            {result && result.status === 'ENVIADO' && (
              <div className="quote-result">
                {result.waUrl && <a className="btn primary whats" href={result.waUrl} target="_blank" rel="noreferrer"><MessageCircle size={16} /> Abrir WhatsApp com a mensagem</a>}
                <div className="cell-sub">Mensagem para {result.to}:</div>
                <p className="quote-msg">{result.message}</p>
                <div className="quote-link">
                  <a href={result.link} target={inFrame ? undefined : '_blank'} rel="noreferrer"><ExternalLink size={14} /> Ver como o cliente vê</a>
                  <button className="btn sm" onClick={() => copy(result.link)}><Copy size={14} /> Copiar link</button>
                </div>
              </div>
            )}

            <div>
              <div className="cell-sub" style={{ marginBottom: 6 }}>Envios</div>
              {q.sends.length === 0 ? <p className="cell-sub" style={{ margin: 0 }}>Ainda não foi enviado.</p> : (
                <ol className="timeline quote-sends">
                  {q.sends.map((x, k) => {
                    const expired = x.expiresAt && new Date(x.expiresAt) < new Date();
                    return (
                      <li key={k}>
                        <i style={{ background: x.status === 'NA_FILA' ? 'var(--warning)' : x.openedAt ? 'var(--success)' : 'var(--primary)' }} />
                        <div>
                          <div><b>{x.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</b> · versão {x.version} · {x.to}</div>
                          <div className="cell-sub">{dateTime(x.at)} · {x.by}</div>
                          <div className="cell-sub quote-state">
                            {x.status === 'NA_FILA' ? <><Clock size={13} /> Na fila (sai sozinho)</>
                              : x.openedAt ? <><Eye size={13} /> Cliente abriu em {dateTime(x.openedAt)}</>
                                : <><CheckCircle2 size={13} /> Enviado · ainda não abriu</>}
                            {x.expiresAt && x.status === 'ENVIADO' && <> · {expired ? 'link vencido' : `link vale até ${date(x.expiresAt)}`}</>}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
            <p className="cell-sub" style={{ margin: 0 }}><FileText size={13} /> No link vai só o PDF do orçamento. O CPF aparece mascarado e o telefone não aparece. O link vence em 30 dias.</p>
          </div>
          <ScaledSheet html={preview.html} title={`Prévia: ${quoteFileName(preview.data)}`} frameRef={frame} />
        </div>
      )}
    </Modal>
  );
}
