import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Ban, ChevronRight, ClipboardList, FileText, Plus, ReceiptText, RotateCcw, Search, Trash2, UserPlus, X } from 'lucide-react';
import { maskPhone, onlyDigits, phoneProblem } from '../lib/documents';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date, dateTime, STATUS_LABEL } from '../lib/format';
import { allowedMoves, FLOW, isBack } from '../lib/orderFlow';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';
import { QuoteView } from './QuoteView';
import { ORIGINS } from '../lib/origins';
import { ReceiptView } from './ReceiptView';
import { areaLabel, calcArea, discountFor, discountLimit, isM2, metersLabel, MIN_M2_CENTS, parseMeters, STD_DISCOUNT_PCT } from '../lib/area';
import { OrderDocs } from './OrderDocs';

interface Order {
  id: string;
  number: number;
  status: string;
  totalCents?: number;
  subtotalCents?: number;
  discountCents?: number;
  discountReason?: string | null;
  dueDate: string | null;
  notes: string | null;
  createdAt: string;
  customer: { id: string; name: string };
  items: { productId?: string; quantity: number; unitPriceCents?: number; product: { name: string }; widthCm?: number; heightCm?: number }[];
}
/** Pedido novo já preenchido: repetir um pedido antigo ou atender um lembrete de recompra. */
export interface OrderStart { customer: { id: string; name: string }; items: { productId: string; quantity: number; name?: string; widthCm?: number; heightCm?: number }[]; from?: number; reason?: string }
type OrderDetail = Order & { deposit?: { rule: { short: string; label: string; depositCents: number }; paidCents: number; missingCents: number }; history: { at: string; userName: string; from: string | null; to: string; note?: string | null }[] };
interface Product { id: string; name: string; category: string; unit?: string; priceCents: number | null; costCents?: number | null; leadDays: number }
type ItemState = { productId: string; quantity: number; w?: string; h?: string };
const cmToField = (cm?: number) => (cm ? metersLabel(cm) : '');

const COLORS: Record<string, string> = { ORCAMENTO: '#6B7390', ARTE: '#7A5AF8', APROVACAO: '#F79009', PRODUCAO: '#1F4BFF', PRONTO: '#12B76A', ENTREGUE: '#0B1433', CANCELADO: '#F04438' };
const startOfToday = () => new Date(new Date().toDateString());
const isLate = (o: Order) => !!o.dueDate && new Date(o.dueDate) < startOfToday() && o.status !== 'ENTREGUE' && o.status !== 'CANCELADO';
const shortDate = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '');
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Orders() {
  const { can, me } = useAuth();
  const perms = me?.permissions ?? [];
  const showMoney = can('pedidos:editar');
  const { data, error, loading, reload } = useApi<{ total: number; rows: Order[] }>('/api/orders?quadro=1');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [onlyLate, setOnlyLate] = useState(false);
  const [mobileStage, setMobileStage] = useState<string>('ORCAMENTO');
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = norm(busca.trim().replace(/^#/, ''));
    return (data?.rows ?? []).filter((o) => (!q || String(o.number).includes(q) || norm(o.customer.name).includes(q)) && (!onlyLate || isLate(o)));
  }, [data, busca, onlyLate]);
  const lateCount = (data?.rows ?? []).filter(isLate).length;

  async function quickMove(o: Order, to: string) {
    setErr(null);
    try {
      await api(`/api/orders/${o.id}/status`, { method: 'PATCH', body: { status: to } });
      setNotice(`Pedido #${o.number} foi para ${STATUS_LABEL[to]}.`);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <>
      <PageHead title="Pedidos" subtitle="Do orçamento à entrega. Clique no pedido para ver tudo.">
        <div className="search">
          <Search size={16} />
          <input id="busca-pedidos" className="input" type="search" aria-label="Buscar pedido" placeholder="Número ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {can('pedidos:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo pedido</button>}
      </PageHead>

      {lateCount > 0 && (
        <button className={`late-strip${onlyLate ? ' on' : ''}`} onClick={() => setOnlyLate((v) => !v)} aria-pressed={onlyLate}>
          <AlertTriangle size={17} />
          <span><b>{lateCount} {lateCount === 1 ? 'pedido está' : 'pedidos estão'} com prazo vencido.</b> {onlyLate ? 'Mostrando só os atrasados. Clique para ver todos.' : 'Clique para ver só esses.'}</span>
        </button>
      )}
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 12 }}>{notice}</div>}
      {err && <div className="alert error" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
      {error && <ErrorBox message={error} onRetry={reload} />}

      {!error && (loading && !data ? <Loading /> : data && !data.rows.length ? (
        <div className="card empty">
          <ClipboardList size={28} />
          <div style={{ margin: '8px 0 12px' }}>Nenhum pedido ainda.</div>
          {can('pedidos:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Criar o primeiro pedido</button>}
        </div>
      ) : (
        <>
          <div className="stage-tabs" role="tablist" aria-label="Etapa">
            {FLOW.map((st) => (
              <button key={st} role="tab" aria-selected={mobileStage === st} className={mobileStage === st ? 'on' : ''} onClick={() => setMobileStage(st)}>
                {STATUS_LABEL[st]} <span>{rows.filter((o) => o.status === st).length}</span>
              </button>
            ))}
          </div>
          <div className="kanban">
            {FLOW.map((st) => {
              const all = rows.filter((o) => o.status === st);
              const list = all.slice(0, st === 'ENTREGUE' ? 12 : 200);
              return (
                <section className={`kcol${mobileStage === st ? ' mobile-on' : ''}`} key={st} aria-label={STATUS_LABEL[st]}>
                  <div className="kcol-head">
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[st] }} />{STATUS_LABEL[st]}</span>
                    <span className="badge">{all.length}</span>
                  </div>
                  {list.map((o) => {
                    const late = isLate(o);
                    const fwd = allowedMoves(o.status, perms).find((s) => s !== 'CANCELADO' && !isBack(o.status, s));
                    return (
                      <article className={`kcard${late ? ' late' : ''}`} key={o.id}>
                        <button className="kcard-open" onClick={() => setOpenId(o.id)} aria-label={`Abrir pedido ${o.number} de ${o.customer.name}`}>
                          <div className="n">#{o.number} · {date(o.createdAt)}</div>
                          <div className="c">{o.customer.name}</div>
                          <div className="items">{o.items.map((i) => `${i.quantity}× ${i.product.name}`).join(', ')}</div>
                        </button>
                        <div className="foot">
                          {showMoney && o.totalCents !== undefined ? <b className="num">{brl(o.totalCents)}</b> : <span />}
                          {fwd && (
                            <button className="icon-btn" title={`Mover para ${STATUS_LABEL[fwd]}`} aria-label={`Mover pedido ${o.number} para ${STATUS_LABEL[fwd]}`} onClick={() => quickMove(o, fwd)}><ChevronRight size={18} /></button>
                          )}
                        </div>
                        {late ? <Badge tone="bad">Atrasado · era {shortDate(o.dueDate)}</Badge> : o.dueDate && st !== 'ENTREGUE' ? <div className="cell-sub">Prazo: {date(o.dueDate)}</div> : null}
                      </article>
                    );
                  })}
                  {!list.length && <div className="cell-sub" style={{ textAlign: 'center', padding: 20 }}>{busca || onlyLate ? 'Nenhum aqui' : 'Vazio'}</div>}
                </section>
              );
            })}
          </div>
        </>
      ))}
      {creating && <NewOrder onClose={() => setCreating(false)} onSaved={(o) => { setCreating(false); setNotice(`Pedido #${o.number} criado como Orçamento.`); reload(); }} />}
      {openId && <OrderView id={openId} showMoney={showMoney} onClose={() => setOpenId(null)} onChanged={(msg) => { setNotice(msg); reload(); }} />}
    </>
  );
}

function OrderView({ id, showMoney, onClose, onChanged }: { id: string; showMoney: boolean; onClose: () => void; onChanged: (msg: string) => void }) {
  const { me, can } = useAuth();
  const { data, error, reload } = useApi<OrderDetail>(`/api/orders/${id}`);
  const [quote, setQuote] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const [docs, setDocs] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [pending, setPending] = useState<string | null>(null); // etapa que precisa de motivo
  const [reason, setReason] = useState('');
  const [release, setRelease] = useState<string | null>(null); // gerente liberando produção sem sinal
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const moves = data ? allowedMoves(data.status, me?.permissions ?? []) : [];

  async function move(to: string, why?: string, releaseWhy?: string) {
    if (!data) return;
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/orders/${id}/status`, { method: 'PATCH', body: { status: to, reason: why, release: releaseWhy } });
      setPending(null);
      setReason('');
      setRelease(null);
      reload();
      onChanged(`Pedido #${data.number} foi para ${STATUS_LABEL[to]}.`);
    } catch (e) {
      setMsg((e as Error).message);
      if (to === 'PRODUCAO' && can('usuarios:gerenciar') && /sinal/i.test((e as Error).message)) setRelease('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={data ? `Pedido #${data.number}` : 'Pedido'} onClose={onClose}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : data && (
        <div className="form">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="stage-pill" style={{ background: COLORS[data.status] }}>{STATUS_LABEL[data.status]}</span>
            {isLate(data) && <Badge tone="bad">Atrasado</Badge>}
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {can('pedidos:editar') && data.status !== 'CANCELADO' && (
                <button className="btn sm" onClick={() => setQuote(true)}><FileText size={15} /> Orçamento</button>
              )}
              {data.status !== 'CANCELADO' && (
                <button className="btn sm" onClick={() => setDocs(true)}><ClipboardList size={15} /> Documentos</button>
              )}
              {can('pedidos:editar') && data.items.every((i) => i.productId) && (
                <button className="btn sm" onClick={() => setRepeat(true)}><RotateCcw size={15} /> Repetir</button>
              )}
              {can('recibos:emitir') && data.status === 'ENTREGUE' && (
                <button className="btn sm primary" onClick={() => setReceipt(true)}><ReceiptText size={15} /> Recibo</button>
              )}
            </span>
          </div>
          <div className="detail-grid">
            <div><div className="cell-sub">Cliente</div><div><b>{data.customer.name}</b></div></div>
            <div><div className="cell-sub">Prazo de entrega</div><div>{data.dueDate ? date(data.dueDate) : 'Sem prazo'}</div></div>
            <div><div className="cell-sub">Criado em</div><div>{dateTime(data.createdAt)}</div></div>
          </div>
          <div>
            <div className="cell-sub" style={{ marginBottom: 6 }}>Itens</div>
            {data.items.map((i, k) => (
              <div className="list-row" key={k}>
                <span className="grow">{i.quantity}× {i.product.name}</span>
                {showMoney && i.unitPriceCents !== undefined && <span className="num">{brl(i.quantity * i.unitPriceCents)}</span>}
              </div>
            ))}
            {showMoney && data.totalCents !== undefined && (
              <div className="totals">
                {!!data.discountCents && <div><span>Subtotal</span><span className="num">{brl(data.subtotalCents ?? 0)}</span></div>}
                {!!data.discountCents && <div><span>Desconto ({data.discountReason})</span><span className="num">− {brl(data.discountCents)}</span></div>}
                <div className="total"><span>Total</span><b className="num">{brl(data.totalCents)}</b></div>
              </div>
            )}
          </div>
          {showMoney && data.deposit && ['ORCAMENTO', 'ARTE', 'APROVACAO'].includes(data.status) && (
            <div className={`alert ${data.deposit.missingCents > 0 ? 'warn' : 'info'}`} data-testid="sinal-pedido">
              <b>Pagamento: {data.deposit.rule.label}.</b>{' '}
              {data.deposit.missingCents > 0
                ? <>Falta receber {brl(data.deposit.missingCents)} de sinal para entrar em Produção.</>
                : <>Sinal pago ({brl(data.deposit.paidCents)}). Pode entrar em Produção.</>}
            </div>
          )}
          {data.notes && <div><div className="cell-sub">Observações</div><div className="wrap">{data.notes}</div></div>}

          {moves.length > 0 && !pending && (
            <div className="move-actions">
              {moves.filter((s) => s !== 'CANCELADO' && !isBack(data.status, s)).map((s) => (
                <button key={s} className="btn primary" disabled={busy} onClick={() => move(s)}>Avançar para {STATUS_LABEL[s]} <ArrowRight size={16} /></button>
              ))}
              {moves.filter((s) => isBack(data.status, s)).map((s) => (
                <button key={s} className="btn" disabled={busy} onClick={() => setPending(s)}><ArrowLeft size={16} /> Voltar para {STATUS_LABEL[s]}</button>
              ))}
              {moves.includes('CANCELADO') && <button className="btn danger" disabled={busy} onClick={() => setPending('CANCELADO')}><Ban size={16} /> Cancelar pedido</button>}
            </div>
          )}
          {pending && (
            <div className="confirm-box">
              <label htmlFor="motivo" style={{ fontWeight: 600 }}>{pending === 'CANCELADO' ? 'Motivo do cancelamento' : `Por que o pedido volta para ${STATUS_LABEL[pending]}?`}</label>
              <input id="motivo" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={pending === 'CANCELADO' ? 'Ex.: cliente desistiu' : 'Ex.: cliente pediu ajuste na arte'} autoFocus />
              <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn sm" onClick={() => { setPending(null); setReason(''); }}>Voltar</button>
                <button className={`btn sm ${pending === 'CANCELADO' ? 'danger' : 'primary'}`} disabled={reason.trim().length < 3 || busy} onClick={() => move(pending, reason.trim())}>
                  {pending === 'CANCELADO' ? 'Confirmar cancelamento' : `Voltar para ${STATUS_LABEL[pending]}`}
                </button>
              </div>
            </div>
          )}
          {msg && <div className="alert error" role="alert">{msg}</div>}
          {release !== null && (
            <div className="confirm-box">
              <label htmlFor="liberar-motivo" style={{ fontWeight: 600 }}>Liberar a produção sem o sinal</label>
              <input id="liberar-motivo" className="input" value={release} onChange={(e) => setRelease(e.target.value)} placeholder="Ex.: cliente antigo, paga na retirada" />
              <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn sm" onClick={() => setRelease(null)}>Não liberar</button>
                <button className="btn sm primary" disabled={release.trim().length < 3 || busy} onClick={() => move('PRODUCAO', undefined, release.trim())}>Liberar e mandar para Produção</button>
              </div>
            </div>
          )}

          <div>
            <div className="cell-sub" style={{ marginBottom: 6 }}>Histórico</div>
            <ol className="timeline">
              {[...data.history].reverse().map((h, k) => (
                <li key={k}>
                  <i style={{ background: COLORS[h.to] }} />
                  <div>
                    <div><b>{h.from ? `${STATUS_LABEL[h.from]} → ${STATUS_LABEL[h.to]}` : 'Pedido criado'}</b>{h.note ? `: ${h.note}` : ''}</div>
                    <div className="cell-sub">{dateTime(h.at)} · {h.userName}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
      {quote && <QuoteView orderId={id} onClose={() => setQuote(false)} />}
      {receipt && <ReceiptView orderId={id} onClose={() => setReceipt(false)} />}
      {docs && <OrderDocs orderId={id} onClose={() => { setDocs(false); reload(); }} onChanged={onChanged} />}
      {repeat && data && (
        <NewOrder
          initial={{ customer: data.customer, items: data.items.map((i) => ({ productId: i.productId!, quantity: i.quantity, name: i.product.name, widthCm: i.widthCm, heightCm: i.heightCm })), from: data.number }}
          onClose={() => setRepeat(false)}
          onSaved={(o) => { setRepeat(false); onClose(); onChanged(`Pedido #${o.number} criado como Orçamento, repetindo o pedido #${data.number}.`); }}
        />
      )}
    </Modal>
  );
}

const toInputDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function NewOrder({ onClose, onSaved, initial }: { onClose: () => void; onSaved: (o: Order) => void; initial?: OrderStart }) {
  const { can } = useAuth();
  const customers = useApi<{ rows: { id: string; name: string }[] }>('/api/customers?lista=1');
  const products = useApi<Product[]>('/api/products');
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(initial?.customer ?? null);
  const [cq, setCq] = useState('');
  const [items, setItems] = useState<ItemState[]>(initial?.items.length ? initial.items.map((i) => ({ productId: i.productId, quantity: i.quantity, w: cmToField(i.widthCm), h: cmToField(i.heightCm) })) : [{ productId: '', quantity: 1 }]);
  const [left, setLeft] = useState<string[]>([]);
  const [checked, setChecked] = useState(!initial);
  // Ao repetir, só entra o que ainda está ativo e com preço. O resto aparece num aviso.
  useEffect(() => {
    if (checked || !products.data || !initial) return;
    const ok = initial.items.filter((i) => products.data!.some((p) => p.id === i.productId && p.priceCents !== null));
    setLeft(initial.items.filter((i) => !ok.includes(i)).map((i) => i.name ?? 'produto'));
    setItems(ok.length ? ok.map((i) => ({ productId: i.productId, quantity: i.quantity, w: cmToField(i.widthCm), h: cmToField(i.heightCm) })) : [{ productId: '', quantity: 1 }]);
    setChecked(true);
  }, [checked, products.data, initial]);
  const [dueTouched, setDueTouched] = useState(false);
  const [due, setDue] = useState('');
  const [notes, setNotes] = useState('');
  const [discount, setDiscount] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [customerErr, setCustomerErr] = useState(false);
  const [quick, setQuick] = useState<{ name: string; phone: string; type: 'PF' | 'PJ'; origin: string } | null>(null);
  const [quickErr, setQuickErr] = useState<string | null>(null);

  async function saveQuick() {
    if (!quick) return;
    setQuickErr(null);
    if (quick.name.trim().length < 2) { setQuickErr('Informe o nome do cliente.'); return; }
    if (!onlyDigits(quick.phone)) { setQuickErr('Informe o WhatsApp do cliente para avisar quando ficar pronto.'); return; }
    const pErr = phoneProblem(quick.phone);
    if (pErr) { setQuickErr(pErr); return; }
    try {
      const c = await api<{ id: string; name: string }>('/api/customers', { method: 'POST', body: { type: quick.type, name: quick.name.trim(), phone: onlyDigits(quick.phone), origin: quick.origin || null, legalBasis: 'CONTRATO', marketingConsent: false } });
      setCustomer({ id: c.id, name: c.name });
      setQuick(null);
      setCustomerErr(false);
      customers.reload();
    } catch (e) {
      setQuickErr((e as Error).message);
    }
  }

  const prod = (id: string) => products.data?.find((p) => p.id === id);
  /** Linha do pedido: produto por m² usa largura × altura (mínimo de R$ 39); os outros, preço × quantidade. */
  const line = (i: ItemState) => {
    const p = prod(i.productId);
    if (!p || p.priceCents === null) return { cents: 0, calc: null, needsSize: false };
    if (!isM2(p.unit)) return { cents: p.priceCents * i.quantity, calc: null, needsSize: false };
    const w = parseMeters(i.w ?? ''), h = parseMeters(i.h ?? '');
    if (!w || !h || !i.quantity) return { cents: 0, calc: null, needsSize: true };
    const calc = calcArea(w, h, i.quantity, p.priceCents, p.costCents ?? null);
    return { cents: calc.lineCents, calc, needsSize: false };
  };
  const subtotal = items.reduce((s, i) => s + line(i).cents, 0);
  const discountCents = Math.round(Number(discount.replace(/\./g, '').replace(',', '.') || 0) * 100);
  const total = Math.max(0, subtotal - discountCents);
  const lead = Math.max(0, ...items.map((i) => prod(i.productId)?.leadDays ?? 0));
  const suggested = toInputDate(new Date(Date.now() + lead * 86400000));
  const dueValue = dueTouched ? due : lead ? suggested : '';
  const today = toInputDate(new Date());
  const matches = useMemo(() => {
    const q = norm(cq.trim());
    if (!q) return [];
    return (customers.data?.rows ?? []).filter((c) => norm(c.name).includes(q)).slice(0, 6);
  }, [cq, customers.data]);

  const problems: string[] = [];
  if (!customer) problems.push('Escolha o cliente.');
  if (!items.some((i) => i.productId)) problems.push('Adicione pelo menos um produto.');
  if (items.some((i) => i.productId && !i.quantity)) problems.push('Informe a quantidade de cada produto.');
  if (discountCents < 0 || discountCents > subtotal) problems.push('O desconto não pode ser maior que o valor do pedido.');
  if (discountCents > 0 && !discountReason.trim()) problems.push('Informe o motivo do desconto.');
  const overLimit = discountCents > discountLimit(subtotal) && !can('usuarios:gerenciar');
  if (overLimit) problems.push(`Desconto acima de ${STD_DISCOUNT_PCT}% só com o gerente.`);
  const noSize = items.find((i) => line(i).needsSize);
  if (noSize) problems.push(`Informe largura e altura de ${prod(noSize.productId)!.name} em metros (ex.: 1,20).`);
  if (dueValue && dueValue < today) problems.push('O prazo não pode ser uma data que já passou.');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problems.length) {
      setError(problems[0]!);
      if (!customer) {
        setCustomerErr(true);
        // Leva a pessoa até o campo que falta, em vez de só avisar no fim do formulário.
        const el = document.getElementById(quick ? 'rapido-nome' : 'ped-cliente');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
      }
      return;
    }
    setBusy(true);
    try {
      const o = await api<Order>('/api/orders', {
        method: 'POST',
        body: { customerId: customer!.id, items: items.filter((i) => i.productId).map((i) => ({ productId: i.productId, quantity: i.quantity, ...(isM2(prod(i.productId)?.unit) ? { widthCm: parseMeters(i.w ?? ''), heightCm: parseMeters(i.h ?? '') } : {}) })), dueDate: dueValue || undefined, notes, discountCents, discountReason },
      });
      onSaved(o);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const byCategory = useMemo(() => {
    const m = new Map<string, Product[]>();
    // Só entra no pedido produto com preço. Os sem preço ficam fora da lista (no celular, opção desligada some ou confunde).
    for (const p of products.data ?? []) if (p.priceCents !== null) m.set(p.category, [...(m.get(p.category) ?? []), p]);
    return [...m.entries()];
  }, [products.data]);
  const semPreco = (products.data ?? []).filter((p) => p.priceCents === null).length;
  const comPreco = (products.data ?? []).length - semPreco;

  return (
    <Modal title={initial?.from ? `Repetir pedido #${initial.from}` : initial ? 'Novo pedido (recompra)' : 'Novo pedido'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        {initial && (
          <div className="alert info" role="status">
            {initial.from ? <>Mesmos itens e quantidades do pedido #{initial.from}.</> : <>{initial.reason ?? 'Pedido preenchido pelo lembrete de recompra.'}</>}
            {' '}O preço é o de hoje da tabela. Confira e toque em <b>Criar pedido</b>.
            {left.length > 0 && <div style={{ marginTop: 6 }}><b>Ficou de fora</b> (sem preço ou desativado em Produtos): {left.join(', ')}.</div>}
          </div>
        )}
        <div className="field">
          <label htmlFor="ped-cliente">Cliente</label>
          {customer ? (
            <div className="chosen">
              <b>{customer.name}</b>
              <button type="button" className="icon-btn" onClick={() => { setCustomer(null); setCq(''); }} aria-label="Trocar cliente"><X size={16} /></button>
            </div>
          ) : quick ? (
            <div className="quick-customer">
              <b>Cadastro rápido de cliente</b>
              <div className="tabs" role="group" aria-label="Tipo de cliente">
                <button type="button" aria-pressed={quick.type === 'PF'} className={quick.type === 'PF' ? 'on' : ''} onClick={() => setQuick({ ...quick, type: 'PF' })}>Pessoa física</button>
                <button type="button" aria-pressed={quick.type === 'PJ'} className={quick.type === 'PJ' ? 'on' : ''} onClick={() => setQuick({ ...quick, type: 'PJ' })}>Empresa</button>
              </div>
              <div className="field"><label htmlFor="rapido-nome">Nome</label><input id="rapido-nome" className="input" value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} /></div>
              <div className="field"><label htmlFor="rapido-tel">WhatsApp</label><input id="rapido-tel" className="input num" inputMode="tel" placeholder="(98) 98888-7777" value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: maskPhone(e.target.value) })} /></div>
              <div className="field">
                <label htmlFor="rapido-origem">Como conheceu a ClubGraf?</label>
                <select id="rapido-origem" className="input" value={quick.origin} onChange={(e) => setQuick({ ...quick, origin: e.target.value })}>
                  <option value="">Não perguntei</option>
                  {ORIGINS.map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <small className="cell-sub">CPF, e-mail e o resto você completa depois em Clientes.</small>
              {quickErr && <div className="alert error" role="alert">{quickErr}</div>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn sm" onClick={() => { setQuick(null); setQuickErr(null); }}>Voltar</button>
                <button type="button" className="btn sm primary" onClick={saveQuick}>Salvar e usar no pedido</button>
              </div>
            </div>
          ) : (
            <>
              <input id="ped-cliente" className="input" placeholder="Digite o nome do cliente" value={cq} onChange={(e) => { setCq(e.target.value); setCustomerErr(false); }} autoComplete="off" autoFocus aria-invalid={customerErr} />
              {matches.length > 0 && (
                <div className="pick-list" role="listbox" aria-label="Clientes encontrados">
                  {matches.map((c) => <button type="button" role="option" aria-selected={false} key={c.id} onClick={() => { setCustomer(c); setCustomerErr(false); }}>{c.name}</button>)}
                </div>
              )}
              {customerErr && <small className="field-error">{cq.trim() && matches.length ? 'Toque no nome do cliente na lista para escolher.' : 'Escolha o cliente ou cadastre um novo.'}</small>}
              {cq.trim() && !matches.length && customers.data && <small className="cell-sub">Nenhum cliente com esse nome.</small>}
              {can('clientes:editar') && (
                <button type="button" className="btn sm" style={{ justifySelf: 'start', marginTop: 6 }} onClick={() => setQuick({ name: cq.trim(), phone: '', type: 'PF', origin: '' })}>
                  <UserPlus size={14} /> Cadastrar cliente novo
                </button>
              )}
            </>
          )}
        </div>

        {products.data && semPreco > 0 && (
          <div className={`alert ${comPreco ? 'warn' : 'error'}`} role="status" style={{ marginBottom: 10 }}>
            <span>
              {comPreco
                ? <>{semPreco} {semPreco === 1 ? 'produto ainda não tem preço e não aparece' : 'produtos ainda não têm preço e não aparecem'} na lista.</>
                : <><b>Nenhum produto tem preço ainda.</b> Por isso a lista de produtos está vazia.</>}
              {' '}{can('produtos:editar') ? <>Preencha em <Link to="/produtos">Produtos</Link> (botão Editar).</> : 'Peça ao administrador para preencher os preços em Produtos.'}
            </span>
          </div>
        )}
        {items.map((it, i) => (
          <div key={i} className="item-row">
            <div className="field">
              <label htmlFor={`ped-prod-${i}`}>Produto</label>
              <select id={`ped-prod-${i}`} className="input" value={it.productId} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>
                <option value="">{comPreco ? (semPreco ? 'Escolha (só os com preço)...' : 'Escolha...') : 'Nenhum produto com preço'}</option>
                {byCategory.map(([cat, list]) => (
                  <optgroup key={cat} label={cat}>
                    {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </optgroup>
                ))}
                {semPreco > 0 && <option value="" disabled>{`${semPreco} sem preço não aparecem. Preencha em Produtos.`}</option>}
              </select>
              {products.data && semPreco > 0 && comPreco > 0 && (
                <small className="cell-sub prod-hidden-hint">
                  {comPreco === 1 ? 'Só 1 produto tem preço' : `Só ${comPreco} produtos têm preço`}. Os outros {semPreco} estão escondidos até você colocar o preço em Produtos.
                </small>
              )}
            </div>
            <div className="field"><label htmlFor={`ped-qtd-${i}`}>Qtd.</label><input id={`ped-qtd-${i}`} className="input num" inputMode="numeric" enterKeyHint="done" autoComplete="off"
              // O campo pode ficar vazio enquanto digita (0 = vazio); ao sair dele, vazio volta para 1. Tocar seleciona o número para trocar de uma vez.
              value={it.quantity || ''} onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => { const q = Math.min(100000, Number(e.target.value.replace(/\D/g, '').slice(0, 6)) || 0); setItems((s) => s.map((x, j) => (j === i ? { ...x, quantity: q } : x))); }}
              onBlur={() => setItems((s) => s.map((x, j) => (j === i && !x.quantity ? { ...x, quantity: 1 } : x)))} /></div>
            <button type="button" className="icon-btn" disabled={items.length === 1} onClick={() => setItems((s) => s.filter((_, j) => j !== i))} aria-label={`Remover item ${i + 1}`}><Trash2 size={16} /></button>
            {prod(it.productId) && isM2(prod(it.productId)!.unit) && (
              <div className="size-row">
                <div className="field"><label htmlFor={`ped-larg-${i}`}>Largura (m)</label><input id={`ped-larg-${i}`} className="input num" inputMode="decimal" placeholder="1,20" value={it.w ?? ''} onChange={(e) => { const v = e.target.value.replace(/[^\d,.]/g, '').slice(0, 5); setItems((s) => s.map((x, j) => (j === i ? { ...x, w: v } : x))); }} /></div>
                <span aria-hidden className="size-x">×</span>
                <div className="field"><label htmlFor={`ped-alt-${i}`}>Altura (m)</label><input id={`ped-alt-${i}`} className="input num" inputMode="decimal" placeholder="0,80" value={it.h ?? ''} onChange={(e) => { const v = e.target.value.replace(/[^\d,.]/g, '').slice(0, 5); setItems((s) => s.map((x, j) => (j === i ? { ...x, h: v } : x))); }} /></div>
              </div>
            )}
            {prod(it.productId) && (() => {
              const p = prod(it.productId)!;
              const l = line(it);
              if (!isM2(p.unit)) return (
                <div className="item-info">
                  <b>{p.name}</b>
                  <span className="num">{brl(p.priceCents ?? 0)} cada · {brl((p.priceCents ?? 0) * it.quantity)}</span>
                </div>
              );
              return (
                <div className="item-info" data-testid={`calc-${i}`}>
                  <b>{p.name} · {brl(p.priceCents ?? 0)} o m²</b>
                  {l.calc ? (
                    <span className="num">
                      {areaLabel(l.calc.areaEach)} m² cada{it.quantity > 1 ? ` · ${areaLabel(l.calc.areaTotal)} m² no total` : ''} · <strong>{brl(l.calc.lineCents)}</strong>
                      {l.calc.minApplied && <> · <span className="min-tag">mínimo de {brl(MIN_M2_CENTS)}</span></>}
                      {l.calc.marginPct !== null && <> · margem {l.calc.marginPct}%</>}
                    </span>
                  ) : <span className="cell-sub">Digite largura e altura em metros. O CRM calcula a área e o preço.</span>}
                </div>
              );
            })()}
          </div>
        ))}
        <button type="button" className="btn sm" style={{ justifySelf: 'start' }} onClick={() => setItems((s) => [...s, { productId: '', quantity: 1 }])}><Plus size={14} /> Adicionar produto</button>

        <div className="row2">
          <div className="field">
            <label htmlFor="ped-prazo">Prazo de entrega</label>
            <input id="ped-prazo" className="input" type="date" min={today} value={dueValue} onChange={(e) => { setDueTouched(true); setDue(e.target.value); }} />
            {!dueTouched && lead > 0 && <small className="cell-sub">Sugerido pelo produto que demora mais ({lead} {lead === 1 ? 'dia' : 'dias'}).</small>}
          </div>
          <div className="field">
            <label htmlFor="ped-desc">Desconto (R$)</label>
            <div className="disc-row">
              <input id="ped-desc" className="input num" inputMode="decimal" placeholder="0,00" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d,.]/g, ''))} />
              <button type="button" className="btn sm" disabled={!subtotal} onClick={() => { setDiscount((discountFor(subtotal) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })); if (!discountReason.trim()) setDiscountReason(`Desconto de ${STD_DISCOUNT_PCT}% a pedido do cliente`); }}>Dar {STD_DISCOUNT_PCT}%</button>
            </div>
            {overLimit && <small className="field-error">Acima de {STD_DISCOUNT_PCT}% ({brl(discountLimit(subtotal))}) só o gerente pode dar.</small>}
          </div>
        </div>
        {discountCents > 0 && (
          <div className="field"><label htmlFor="ped-desc-motivo">Motivo do desconto</label><input id="ped-desc-motivo" className="input" placeholder="Ex.: cliente fiel, pedido grande" value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} /></div>
        )}
        <div className="field"><label htmlFor="ped-obs">Observações</label><textarea id="ped-obs" className="input" rows={2} placeholder="Cores, tamanhos, como entregar..." value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></div>

        <div className="totals">
          {discountCents > 0 && <div><span>Subtotal</span><span className="num">{brl(subtotal)}</span></div>}
          {discountCents > 0 && <div><span>Desconto</span><span className="num">− {brl(discountCents)}</span></div>}
          <div className="total"><span>Total</span><b className="num">{brl(total)}</b></div>
        </div>
        <p className="cell-sub" style={{ margin: 0 }}>O preço vem da tabela de produtos (lona e adesivo: preço do m² × área, mínimo de {brl(MIN_M2_CENTS)} por item). O pedido começa como Orçamento.</p>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy}>{busy ? 'Criando...' : 'Criar pedido'}</button></div>
      </form>
    </Modal>
  );
}
