/** Documentos do pedido: ordem de serviço (Produção), pedido confirmado (cliente) e comprovante de entrega. */
import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, Clock, Copy, ExternalLink, Eye, Mail, MessageCircle, PackageCheck, Printer, Save, ShieldCheck, WifiOff } from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { IS_MOCK } from '../mock/config';
import { useApi } from '../lib/useApi';
import { queueBanner, queuedMessage, type SendSetup } from '../lib/queueText';
import { dateTime } from '../lib/format';
import { maskDocument } from '../lib/documents';
import { ErrorBox, Loading, Modal } from '../components/ui';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import { docForQuote } from '../lib/quote/build';
import {
  confirmationFileName, confirmationHtml, deliveryFileName, deliveryHtml, workOrderFileName, workOrderHtml,
  type ConfirmationData, type DeliveryData, type WorkOrderData,
} from '../lib/orderdocs/html';

type Kind = 'os' | 'confirmacao' | 'entrega';
interface SendRow { at: string; by: string; channel: 'whatsapp' | 'email'; to: string; status: 'ENVIADO' | 'NA_FILA'; link: string; openedAt: string | null }
interface DocsInfo {
  order: { id: string; number: number; status: string; items: { name: string; quantity: number }[] };
  customer: { name: string; hasPhone: boolean; email: string | null };
  canEdit: boolean;
  sheet: { specs: (string | null)[]; notes: string | null; savedBy: string | null; savedAt: string | null; fromProduct: boolean };
  workOrder: WorkOrderData | null;
  confirmation: ConfirmationData | null; confirmationWhy: string | null;
  delivery: DeliveryData | null; deliveryWhy: string | null; canDeliver: boolean;
  sends: SendRow[];
  internet: boolean;
  setup?: SendSetup;
}
interface SendResult extends DocsInfo { status: 'ENVIADO' | 'NA_FILA'; link: string; message: string; to: string; waUrl: string | null }

const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
const firstTab = (status: string): Kind => (status === 'PRONTO' || status === 'ENTREGUE' ? 'entrega' : status === 'APROVACAO' ? 'confirmacao' : 'os');

export function OrderDocs({ orderId, onClose, onChanged }: { orderId: string; onClose: () => void; onChanged?: (msg: string) => void }) {
  const { data, error, reload } = useApi<DocsInfo>(`/api/orders/${orderId}/docs`);
  const [info, setInfo] = useState<DocsInfo | null>(null);
  const d = info ?? data;
  const [tab, setTab] = useState<Kind | null>(null);
  const kind = tab ?? (d ? firstTab(d.order.status) : 'os');
  const [specs, setSpecs] = useState<string[] | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const [isCustomer, setIsCustomer] = useState(true);
  const [rName, setRName] = useState('');
  const [rDoc, setRDoc] = useState('');
  const [delivered, setDelivered] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  // Avisa a tela de pedidos só ao fechar, para não fechar este documento no meio da entrega.
  const close = () => { if (delivered) onChanged?.(delivered); onClose(); };

  const curSpecs = specs ?? d?.sheet.specs.map((s) => s ?? '') ?? [];
  const curNotes = notes ?? d?.sheet.notes ?? '';
  const dirty = !!d && (specs !== null || notes !== null) && (JSON.stringify(curSpecs) !== JSON.stringify(d.sheet.specs.map((s) => s ?? '')) || curNotes !== (d.sheet.notes ?? ''));

  const html = useMemo(() => {
    if (!d) return '';
    if (kind === 'os' && d.workOrder) {
      return workOrderHtml({ ...d.workOrder, notes: curNotes.trim() || null, items: d.workOrder.items.map((i, k) => ({ ...i, spec: curSpecs[k]?.trim() || null })) });
    }
    if (kind === 'confirmacao' && d.confirmation) return confirmationHtml(d.confirmation);
    if (kind === 'entrega') {
      if (d.delivery) return deliveryHtml(d.delivery);
      if (d.canDeliver && d.workOrder) {
        // Prévia antes de registrar: mostra como vai sair com o nome de quem está retirando.
        const name = isCustomer ? d.customer.name : rName.trim() || '__________________';
        return deliveryHtml({ orderNumber: d.order.number, customer: { name: d.customer.name, doc: null, docLabel: 'CPF', city: null }, items: d.workOrder.items, deliveredAt: new Date().toISOString(), receiver: { name, doc: !isCustomer && rDoc.replace(/\D/g, '').length === 11 ? docForQuote({ type: 'PF', document: rDoc }).doc : null, isCustomer }, totalCents: null, paidCents: null, registeredBy: '—', shopAddress: 'São Luís - MA' });
      }
    }
    return '';
  }, [d, kind, curSpecs, curNotes, isCustomer, rName, rDoc]);

  const fileName = !d ? '' : kind === 'os' ? workOrderFileName({ orderNumber: d.order.number }) : kind === 'confirmacao' && d.confirmation ? confirmationFileName(d.confirmation) : d.delivery ? deliveryFileName(d.delivery) : 'Comprovante';

  function go(k: Kind) { setTab(k); setMsg(null); setResult(null); }

  async function saveSheet() {
    setBusy('sheet'); setMsg(null);
    try {
      const x = await api<DocsInfo>(`/api/orders/${orderId}/docs/sheet`, { method: 'PUT', body: { specs: curSpecs, notes: curNotes } });
      setInfo(x); setSpecs(null); setNotes(null);
      setMsg({ tone: 'ok', text: 'Ficha salva. A ordem de serviço e a confirmação do cliente já usam estas especificações.' });
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
  }

  async function deliver() {
    setBusy('deliver'); setMsg(null);
    try {
      const wasReady = d?.order.status === 'PRONTO';
      setTab('entrega');
      const x = await api<DocsInfo>(`/api/orders/${orderId}/docs/delivery`, { method: 'POST', body: { isCustomer, receiverName: rName, receiverDoc: rDoc } });
      setInfo(x);
      setMsg({ tone: 'ok', text: wasReady ? 'Entrega registrada e o pedido foi para Entregue. Imprima o comprovante para a pessoa assinar.' : 'Entrega registrada. Imprima o comprovante para a pessoa assinar.' });
      setDelivered(`Pedido #${x.order.number} entregue para ${x.delivery?.receiver.name ?? 'o cliente'}.`);
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
  }

  async function send(channel: 'whatsapp' | 'email') {
    setBusy(channel); setMsg(null); setResult(null);
    try {
      const x = await api<SendResult>(`/api/orders/${orderId}/docs/confirmation/send`, { method: 'POST', body: { channel } });
      setInfo(x); setResult(x);
      if (x.status === 'NA_FILA') setMsg({ tone: 'warn', text: queuedMessage(channel, x.setup) });
      else if (channel === 'email') setMsg({ tone: 'ok', text: `E-mail enviado para ${x.to} com o link e o PDF do pedido confirmado.` });
      else setMsg({ tone: 'ok', text: 'Link criado. Abra o WhatsApp: a conversa já vem com a mensagem pronta, é só apertar Enviar.' });
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(null); }
  }

  async function print() {
    if (kind === 'os' && dirty) { setMsg({ tone: 'warn', text: 'Salve a ficha antes de imprimir, para a Produção receber a versão certa.' }); return; }
    if (!IS_MOCK) {
      try { await openPdf(`/api/orders/${orderId}/docs/${kind}/pdf`); } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
      return;
    }
    const w = frame.current?.contentWindow;
    try { if (!w) throw new Error(); w.focus(); w.print(); } catch { setMsg({ tone: 'warn', text: 'Este navegador bloqueou a impressão aqui. No CRM instalado, o botão baixa o PDF pronto.' }); }
  }
  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); setMsg({ tone: 'ok', text: 'Link copiado.' }); } catch { setMsg({ tone: 'warn', text: `Copie o link: ${link}` }); }
  }

  const tabs: [Kind, string][] = [['os', 'Ordem de serviço'], ...(d?.canEdit ? [['confirmacao', 'Pedido confirmado'] as [Kind, string]] : []), ['entrega', 'Comprovante de entrega']];

  return (
    <Modal title={d ? `Documentos do pedido #${d.order.number}` : 'Documentos do pedido'} onClose={close} wide>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!d && !error ? <Loading /> : d && (
        <>
          <div className="tabs doc-tabs" role="tablist" aria-label="Documento">
            {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}
          </div>
          <div className="quote-grid">
            <div className="form quote-side">
              {kind === 'confirmacao' && queueBanner(d.internet, d.setup) && <div className="alert warn" role="status"><WifiOff size={16} /> {queueBanner(d.internet, d.setup)}</div>}

              {kind === 'os' && (
                <>
                  <p className="cell-sub" style={{ margin: 0 }}><ClipboardList size={13} /> Ficha para a Produção: o que fazer, medidas, material e acabamento. <b>Não mostra valores.</b></p>
                  {d.sheet.fromProduct && d.canEdit && <div className="alert warn" role="status">Especificações vieram da descrição padrão de cada produto. Confira e salve.</div>}
                  {d.order.items.map((it, k) => (
                    <div className="field" key={k}>
                      <label htmlFor={`os-spec-${k}`}>{it.quantity}× {it.name}</label>
                      <textarea id={`os-spec-${k}`} className="input" rows={2} maxLength={300} readOnly={!d.canEdit} placeholder="Ex.: 9×5 cm, couché 300 g, frente e verso, laminação fosca"
                        value={curSpecs[k] ?? ''} onChange={(e) => { const n = [...curSpecs]; n[k] = e.target.value; setSpecs(n); }} />
                    </div>
                  ))}
                  <div className="field">
                    <label htmlFor="os-obs">Observações para a produção</label>
                    <textarea id="os-obs" className="input" rows={3} maxLength={600} readOnly={!d.canEdit} placeholder="Ex.: cor azul royal, conferir texto com o cliente" value={curNotes} onChange={(e) => setNotes(e.target.value)} />
                  </div>
                  <div className="quote-actions">
                    {d.canEdit && <button className="btn primary" disabled={!!busy || !dirty} onClick={saveSheet}><Save size={16} /> {busy === 'sheet' ? 'Salvando...' : 'Salvar ficha'}</button>}
                    <button className="btn" onClick={print}><Printer size={16} /> Imprimir / PDF</button>
                  </div>
                  {d.sheet.savedBy && <p className="cell-sub" style={{ margin: 0 }}>Ficha salva por {d.sheet.savedBy} em {dateTime(d.sheet.savedAt)}.</p>}
                </>
              )}

              {kind === 'confirmacao' && (!d.confirmation ? (
                <div className="alert warn" role="status">{d.confirmationWhy}</div>
              ) : (
                <>
                  <p className="cell-sub" style={{ margin: 0 }}>Resumo do que o cliente aprovou (medidas, quantidade, prazo e pagamento). Evita o "não foi isso que pedi".</p>
                  {d.sheet.fromProduct && <div className="alert warn" role="status">A ficha ainda não foi conferida. Revise as especificações na aba Ordem de serviço antes de enviar.</div>}
                  <div className="quote-actions">
                    <button className="btn primary whats" disabled={!!busy || !d.customer.hasPhone} onClick={() => send('whatsapp')}><MessageCircle size={16} /> {busy === 'whatsapp' ? 'Criando link...' : 'Enviar por WhatsApp'}</button>
                    <button className="btn" disabled={!!busy || !d.customer.email} onClick={() => send('email')}><Mail size={16} /> {busy === 'email' ? 'Enviando...' : 'Enviar por e-mail'}</button>
                    <button className="btn" onClick={print}><Printer size={16} /> Imprimir / PDF</button>
                  </div>
                  {(!d.customer.hasPhone || !d.customer.email) && (
                    <p className="cell-sub" style={{ margin: 0 }}>{!d.customer.hasPhone && 'Cliente sem WhatsApp no cadastro. '}{!d.customer.email && 'Cliente sem e-mail no cadastro. '}Para enviar, complete o cadastro em Clientes.</p>
                  )}
                </>
              ))}

              {kind === 'entrega' && (d.delivery ? (
                <>
                  <div className="alert ok" role="status"><PackageCheck size={16} /> Entregue para <b>{d.delivery.receiver.name}</b> em {dateTime(d.delivery.deliveredAt)}.</div>
                  <div className="quote-actions"><button className="btn primary" onClick={print}><Printer size={16} /> Imprimir para assinar</button></div>
                  <p className="cell-sub" style={{ margin: 0 }}>Imprima, peça a assinatura de quem retirou e guarde junto com o pedido.</p>
                </>
              ) : d.canDeliver ? (
                <>
                  <p className="cell-sub" style={{ margin: 0 }}>Quem está retirando o pedido?</p>
                  <div className="tabs" role="group" aria-label="Quem retira">
                    <button type="button" aria-pressed={isCustomer} className={isCustomer ? 'on' : ''} onClick={() => setIsCustomer(true)}>O próprio cliente</button>
                    <button type="button" aria-pressed={!isCustomer} className={!isCustomer ? 'on' : ''} onClick={() => setIsCustomer(false)}>Outra pessoa</button>
                  </div>
                  {!isCustomer && (
                    <div className="row2">
                      <div className="field"><label htmlFor="ent-nome">Nome de quem retira</label><input id="ent-nome" className="input" value={rName} onChange={(e) => setRName(e.target.value)} /></div>
                      <div className="field"><label htmlFor="ent-doc">CPF (opcional)</label><input id="ent-doc" className="input num" inputMode="numeric" placeholder="000.000.000-00" value={rDoc} onChange={(e) => setRDoc(maskDocument(e.target.value, 'PF'))} /></div>
                    </div>
                  )}
                  {!isCustomer && <p className="cell-sub" style={{ margin: 0 }}><ShieldCheck size={13} /> O CPF fica guardado mascarado (***.456.789-**), só para identificar.</p>}
                  <div className="quote-actions">
                    <button className="btn primary" disabled={!!busy || (!isCustomer && rName.trim().length < 3)} onClick={deliver}>
                      <PackageCheck size={16} /> {busy === 'deliver' ? 'Registrando...' : d.order.status === 'PRONTO' ? 'Registrar entrega (pedido vai para Entregue)' : 'Registrar entrega'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="alert warn" role="status">{d.deliveryWhy ?? 'Só o Atendimento registra a entrega.'}</div>
              ))}

              {msg && <div className={`alert ${msg.tone === 'ok' ? 'ok' : msg.tone === 'warn' ? 'warn' : 'error'}`} role={msg.tone === 'error' ? 'alert' : 'status'}>{msg.text}</div>}
              {kind === 'confirmacao' && result && result.status === 'ENVIADO' && (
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
              {kind === 'confirmacao' && d.sends.length > 0 && (
                <div>
                  <div className="cell-sub" style={{ marginBottom: 6 }}>Envios</div>
                  <ol className="timeline quote-sends">
                    {d.sends.map((x, k) => (
                      <li key={k}>
                        <i style={{ background: x.status === 'NA_FILA' ? 'var(--warning)' : x.openedAt ? 'var(--success)' : 'var(--primary)' }} />
                        <div>
                          <div><b>{x.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</b> · {x.to}</div>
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
            </div>
            {html
              ? <ScaledSheet html={html} title={`Prévia: ${fileName}`} frameRef={frame} />
              : <div className="quote-preview rc-empty"><ClipboardList size={30} /><p>A prévia aparece aqui quando o documento estiver disponível.</p></div>}
          </div>
        </>
      )}
    </Modal>
  );
}
