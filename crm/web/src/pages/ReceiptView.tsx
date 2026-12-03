/** Recibo de pagamento do pedido entregue: prévia no visual da ClubGraf, imprimir/PDF e envio por link (WhatsApp e e-mail). */
import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Copy, ExternalLink, Eye, FileText, HandCoins, Mail, MessageCircle, Printer, WifiOff } from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { IS_MOCK } from '../mock/config';
import { useApi } from '../lib/useApi';
import { queueBanner, queuedMessage, type SendSetup } from '../lib/queueText';
import { dateTime } from '../lib/format';
import { METHODS } from '../lib/finance';
import { METHOD_LABEL } from '../lib/format';
import { ErrorBox, Loading, Modal } from '../components/ui';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import { receiptFileName, receiptHtml, receiptNo, type ReceiptData } from '../lib/receipt/html';

interface SendRow { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; number: number; status: 'ENVIADO' | 'NA_FILA'; link: string; openedAt: string | null }
interface ReceiptInfo {
  order: { id: string; number: number; totalCents: number };
  customer: { name: string; phone: string | null; hasPhone: boolean; email: string | null };
  receipt: ReceiptData | null;
  totals: { paid: number; open: number; settled: boolean };
  canReceive: boolean;
  issued: { number: number; at: string; by: string; paidCents: number; replacedBy: number | null }[];
  sends: SendRow[];
  internet: boolean;
  setup?: SendSetup;
}
interface SendResult extends ReceiptInfo { status: 'ENVIADO' | 'NA_FILA'; link: string; message: string; to: string; waUrl: string | null }

const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function ReceiptView({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { data, error, reload } = useApi<ReceiptInfo>(`/api/orders/${orderId}/receipt`);
  const [info, setInfo] = useState<ReceiptInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const [method, setMethod] = useState('PIX');
  const frame = useRef<HTMLIFrameElement>(null);
  const r = info ?? data;
  const html = useMemo(() => (r?.receipt ? receiptHtml(r.receipt) : ''), [r]);

  async function receive() {
    setBusy('receive'); setMsg(null); setResult(null);
    try {
      const x = await api<ReceiptInfo>(`/api/orders/${orderId}/receipt/receive`, { method: 'POST', body: { method } });
      setInfo(x);
      setMsg({ tone: 'ok', text: `Pagamento de ${brl(r!.totals.open)} registrado no Financeiro (${METHOD_LABEL[method]}). O recibo já mostra o pedido quitado.` });
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
  }

  async function send(channel: 'whatsapp' | 'email') {
    setBusy(channel); setMsg(null); setResult(null);
    try {
      const x = await api<SendResult>(`/api/orders/${orderId}/receipt/send`, { method: 'POST', body: { channel } });
      setInfo(x); setResult(x);
      if (x.status === 'NA_FILA') setMsg({ tone: 'warn', text: queuedMessage(channel, x.setup) });
      else if (channel === 'email') setMsg({ tone: 'ok', text: `E-mail enviado para ${x.to} com o link e o PDF do recibo anexado.` });
      else setMsg({ tone: 'ok', text: 'Link criado. Abra o WhatsApp: a conversa já vem com a mensagem pronta, é só apertar Enviar.' });
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
  }

  async function print() {
    // CRM instalado: PDF pronto, feito pelo PC servidor (igual ao que o cliente recebe).
    if (!IS_MOCK) {
      try { await openPdf(`/api/orders/${orderId}/receipt/pdf`); } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
      return;
    }
    const w = frame.current?.contentWindow;
    try { if (!w) throw new Error(); w.focus(); w.print(); } catch { setMsg({ tone: 'warn', text: 'Este navegador bloqueou a impressão aqui. No CRM instalado, o botão baixa o PDF pronto.' }); }
  }
  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); setMsg({ tone: 'ok', text: 'Link copiado.' }); } catch { setMsg({ tone: 'warn', text: `Copie o link: ${link}` }); }
  }

  return (
    <Modal title={r ? `Recibo do pedido #${r.order.number}` : 'Recibo'} onClose={onClose} wide>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!r && !error ? <Loading /> : r && (
        <div className="quote-grid">
          <div className="form quote-side">
            <div className="quote-sum">
              <div><div className="cell-sub">Cliente</div><b>{r.customer.name}</b></div>
              <div><div className="cell-sub">Recebido</div><b className="num" data-testid="rec-pago">{brl(r.totals.paid)}</b></div>
              <div><div className="cell-sub">Recibo</div><b>{r.receipt ? `Nº ${receiptNo(r.receipt.number)}` : '—'}</b></div>
            </div>
            {queueBanner(r.internet, r.setup) && <div className="alert warn" role="status"><WifiOff size={16} /> {queueBanner(r.internet, r.setup)}</div>}

            {r.totals.open > 0 && (
              <div className={`alert ${r.totals.paid ? 'warn' : 'error'}`} role="status" style={{ display: 'grid', gap: 10 }}>
                <span>
                  {r.totals.paid
                    ? <>Falta receber <b>{brl(r.totals.open)}</b> deste pedido. O recibo sai como <b>pagamento parcial</b>.</>
                    : <><b>Nenhum pagamento lançado</b> neste pedido ({brl(r.order.totalCents)}). O recibo só sai depois do pagamento.</>}
                  {!r.canReceive && ' Peça ao Financeiro para dar baixa.'}
                </span>
                {r.canReceive && (
                  <div className="rc-receive">
                    <label htmlFor="rec-forma" className="cell-sub">Recebeu agora? Forma:</label>
                    <select id="rec-forma" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                      {METHODS.map((x) => <option key={x} value={x}>{METHOD_LABEL[x]}</option>)}
                    </select>
                    <button className="btn primary" disabled={!!busy} onClick={receive}><HandCoins size={16} /> {busy === 'receive' ? 'Registrando...' : `Registrar ${brl(r.totals.open)}`}</button>
                  </div>
                )}
              </div>
            )}
            {r.receipt && r.totals.settled && <div className="alert ok" role="status"><CheckCircle2 size={16} /> Pedido quitado. O recibo está pronto para enviar ou imprimir.</div>}

            {r.receipt && (
              <>
                <div className="quote-actions">
                  <button className="btn primary whats" disabled={!!busy || !r.customer.hasPhone} onClick={() => send('whatsapp')}>
                    <MessageCircle size={16} /> {busy === 'whatsapp' ? 'Criando link...' : 'Enviar por WhatsApp'}
                  </button>
                  <button className="btn" disabled={!!busy || !r.customer.email} onClick={() => send('email')}>
                    <Mail size={16} /> {busy === 'email' ? 'Enviando...' : 'Enviar por e-mail'}
                  </button>
                  <button className="btn" onClick={print}><Printer size={16} /> Imprimir / PDF</button>
                </div>
                {(!r.customer.hasPhone || !r.customer.email) && (
                  <p className="cell-sub" style={{ margin: 0 }}>
                    {!r.customer.hasPhone && 'Cliente sem WhatsApp no cadastro. '}
                    {!r.customer.email && 'Cliente sem e-mail no cadastro. '}
                    Para enviar, complete o cadastro em Clientes.
                  </p>
                )}
              </>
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

            {r.issued.length > 0 && (
              <div>
                <div className="cell-sub" style={{ marginBottom: 6 }}>Recibos deste pedido</div>
                <ol className="timeline quote-sends">
                  {r.issued.map((x) => (
                    <li key={x.number}>
                      <i style={{ background: x.replacedBy ? 'var(--muted)' : 'var(--success)' }} />
                      <div>
                        <div><b>Nº {receiptNo(x.number)}</b> · {brl(x.paidCents)}{x.replacedBy ? ` · substituído pelo nº ${receiptNo(x.replacedBy)}` : ''}</div>
                        <div className="cell-sub">{dateTime(x.at)} · {x.by}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {r.sends.length > 0 && (
              <div>
                <div className="cell-sub" style={{ marginBottom: 6 }}>Envios</div>
                <ol className="timeline quote-sends">
                  {r.sends.map((x, k) => (
                    <li key={k}>
                      <i style={{ background: x.status === 'NA_FILA' ? 'var(--warning)' : x.openedAt ? 'var(--success)' : 'var(--primary)' }} />
                      <div>
                        <div><b>{x.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</b> · recibo nº {receiptNo(x.number)} · {x.to}</div>
                        <div className="cell-sub">{dateTime(x.at)} · {x.by}</div>
                        <div className="cell-sub quote-state">
                          {x.status === 'NA_FILA' ? <><Clock size={13} /> Na fila (sai sozinho)</> : x.openedAt ? <><Eye size={13} /> Cliente abriu em {dateTime(x.openedAt)}</> : <><CheckCircle2 size={13} /> Enviado · ainda não abriu</>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <p className="cell-sub" style={{ margin: 0 }}><FileText size={13} /> Os valores vêm do Financeiro (pagamentos já recebidos deste pedido). Se um pagamento mudar, o próximo recibo ganha número novo e diz qual substitui. O link vence em 30 dias.</p>
          </div>
          {r.receipt
            ? <ScaledSheet html={html} title={`Prévia: ${receiptFileName(r.receipt)}`} frameRef={frame} />
            : <div className="quote-preview rc-empty"><HandCoins size={30} /><p>A prévia do recibo aparece aqui depois que o pagamento for lançado.</p></div>}
        </div>
      )}
    </Modal>
  );
}
