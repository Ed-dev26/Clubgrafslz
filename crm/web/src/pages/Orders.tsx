import { useState, type FormEvent } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date, STATUS_LABEL } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface Order {
  id: string;
  number: number;
  status: string;
  totalCents: number;
  dueDate: string | null;
  createdAt: string;
  customer: { name: string };
  items: { quantity: number; product: { name: string } }[];
}

const FLOW = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'];
const COLORS: Record<string, string> = { ORCAMENTO: '#6B7390', ARTE: '#7A5AF8', APROVACAO: '#F79009', PRODUCAO: '#1F4BFF', PRONTO: '#12B76A', ENTREGUE: '#0B1433' };

export function Orders() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useApi<{ total: number; rows: Order[] }>('/api/orders?quadro=1');
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canMove = (next: string) => can('pedidos:editar') || ['PRODUCAO', 'PRONTO'].includes(next);

  async function move(o: Order) {
    const next = FLOW[FLOW.indexOf(o.status) + 1];
    if (!next) return;
    try {
      await api(`/api/orders/${o.id}/status`, { method: 'PATCH', body: { status: next } });
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const today = new Date(new Date().toDateString());
  return (
    <>
      <PageHead title="Pedidos" subtitle="Do orçamento à entrega. Avance a etapa com a seta.">
        {can('pedidos:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo pedido</button>}
      </PageHead>
      {(error || err) && <ErrorBox message={(error || err)!} onRetry={reload} />}
      {loading && !data ? <Loading /> : (
        <div className="kanban">
          {FLOW.map((st) => {
            const list = (data?.rows ?? []).filter((o) => o.status === st).slice(0, st === 'ENTREGUE' ? 6 : 50);
            return (
              <div className="kcol" key={st}>
                <div className="kcol-head">
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[st] }} />{STATUS_LABEL[st]}</span>
                  <span className="badge">{(data?.rows ?? []).filter((o) => o.status === st).length}</span>
                </div>
                {list.map((o) => {
                  const late = o.dueDate && new Date(o.dueDate) < today && st !== 'ENTREGUE';
                  const next = FLOW[FLOW.indexOf(st) + 1];
                  return (
                    <div className="kcard" key={o.id}>
                      <div className="n">#{o.number} · {date(o.createdAt)}</div>
                      <div className="c">{o.customer.name}</div>
                      <div className="items">{o.items.map((i) => `${i.quantity}× ${i.product.name}`).join(', ')}</div>
                      <div className="foot">
                        <b className="num">{brl(o.totalCents)}</b>
                        {next && canMove(next) && (
                          <button className="icon-btn" title={`Mover para ${STATUS_LABEL[next]}`} onClick={() => move(o)}><ChevronRight size={18} /></button>
                        )}
                      </div>
                      {late ? <Badge tone="bad">Atrasado</Badge> : o.dueDate && st !== 'ENTREGUE' ? <div className="cell-sub">Prazo: {date(o.dueDate)}</div> : null}
                    </div>
                  );
                })}
                {!list.length && <div className="cell-sub" style={{ textAlign: 'center', padding: 20 }}>Vazio</div>}
              </div>
            );
          })}
        </div>
      )}
      {creating && <NewOrder onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload(); }} />}
    </>
  );
}

function NewOrder({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const customers = useApi<{ rows: { id: string; name: string }[] }>('/api/customers?lista=1');
  const products = useApi<{ id: string; name: string; priceCents: number; leadDays: number }[]>('/api/products');
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState<{ productId: string; quantity: number }[]>([{ productId: '', quantity: 1 }]);
  const [error, setError] = useState<string | null>(null);
  const price = (id: string) => products.data?.find((p) => p.id === id)?.priceCents ?? 0;
  const total = items.reduce((s, i) => s + price(i.productId) * i.quantity, 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/api/orders', { method: 'POST', body: { customerId, items: items.filter((i) => i.productId) } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title="Novo pedido" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="field">
          <label>Cliente</label>
          <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            <option value="">Escolha...</option>
            {customers.data?.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 36px', gap: 8, alignItems: 'end' }}>
            <div className="field">
              <label>Produto</label>
              <select className="input" value={it.productId} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))} required>
                <option value="">Escolha...</option>
                {products.data?.map((p) => <option key={p.id} value={p.id}>{p.name} · {brl(p.priceCents)}</option>)}
              </select>
            </div>
            <div className="field"><label>Qtd.</label><input className="input" type="number" min={1} value={it.quantity} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x)))} /></div>
            <button type="button" className="icon-btn" style={{ height: 42 }} disabled={items.length === 1} onClick={() => setItems((s) => s.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn sm" style={{ justifySelf: 'start' }} onClick={() => setItems((s) => [...s, { productId: '', quantity: 1 }])}><Plus size={14} /> Item</button>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16 }}><span>Total</span><b className="num">{brl(total)}</b></div>
        <p className="cell-sub" style={{ margin: 0 }}>O preço é sempre o da tabela de produtos. O pedido começa como Orçamento.</p>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Criar pedido</button></div>
      </form>
    </Modal>
  );
}
