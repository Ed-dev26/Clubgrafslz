import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, Plus, RotateCcw, Scale, Search, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, METHOD_LABEL, STATUS_LABEL } from '../lib/format';
import { addMonths, CATEGORIES, METHODS, monthName, parseMoney, thisMonth, todayYmd, ymdBr } from '../lib/finance';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';
import { IS_MOCK } from '../mock/config';

interface Entry {
  id: string;
  kind: 'RECEITA' | 'DESPESA';
  status: 'PENDENTE' | 'PAGO' | 'ESTORNADO';
  description: string;
  category: string;
  amountCents: number;
  method: string | null;
  dueDate: string;
  paidAt: string | null;
  reversalOfId: string | null;
  reversalNote: string | null;
  reversedBy: { id: string } | null;
  customer: { name: string } | null;
  order: { id: string; number: number } | null;
}
interface Summary {
  recebidoCents: number;
  pagoCents: number;
  aReceberCents: number;
  aPagarCents: number;
  vencidos: { total: number; receberCents: number; pagarCents: number };
}
interface ListResp { total: number; pageSize: number; rows: Entry[]; resumo: Summary }
interface OrderBalance { id: string; number: number; customer: { name: string }; status: string; totalCents: number; receivedCents: number; scheduledCents: number; openCents: number }

// Espaço que não quebra: o sinal nunca fica numa linha e o valor em outra.
const signed = (c: number) => (c < 0 ? '−\u00a0' : '') + brl(Math.abs(c));
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

export function Finance() {
  const { can } = useAuth();
  const [mes, setMes] = useState(thisMonth());
  const [tipo, setTipo] = useState('');
  const [situacao, setSituacao] = useState('');
  const [busca, setBusca] = useState('');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Entry | null>(null);
  const [reversing, setReversing] = useState<Entry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ListResp | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { setQ(busca.trim()); setPagina(1); }, 300);
    return () => clearTimeout(t);
  }, [busca]);
  useEffect(() => { if (pagina > 1 || window.scrollY > 0) window.scrollTo({ top: 0 }); }, [pagina]);
  const qs = new URLSearchParams({ mes, pagina: String(pagina), ...(tipo && { tipo }), ...(situacao && { situacao }), ...(q && { busca: q }) }).toString();
  const { data, error, loading, reload } = useApi<ListResp>(`/api/finance/entries?${qs}`);
  const today = todayYmd();
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const r = data?.resumo;
  const saldo = r ? r.recebidoCents - r.pagoCents : 0;
  const lateMode = situacao === 'VENCIDO';

  const go = (fn: () => void) => { fn(); setPagina(1); setNotice(null); };

  function done(msg: string) {
    setCreating(false); setPaying(null); setReversing(null);
    setNotice(msg);
    reload();
  }

  async function openSheet() {
    setExportErr(null);
    setNotice(null);
    try {
      setSheet(await api<ListResp>(`/api/finance/entries?mes=${mes}&todos=1`));
    } catch (err) {
      setExportErr((err as Error).message);
    }
  }

  return (
    <>
      <PageHead title="Financeiro" subtitle="Nada é apagado: lançamento errado é cancelado ou estornado, sempre com motivo.">
        <button className="btn" onClick={openSheet} disabled={!data || !data.total}><Download size={16} /> Planilha do mês</button>
        {can('financeiro:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo lançamento</button>}
      </PageHead>

      <div className="month-nav" role="group" aria-label="Mês">
        <button className="icon-btn" aria-label="Mês anterior" onClick={() => go(() => setMes((m) => addMonths(m, -1)))}><ChevronLeft size={18} /></button>
        <b aria-live="polite">{monthName(mes)}</b>
        <button className="icon-btn" aria-label="Próximo mês" onClick={() => go(() => setMes((m) => addMonths(m, 1)))}><ChevronRight size={18} /></button>
        {mes !== thisMonth() && <button className="btn sm" onClick={() => go(() => setMes(thisMonth()))}>Voltar para este mês</button>}
      </div>

      {notice && <div className="alert ok" role="status" style={{ marginBottom: 14 }}>{notice}</div>}
      {exportErr && <div className="alert error" role="alert" style={{ marginBottom: 14 }}>{exportErr}</div>}
      {error && <ErrorBox message={error} onRetry={reload} />}

      {r && (
        <div className="fin-cards">
          <div className="card stat">
            <div className="top"><span>Recebido no mês</span><span className="ico" style={{ background: 'rgba(0,184,240,.14)', color: '#0089b5' }}><ArrowDownCircle size={18} /></span></div>
            <div className="value num">{brl(r.recebidoCents)}</div>
            <div className="hint">A receber ainda: {brl(r.aReceberCents)}</div>
          </div>
          <div className="card stat">
            <div className="top"><span>Pago no mês</span><span className="ico" style={{ background: 'rgba(236,28,140,.12)', color: '#c3126f' }}><ArrowUpCircle size={18} /></span></div>
            <div className="value num">{brl(r.pagoCents)}</div>
            <div className="hint">A pagar ainda: {brl(r.aPagarCents)}</div>
          </div>
          <div className="card stat">
            <div className="top"><span>Saldo do mês</span><span className="ico" style={saldo < 0 ? { background: 'rgba(240,68,56,.12)', color: 'var(--danger)' } : { background: 'rgba(18,183,106,.12)', color: 'var(--success, #12b76a)' }}>{saldo < 0 ? <TrendingDown size={18} /> : <TrendingUp size={18} />}</span></div>
            <div className={`value num ${saldo < 0 ? 'neg' : 'pos'}`}>{signed(saldo)}</div>
            <div className="hint">{saldo < 0 ? 'Saiu mais dinheiro do que entrou.' : 'Entrou mais do que saiu.'}</div>
          </div>
          <div className="card stat">
            <div className="top"><span>Previsão do mês</span><span className="ico" style={{ background: 'rgba(255,196,0,.18)', color: '#9a7400' }}><Scale size={18} /></span></div>
            <div className={`value num ${saldo + r.aReceberCents - r.aPagarCents < 0 ? 'neg' : ''}`}>{signed(saldo + r.aReceberCents - r.aPagarCents)}</div>
            <div className="hint">Saldo se tudo for recebido e pago.</div>
          </div>
        </div>
      )}

      {r && r.vencidos.total > 0 && (
        <button className={`late-strip ${lateMode ? 'on' : ''}`} aria-pressed={lateMode} onClick={() => go(() => setSituacao(lateMode ? '' : 'VENCIDO'))}>
          <AlertTriangle size={18} />
          <span style={{ flex: 1 }}>
            <b>{r.vencidos.total} {r.vencidos.total === 1 ? 'conta vencida' : 'contas vencidas'}</b>
            {r.vencidos.receberCents > 0 && <> · {brl(r.vencidos.receberCents)} para receber</>}
            {r.vencidos.pagarCents > 0 && <> · {brl(r.vencidos.pagarCents)} para pagar</>}
          </span>
          <span>{lateMode ? 'Mostrar o mês' : 'Ver vencidas'}</span>
        </button>
      )}

      <div className="fin-filters">
        <div className="tabs" role="group" aria-label="Tipo">
          {[['', 'Tudo'], ['RECEITA', 'Receitas'], ['DESPESA', 'Despesas']].map(([v, l]) => <button key={v} aria-pressed={tipo === v} className={tipo === v ? 'on' : ''} onClick={() => go(() => setTipo(v!))}>{l}</button>)}
        </div>
        {!lateMode && (
          <div className="tabs" role="group" aria-label="Situação">
            {[['', 'Todas'], ['PENDENTE', 'Pendentes'], ['PAGO', 'Pagas'], ['ESTORNADO', 'Canceladas']].map(([v, l]) => <button key={v} aria-pressed={situacao === v} className={situacao === v ? 'on' : ''} onClick={() => go(() => setSituacao(v!))}>{l}</button>)}
          </div>
        )}
        <div className="search">
          <Search size={16} />
          <input className="input" type="search" aria-label="Buscar lançamento" placeholder="Descrição, cliente ou nº do pedido" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      </div>

      {!error && (
        <div className="card" style={{ padding: 8 }}>
          {loading && !data ? <Loading /> : data && !data.rows.length ? (
            q || tipo || situacao ? (
              <div className="empty">Nada encontrado com esses filtros{q ? ` para "${q}"` : ''}.</div>
            ) : (
              <div className="empty">
                <Wallet size={28} />
                <div style={{ margin: '8px 0 12px' }}>Nenhum lançamento em {monthName(mes).toLowerCase()}.</div>
                {can('financeiro:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Lançar a primeira conta</button>}
              </div>
            )
          ) : (
            <div className="table-wrap" aria-busy={loading}>
              <table className="table fin-table">
                <thead><tr><th>Descrição</th><th>Categoria</th><th>Vencimento</th><th>Forma</th><th>Situação</th><th className="right">Valor</th><th className="right">Ações</th></tr></thead>
                <tbody>
                  {data?.rows.map((e) => (
                    <tr key={e.id} className={e.status === 'ESTORNADO' || e.reversedBy ? 'muted-row' : ''}>
                      <td>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <span className={`rank kind-${e.kind}`} aria-hidden>{e.kind === 'RECEITA' ? <TrendingUp size={15} /> : <TrendingDown size={15} />}</span>
                          <div style={{ minWidth: 0 }}>
                            <div className="cell-main">{e.description}</div>
                            <div className="cell-sub">
                              {[e.customer?.name, e.reversalNote && `Motivo: ${e.reversalNote}`].filter(Boolean).join(' · ') || (e.kind === 'RECEITA' ? 'Receita' : 'Despesa')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="col-cat">{e.category}</td>
                      <td className="num col-due">{ymdBr(e.dueDate)}{e.paidAt && e.paidAt !== e.dueDate && <div className="cell-sub">pago {ymdBr(e.paidAt)}</div>}</td>
                      <td className="col-method">{e.method ? METHOD_LABEL[e.method] : '-'}</td>
                      <td className="col-status">{statusBadge(e, today)}</td>
                      <td className={`right num fin-value kind-${e.kind}`}>{e.kind === 'DESPESA' ? '− ' : ''}{brl(e.amountCents)}</td>
                      <td className="right fin-actions">
                        {e.status === 'PENDENTE' && can('financeiro:editar') && (
                          <button className="btn sm primary" onClick={() => { setNotice(null); setPaying(e); }}><CheckCircle2 size={14} /> {e.kind === 'RECEITA' ? 'Recebi' : 'Paguei'}</button>
                        )}
                        {!e.reversedBy && !e.reversalOfId && e.status !== 'ESTORNADO' && can('financeiro:estornar') && (
                          <button className="btn sm" onClick={() => { setNotice(null); setReversing(e); }}><RotateCcw size={14} /> {e.status === 'PAGO' ? 'Estornar' : 'Cancelar'}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && pages > 1 && (
            <nav className="pager" aria-label="Páginas">
              <button className="btn sm" disabled={pagina <= 1 || loading} onClick={() => setPagina((p) => p - 1)}><ChevronLeft size={15} /> Anterior</button>
              <span>Página {pagina} de {pages}</span>
              <button className="btn sm" disabled={pagina >= pages || loading} onClick={() => setPagina((p) => p + 1)}>Próxima <ChevronRight size={15} /></button>
            </nav>
          )}
        </div>
      )}
      {sheet && <SheetPreview mes={mes} rows={sheet.rows} onClose={() => setSheet(null)} onDone={(m) => { setSheet(null); setNotice(m); }} />}
      {creating && <NewEntry onClose={() => setCreating(false)} onSaved={done} />}
      {paying && <PayEntry entry={paying} onClose={() => setPaying(null)} onSaved={done} />}
      {reversing && <ReverseEntry entry={reversing} onClose={() => setReversing(null)} onSaved={done} />}
    </>
  );
}

function situationText(e: Entry, today: string) {
  if (e.reversedBy) return 'Estornado';
  if (e.reversalOfId) return 'Estorno';
  if (e.status === 'ESTORNADO') return 'Cancelado';
  if (e.status === 'PAGO') return e.kind === 'RECEITA' ? 'Recebido' : 'Pago';
  if (e.dueDate < today) return 'Vencido';
  return 'Pendente';
}

function statusBadge(e: Entry, today: string) {
  const t = situationText(e, today);
  if (t === 'Estornado' || t === 'Estorno') return <Badge tone="warn">{t}</Badge>;
  if (t === 'Cancelado') return <Badge>{t}</Badge>;
  if (t === 'Recebido' || t === 'Pago') return <Badge tone="good" dot>{t}</Badge>;
  if (t === 'Vencido') return <Badge tone="bad" dot>Vencido há {daysBetween(e.dueDate, today)} {daysBetween(e.dueDate, today) === 1 ? 'dia' : 'dias'}</Badge>;
  return <Badge tone="info" dot>{e.dueDate === today ? 'Vence hoje' : 'Pendente'}</Badge>;
}

function NewEntry({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string) => void }) {
  const today = todayYmd();
  const [kind, setKind] = useState<'RECEITA' | 'DESPESA'>('RECEITA');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(CATEGORIES.RECEITA[0]);
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [repeat, setRepeat] = useState(1);
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState('PIX');
  const [paidAt, setPaidAt] = useState(today);
  const [order, setOrder] = useState<OrderBalance | null>(null);
  const [oq, setOq] = useState('');
  const [orders, setOrders] = useState<OrderBalance[] | null>(null);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!oq.trim()) { setOrders(null); return; }
    let live = true;
    const t = setTimeout(() => {
      api<OrderBalance[]>(`/api/finance/pedidos?busca=${encodeURIComponent(oq.trim())}`).then((r) => live && setOrders(r)).catch(() => live && setOrders([]));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [oq]);

  function switchKind(k: 'RECEITA' | 'DESPESA') {
    setKind(k); setCategory(CATEGORIES[k][0]); setOrder(null); setOq('');
  }
  function chooseOrder(o: OrderBalance) {
    setOrder(o); setOq(''); setOrders(null); setRepeat(1);
    setDescription(`Pedido #${o.number}`);
    setCategory(o.receivedCents === 0 && o.status !== 'ENTREGUE' ? 'Sinal de pedido' : 'Vendas');
    if (o.openCents > 0) setAmount((o.openCents / 100).toFixed(2).replace('.', ','));
  }

  const cents = parseMoney(amount);
  const problems = useMemo(() => {
    const p: Record<string, string> = {};
    if (description.trim().length < 2) p.description = 'Escreva a descrição (ex.: Conta de luz).';
    if (!amount.trim()) p.amount = 'Informe o valor.';
    else if (Number.isNaN(cents)) p.amount = 'Valor inválido. Use só números e vírgula, ex.: 1.250,00';
    else if (cents <= 0) p.amount = 'O valor precisa ser maior que zero.';
    else if (cents > 100_000_000) p.amount = 'Valor alto demais. Confira se não digitou zeros a mais.';
    else if (order && cents > order.openCents) p.amount = order.openCents ? `Falta receber só ${brl(order.openCents)} deste pedido.` : 'Este pedido já está todo recebido ou agendado.';
    if (!dueDate) p.dueDate = 'Informe o vencimento.';
    if (paid && (!paidAt || paidAt > today)) p.paidAt = 'A data do pagamento não pode ser no futuro.';
    return p;
  }, [description, amount, cents, order, dueDate, paid, paidAt, today]);
  // Valor e data do pagamento avisam enquanto digita; o resto, ao tentar salvar.
  const show = (k: string) => (touched || (k === 'amount' && amount.trim()) || k === 'paidAt' ? problems[k] : undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    const first = Object.keys(problems)[0];
    if (first) {
      setError(problems[first]!);
      document.getElementById(`lanc-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ criados: number }>('/api/finance/entries', {
        method: 'POST',
        body: { kind, description: description.trim(), category, amountCents: cents, dueDate, repeatMonths: repeat, paid, method: paid ? method : undefined, paidAt: paid ? paidAt : undefined, orderId: order?.id },
      });
      const what = kind === 'RECEITA' ? (paid ? 'Recebimento' : 'Conta a receber') : (paid ? 'Pagamento' : 'Conta a pagar');
      onSaved(r.criados > 1 ? `${what} de ${brl(cents)} lançado para ${r.criados} meses.` : `${what} de ${brl(cents)} lançado.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Novo lançamento" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="tabs" role="group" aria-label="Tipo de lançamento">
          <button type="button" aria-pressed={kind === 'RECEITA'} className={kind === 'RECEITA' ? 'on' : ''} onClick={() => switchKind('RECEITA')}>Receita (entra dinheiro)</button>
          <button type="button" aria-pressed={kind === 'DESPESA'} className={kind === 'DESPESA' ? 'on' : ''} onClick={() => switchKind('DESPESA')}>Despesa (sai dinheiro)</button>
        </div>

        {kind === 'RECEITA' && (
          <div className="field">
            <label htmlFor="lanc-pedido">Pedido (opcional)</label>
            {order ? (
              <div className="chosen">
                <span><b>Pedido #{order.number}</b> · {order.customer.name}</span>
                <button type="button" className="icon-btn" aria-label="Tirar o pedido" onClick={() => { setOrder(null); setDescription(''); setAmount(''); }}><X size={16} /></button>
              </div>
            ) : (
              <>
                <input id="lanc-pedido" className="input" placeholder="Nº do pedido ou nome do cliente" value={oq} onChange={(e) => setOq(e.target.value)} autoComplete="off" />
                {orders && orders.length > 0 && (
                  <div className="pick-list" role="listbox" aria-label="Pedidos encontrados">
                    {orders.map((o) => (
                      <button type="button" role="option" aria-selected={false} key={o.id} onClick={() => chooseOrder(o)}>
                        <b>#{o.number}</b> {o.customer.name} <span className="cell-sub">· {STATUS_LABEL[o.status]} · falta {brl(o.openCents)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {orders && !orders.length && <small className="cell-sub">Nenhum pedido encontrado.</small>}
              </>
            )}
            {order && (
              <div className="order-balance">
                <span>Total <b className="num">{brl(order.totalCents)}</b></span>
                <span>Recebido <b className="num">{brl(order.receivedCents)}</b></span>
                {order.scheduledCents > 0 && <span>Agendado <b className="num">{brl(order.scheduledCents)}</b></span>}
                <span>Falta <b className="num">{brl(order.openCents)}</b></span>
              </div>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor="lanc-description">Descrição</label>
          <input id="lanc-description" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === 'RECEITA' ? 'Ex.: Banner para a Padaria Sol' : 'Ex.: Conta de luz'} maxLength={200} aria-invalid={!!show('description')} />
          {show('description') && <small className="field-error">{show('description')}</small>}
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="lanc-amount">Valor (R$)</label>
            <input id="lanc-amount" className="input num" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, ''))} aria-invalid={!!show('amount')} />
            {show('amount') && <small className="field-error">{show('amount')}</small>}
          </div>
          <div className="field">
            <label htmlFor="lanc-dueDate">Vencimento</label>
            <input id="lanc-dueDate" className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-invalid={!!show('dueDate')} />
            {show('dueDate') && <small className="field-error">{show('dueDate')}</small>}
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="lanc-category">Categoria</label>
            <select id="lanc-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES[kind].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="lanc-repeat">Repetir</label>
            <select id="lanc-repeat" className="input" value={repeat} disabled={!!order} onChange={(e) => setRepeat(Number(e.target.value))}>
              <option value={1}>Não repetir</option>
              {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>Todo mês, por {n} meses</option>)}
            </select>
            {repeat > 1 && <small className="cell-sub">Cria {repeat} contas, uma por mês, no mesmo dia.</small>}
          </div>
        </div>

        <label className="check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Já foi {kind === 'RECEITA' ? 'recebido' : 'pago'}{repeat > 1 ? ' (só o 1º mês)' : ''}</label>
        {paid && (
          <div className="row2">
            <div className="field">
              <label htmlFor="lanc-method">Forma de pagamento</label>
              <select id="lanc-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select>
            </div>
            <div className="field">
              <label htmlFor="lanc-paidAt">{kind === 'RECEITA' ? 'Recebido em' : 'Pago em'}</label>
              <input id="lanc-paidAt" className="input" type="date" max={today} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} aria-invalid={!!show('paidAt')} />
              {show('paidAt') && <small className="field-error">{show('paidAt')}</small>}
            </div>
          </div>
        )}
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : 'Salvar lançamento'}</button></div>
      </form>
    </Modal>
  );
}

function PayEntry({ entry, onClose, onSaved }: { entry: Entry; onClose: () => void; onSaved: (msg: string) => void }) {
  const today = todayYmd();
  const [method, setMethod] = useState('PIX');
  const [paidAt, setPaidAt] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const late = entry.dueDate < today ? daysBetween(entry.dueDate, today) : 0;
  const recv = entry.kind === 'RECEITA';
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!paidAt || paidAt > today) return setError('A data do pagamento não pode ser no futuro.');
    setBusy(true);
    try {
      await api(`/api/finance/entries/${entry.id}/pay`, { method: 'POST', body: { method, paidAt } });
      onSaved(`${recv ? 'Recebimento' : 'Pagamento'} de ${brl(entry.amountCents)} registrado: ${entry.description}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={recv ? 'Confirmar recebimento' : 'Confirmar pagamento'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="list-row"><span className="grow">{entry.description}{entry.customer && <div className="cell-sub">{entry.customer.name}</div>}</span><b className="num">{brl(entry.amountCents)}</b></div>
        <div className="cell-sub">Vencimento {ymdBr(entry.dueDate)}{late ? `, venceu há ${late} ${late === 1 ? 'dia' : 'dias'}` : ''}.</div>
        <div className="row2">
          <div className="field"><label htmlFor="baixa-forma">Forma de pagamento</label><select id="baixa-forma" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></div>
          <div className="field"><label htmlFor="baixa-data">{recv ? 'Recebido em' : 'Pago em'}</label><input id="baixa-data" className="input" type="date" max={today} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></div>
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Voltar</button><button className="btn primary" disabled={busy}>{recv ? 'Confirmar recebimento' : 'Confirmar pagamento'}</button></div>
      </form>
    </Modal>
  );
}

function ReverseEntry({ entry, onClose, onSaved }: { entry: Entry; onClose: () => void; onSaved: (msg: string) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paid = entry.status === 'PAGO';
  const short = reason.trim().length < 5;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (short) return setError('Explique o motivo (mínimo 5 letras).');
    setBusy(true);
    try {
      await api(`/api/finance/entries/${entry.id}/reverse`, { method: 'POST', body: { reason: reason.trim() } });
      onSaved(paid ? `Estorno de ${brl(entry.amountCents)} lançado com a data de hoje.` : `Lançamento cancelado: ${entry.description}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={paid ? 'Estornar lançamento' : 'Cancelar lançamento'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="list-row"><span className="grow">{entry.description}</span><b className="num">{brl(entry.amountCents)}</b></div>
        <p className="muted" style={{ margin: 0 }}>
          {paid ? 'Será criado um lançamento contrário com a data de hoje. O original continua no histórico.' : 'O lançamento fica marcado como cancelado e continua no histórico.'}
        </p>
        <div className="field">
          <label htmlFor="estorno-motivo">Motivo (obrigatório)</label>
          <input id="estorno-motivo" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={paid ? 'Ex.: Pix devolvido ao cliente' : 'Ex.: lançado em duplicidade'} maxLength={300} autoFocus />
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Voltar</button><button className="btn primary danger" disabled={busy}>{paid ? 'Estornar' : 'Cancelar lançamento'}</button></div>
      </form>
    </Modal>
  );
}

const SHEET_COLS = ['Vencimento', 'Pago em', 'Tipo', 'Descrição', 'Categoria', 'Cliente', 'Pedido', 'Forma', 'Situação', 'Valor (R$)'];

function sheetRows(rows: Entry[], today: string) {
  return rows.map((e) => [
    ymdBr(e.dueDate), e.paidAt ? ymdBr(e.paidAt) : '', e.kind === 'RECEITA' ? 'Receita' : 'Despesa', e.description, e.category,
    e.customer?.name ?? '', e.order ? `#${e.order.number}` : '', e.method ? METHOD_LABEL[e.method]! : '', situationText(e, today),
    ((e.kind === 'DESPESA' ? -1 : 1) * e.amountCents / 100).toFixed(2).replace('.', ','),
  ]);
}

/** Mostra a planilha antes de baixar: a pessoa vê as colunas e confere os valores. */
function SheetPreview({ mes, rows, onClose, onDone }: { mes: string; rows: Entry[]; onClose: () => void; onDone: (msg: string) => void }) {
  const today = todayYmd();
  const data = sheetRows(rows, today);
  const file = `financeiro-${mes}.csv`;
  const live = rows.filter((e) => e.status === 'PAGO' && !e.reversedBy);
  const inC = live.filter((e) => e.kind === 'RECEITA').reduce((s, e) => s + e.amountCents, 0);
  const outC = live.filter((e) => e.kind === 'DESPESA').reduce((s, e) => s + e.amountCents, 0);
  function download() {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [SHEET_COLS, ...data].map((r) => r.map(cell).join(';'));
    // BOM + ";" para o Excel em português abrir com acentos e colunas certas.
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    onDone(`Arquivo ${file} enviado para a pasta Downloads (${rows.length} lançamentos).`);
  }
  return (
    <Modal title={`Planilha de ${monthName(mes)}`} onClose={onClose}>
      <div className="form">
        <p className="muted" style={{ margin: 0 }}>
          Arquivo <b>{file}</b> (CSV), abre no Excel, no Google Planilhas ou no LibreOffice. {rows.length} lançamentos, uma linha por conta, valores de despesa com sinal de menos.
        </p>
        <div className="sheet-wrap" role="region" aria-label="Prévia da planilha" tabIndex={0}>
          <table className="sheet">
            <thead><tr><th className="rn" />{SHEET_COLS.map((c, i) => <th key={c}><span className="col-letter">{String.fromCharCode(65 + i)}</span>{c}</th>)}</tr></thead>
            <tbody>
              {data.slice(0, 50).map((r, i) => (
                <tr key={i}><td className="rn">{i + 2}</td>{r.map((v, j) => <td key={j} className={j === 9 ? 'num right' : j < 2 ? 'num' : ''}>{v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.length > 50 && <small className="cell-sub">Mostrando 50 de {data.length} linhas. O arquivo tem todas.</small>}
        <div className="order-balance">
          <span>Recebido <b className="num">{brl(inC)}</b></span>
          <span>Pago <b className="num">{brl(outC)}</b></span>
          <span>Saldo <b className="num">{signed(inC - outC)}</b></span>
        </div>
        {IS_MOCK && <div className="alert info" role="note">No protótipo o arquivo não é baixado. No CRM instalado, o botão salva o arquivo na pasta Downloads do computador.</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Fechar</button>
          {!IS_MOCK && <button type="button" className="btn primary" onClick={download}><Download size={16} /> Baixar {file}</button>}
        </div>
      </div>
    </Modal>
  );
}
