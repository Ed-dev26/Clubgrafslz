import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Download, Plus, Search, ShieldOff, User } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date, doc, phone, STATUS_LABEL } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface Customer {
  id: string;
  type: 'PF' | 'PJ';
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  marketingConsent: boolean;
  anonymized: boolean;
  createdAt: string;
  orders?: number;
  spentCents?: number;
}

export function Customers() {
  const { can } = useAuth();
  const [busca, setBusca] = useState('');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setQ(busca), 300);
    return () => clearTimeout(t);
  }, [busca]);
  const { data, error, loading, reload } = useApi<{ total: number; rows: Customer[] }>(`/api/customers?busca=${encodeURIComponent(q)}`);

  return (
    <>
      <PageHead title="Clientes" subtitle={data ? `${data.total} clientes cadastrados` : undefined}>
        <div className="search">
          <Search size={16} />
          <input className="input" placeholder="Buscar por nome, e-mail ou CPF/CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {can('clientes:editar') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo cliente</button>}
      </PageHead>
      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="card" style={{ padding: 8 }}>
        {loading && !data ? <Loading /> : (
          <table className="table">
            <thead>
              <tr><th>Cliente</th><th>CPF / CNPJ</th><th>Contato</th><th>Cidade</th><th className="right">Pedidos</th><th className="right">Total comprado</th><th>Marketing</th></tr>
            </thead>
            <tbody>
              {data?.rows.map((c) => (
                <tr key={c.id} onClick={() => setOpenId(c.id)} style={{ cursor: 'pointer' }}>
                  <td>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span className="rank" style={{ width: 34, height: 34 }}>{c.type === 'PJ' ? <Building2 size={16} /> : <User size={16} />}</span>
                      <div><div className="cell-main">{c.name}</div><div className="cell-sub">{c.type === 'PJ' ? 'Empresa' : 'Pessoa física'} · desde {date(c.createdAt)}</div></div>
                    </div>
                  </td>
                  <td className="num">{doc(c.document)}</td>
                  <td style={{ whiteSpace: "nowrap" }}><div className="num">{phone(c.phone)}</div><div className="cell-sub">{c.email}</div></td>
                  <td>{c.city ?? '-'}</td>
                  <td className="right num">{c.orders}</td>
                  <td className="right num"><b>{brl(c.spentCents ?? 0)}</b></td>
                  <td>{c.anonymized ? <Badge>Anonimizado</Badge> : c.marketingConsent ? <Badge tone="good" dot>Autorizou</Badge> : <Badge dot>Não</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && !data.rows.length && <div className="empty">Nenhum cliente encontrado.</div>}
      </div>
      {creating && <CustomerForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload(); }} />}
      {openId && <CustomerDetail id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  );
}

function CustomerForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ type: 'PF' as 'PF' | 'PJ', name: '', document: '', phone: '', email: '', city: 'São Luís', marketingConsent: false });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: unknown) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/api/customers', { method: 'POST', body: { ...f, legalBasis: 'CONTRATO' } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal title="Novo cliente" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={f.type === 'PF' ? 'on' : ''} onClick={() => set('type', 'PF')}>Pessoa física</button>
          <button type="button" className={f.type === 'PJ' ? 'on' : ''} onClick={() => set('type', 'PJ')}>Empresa</button>
        </div>
        <div className="field"><label>{f.type === 'PF' ? 'Nome completo' : 'Razão social / nome'}</label><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} required /></div>
        <div className="row2">
          <div className="field"><label>{f.type === 'PF' ? 'CPF' : 'CNPJ'} (opcional)</label><input className="input" value={f.document} onChange={(e) => set('document', e.target.value)} /></div>
          <div className="field"><label>WhatsApp</label><input className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="(98) 9...." /></div>
        </div>
        <div className="row2">
          <div className="field"><label>E-mail</label><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
          <div className="field"><label>Cidade</label><input className="input" value={f.city} onChange={(e) => set('city', e.target.value)} /></div>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.marketingConsent} onChange={(e) => set('marketingConsent', e.target.checked)} />
          <span>O cliente autorizou receber promoções pelo WhatsApp (consentimento LGPD). Sem isso, usamos os dados só para o pedido.</span>
        </label>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Salvar cliente</button></div>
      </form>
    </Modal>
  );
}

function CustomerDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { can } = useAuth();
  const { data, error, reload } = useApi<Customer & { orders: { id: string; number: number; status: string; totalCents: number; createdAt: string }[] }>(`/api/customers/${id}`);
  const [msg, setMsg] = useState<string | null>(null);

  async function exportData() {
    const d = await api(`/api/customers/${id}/export`);
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dados-cliente-${id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Arquivo gerado. Entregue ao cliente por um canal seguro.');
  }
  async function anonymize() {
    if (!window.confirm('Anonimizar remove nome, documento e contatos deste cliente para sempre. Pedidos e valores continuam. Confirmar?')) return;
    await api(`/api/customers/${id}/anonymize`, { method: 'POST' });
    reload();
    onChanged();
    setMsg('Cliente anonimizado.');
  }

  return (
    <Modal title={data?.name ?? 'Cliente'} onClose={onClose}>
      {error && <ErrorBox message={error} />}
      {!data ? <Loading /> : (
        <div className="form">
          <div className="row2">
            <div><div className="cell-sub">{data.type === 'PF' ? 'CPF' : 'CNPJ'}</div><div className="num">{doc(data.document)}</div></div>
            <div><div className="cell-sub">WhatsApp</div><div className="num">{phone(data.phone)}</div></div>
            <div><div className="cell-sub">E-mail</div><div>{data.email ?? '-'}</div></div>
            <div><div className="cell-sub">Cidade</div><div>{data.city ?? '-'}</div></div>
          </div>
          <div>
            <div className="cell-sub" style={{ marginBottom: 6 }}>Últimos pedidos</div>
            {data.orders.slice(0, 6).map((o) => (
              <div className="list-row" key={o.id}>
                <span className="grow">#{o.number} · {date(o.createdAt)}</span>
                <Badge tone={o.status === 'ENTREGUE' ? 'good' : o.status === 'CANCELADO' ? 'bad' : 'info'}>{STATUS_LABEL[o.status]}</Badge>
                <b className="num">{brl(o.totalCents)}</b>
              </div>
            ))}
            {!data.orders.length && <div className="muted">Nenhum pedido ainda.</div>}
          </div>
          {can('clientes:lgpd') && !data.anonymized && (
            <div className="card" style={{ background: 'var(--card-2)', boxShadow: 'none' }}>
              <b>Direitos do titular (LGPD)</b>
              <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>Use quando o cliente pedir uma cópia dos dados ou a exclusão.</p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn sm" onClick={exportData}><Download size={15} /> Exportar dados</button>
                <button className="btn sm danger" onClick={anonymize}><ShieldOff size={15} /> Anonimizar</button>
              </div>
            </div>
          )}
          {msg && <div className="alert ok">{msg}</div>}
        </div>
      )}
    </Modal>
  );
}
