import { useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, RotateCcw, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date, METHOD_LABEL, toCents } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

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
}

const METHODS = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA'];

export function Finance() {
  const { can } = useAuth();
  const [tipo, setTipo] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Entry | null>(null);
  const [reversing, setReversing] = useState<Entry | null>(null);
  const qs = new URLSearchParams({ ...(tipo && { tipo }), ...(status && { status }) }).toString();
  const { data, error, loading, reload } = useApi<{ total: number; rows: Entry[] }>(`/api/finance/entries?${qs}`);
  const today = new Date(new Date().toDateString());

  function statusBadge(e: Entry) {
    if (e.reversedBy) return <Badge tone="warn">Estornado</Badge>;
    if (e.reversalOfId) return <Badge tone="warn">Estorno</Badge>;
    if (e.status === 'ESTORNADO') return <Badge>Cancelado</Badge>;
    if (e.status === 'PAGO') return <Badge tone="good" dot>{e.kind === 'RECEITA' ? 'Recebido' : 'Pago'}</Badge>;
    if (new Date(e.dueDate) < today) return <Badge tone="bad" dot>Vencido</Badge>;
    return <Badge tone="info" dot>Pendente</Badge>;
  }

  return (
    <>
      <PageHead title="Financeiro" subtitle="Receitas e despesas. Nada é apagado: lançamentos errados são estornados com motivo.">
        {can('financeiro:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo lançamento</button>}
      </PageHead>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="tabs">
          {[['', 'Tudo'], ['RECEITA', 'Receitas'], ['DESPESA', 'Despesas']].map(([v, l]) => <button key={v} className={tipo === v ? 'on' : ''} onClick={() => setTipo(v!)}>{l}</button>)}
        </div>
        <div className="tabs">
          {[['', 'Todos'], ['PENDENTE', 'Pendentes'], ['PAGO', 'Pagos'], ['ESTORNADO', 'Cancelados']].map(([v, l]) => <button key={v} className={status === v ? 'on' : ''} onClick={() => setStatus(v!)}>{l}</button>)}
        </div>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="card" style={{ padding: 8 }}>
        {loading && !data ? <Loading /> : (
          <table className="table">
            <thead><tr><th>Descrição</th><th>Categoria</th><th>Vencimento</th><th>Forma</th><th>Situação</th><th className="right">Valor</th><th /></tr></thead>
            <tbody>
              {data?.rows.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span className="rank" style={e.kind === 'RECEITA' ? { background: 'rgba(0,184,240,.14)', color: '#0089b5' } : { background: 'rgba(236,28,140,.12)', color: '#c3126f' }}>
                        {e.kind === 'RECEITA' ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                      </span>
                      <div><div className="cell-main">{e.description}</div><div className="cell-sub">{e.customer?.name ?? (e.reversalNote ? `Motivo: ${e.reversalNote}` : '')}</div></div>
                    </div>
                  </td>
                  <td>{e.category}</td>
                  <td className="num">{date(e.dueDate)}</td>
                  <td>{e.method ? METHOD_LABEL[e.method] : '-'}</td>
                  <td>{statusBadge(e)}</td>
                  <td className="right num" style={{ fontWeight: 700, color: e.kind === 'RECEITA' ? 'var(--text)' : 'var(--magenta)' }}>
                    {e.kind === 'DESPESA' ? '− ' : ''}{brl(e.amountCents)}
                  </td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    {e.status === 'PENDENTE' && can('financeiro:editar') && <button className="btn sm" onClick={() => setPaying(e)}><CheckCircle2 size={14} /> Baixa</button>}{' '}
                    {!e.reversedBy && !e.reversalOfId && e.status !== 'ESTORNADO' && can('financeiro:estornar') && (
                      <button className="icon-btn" title={e.status === 'PAGO' ? 'Estornar' : 'Cancelar'} onClick={() => setReversing(e)} style={{ display: 'inline-grid' }}><RotateCcw size={15} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && !data.rows.length && <div className="empty">Nenhum lançamento.</div>}
      </div>
      {creating && <NewEntry onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload(); }} />}
      {paying && <PayEntry entry={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); reload(); }} />}
      {reversing && <ReverseEntry entry={reversing} onClose={() => setReversing(null)} onSaved={() => { setReversing(null); reload(); }} />}
    </>
  );
}

function NewEntry({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: 'RECEITA', description: '', category: 'Vendas', amount: '', dueDate: new Date().toISOString().slice(0, 10), paid: false, method: 'PIX' });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const amountCents = toCents(f.amount);
    if (!amountCents || amountCents <= 0) return setError('Informe um valor maior que zero.');
    try {
      await api('/api/finance/entries', { method: 'POST', body: { kind: f.kind, description: f.description, category: f.category, amountCents, dueDate: f.dueDate, paid: f.paid, method: f.paid ? f.method : undefined } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title="Novo lançamento" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={f.kind === 'RECEITA' ? 'on' : ''} onClick={() => { set('kind', 'RECEITA'); set('category', 'Vendas'); }}>Receita</button>
          <button type="button" className={f.kind === 'DESPESA' ? 'on' : ''} onClick={() => { set('kind', 'DESPESA'); set('category', 'Insumos'); }}>Despesa</button>
        </div>
        <div className="field"><label>Descrição</label><input className="input" value={f.description} onChange={(e) => set('description', e.target.value)} required /></div>
        <div className="row2">
          <div className="field"><label>Valor (R$)</label><input className="input num" inputMode="decimal" placeholder="0,00" value={f.amount} onChange={(e) => set('amount', e.target.value)} required /></div>
          <div className="field"><label>Vencimento</label><input className="input" type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} required /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Categoria</label><input className="input" value={f.category} onChange={(e) => set('category', e.target.value)} required /></div>
          <div className="field"><label>Forma</label><select className="input" value={f.method} disabled={!f.paid} onChange={(e) => set('method', e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></div>
        </div>
        <label className="check"><input type="checkbox" checked={f.paid} onChange={(e) => set('paid', e.target.checked)} /> Já foi {f.kind === 'RECEITA' ? 'recebido' : 'pago'}</label>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Salvar</button></div>
      </form>
    </Modal>
  );
}

function PayEntry({ entry, onClose, onSaved }: { entry: Entry; onClose: () => void; onSaved: () => void }) {
  const [method, setMethod] = useState('PIX');
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/finance/entries/${entry.id}/pay`, { method: 'POST', body: { method } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={entry.kind === 'RECEITA' ? 'Confirmar recebimento' : 'Confirmar pagamento'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="list-row"><span className="grow">{entry.description}</span><b className="num">{brl(entry.amountCents)}</b></div>
        <div className="field"><label>Forma de pagamento</label><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></div>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Confirmar</button></div>
      </form>
    </Modal>
  );
}

function ReverseEntry({ entry, onClose, onSaved }: { entry: Entry; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const paid = entry.status === 'PAGO';
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/finance/entries/${entry.id}/reverse`, { method: 'POST', body: { reason } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal title={paid ? 'Estornar lançamento' : 'Cancelar lançamento'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="list-row"><span className="grow">{entry.description}</span><b className="num">{brl(entry.amountCents)}</b></div>
        <p className="muted" style={{ margin: 0 }}>
          {paid ? 'Será criado um lançamento contrário com a data de hoje. O original continua no histórico.' : 'O lançamento fica marcado como cancelado e continua no histórico.'}
        </p>
        <div className="field"><label>Motivo (obrigatório)</label><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} /></div>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Voltar</button><button className="btn primary">{paid ? 'Estornar' : 'Cancelar lançamento'}</button></div>
      </form>
    </Modal>
  );
}
