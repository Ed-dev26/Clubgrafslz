import { useEffect, useState, type FormEvent } from 'react';
import { Building2, ChevronLeft, ChevronRight, Download, FileText, MessageCircle, Pencil, Plus, RotateCcw, Search, ShieldOff, User, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date, doc, phone, STATUS_LABEL } from '../lib/format';
import { documentProblem, maskDocument, maskPhone, onlyDigits, phoneProblem } from '../lib/documents';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';
import { ORIGINS } from '../lib/origins';
import { NewOrder } from './Orders';
import { LgpdReport } from './LgpdReport';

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
  origin?: string | null;
  orders?: number;
  spentCents?: number;
}
type Detail = Omit<Customer, 'orders'> & { orders: { id: string; number: number; status: string; totalCents: number; createdAt: string; items?: { productId: string; quantity: number; name: string }[] }[] };

const PAGE = 20;

export function Customers() {
  const { can } = useAuth();
  const [busca, setBusca] = useState('');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { setQ(busca.trim()); setPagina(1); }, 300);
    return () => clearTimeout(t);
  }, [busca]);
  const { data, error, loading, reload } = useApi<{ total: number; rows: Customer[] }>(`/api/customers?busca=${encodeURIComponent(q)}&pagina=${pagina}`);
  // Ao trocar de página, volta para o topo da lista.
  useEffect(() => { if (pagina > 1 || window.scrollY > 0) window.scrollTo({ top: 0 }); }, [pagina]);
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  function saved(c: Customer, isNew: boolean) {
    setEditing(null);
    setNotice(isNew ? `${c.name} cadastrado.` : `${c.name} atualizado.`);
    reload();
  }

  return (
    <>
      <PageHead title="Clientes" subtitle={data ? (q ? `${data.total} encontrados` : `${data.total} clientes cadastrados`) : undefined}>
        <div className="search">
          <Search size={16} />
          <input id="busca-clientes" className="input" type="search" aria-label="Buscar cliente" placeholder="Nome, WhatsApp, e-mail ou CPF/CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {can('clientes:editar') && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> Novo cliente</button>}
      </PageHead>
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 14 }}>{notice}</div>}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && (
        <div className="card" style={{ padding: 8 }}>
          {loading && !data ? <Loading /> : data && !data.rows.length ? (
            q ? (
              <div className="empty">Nenhum cliente encontrado para "{q}".<br />Confira a grafia ou busque pelo WhatsApp.</div>
            ) : (
              <div className="empty">
                <UserPlus size={28} />
                <div style={{ margin: '8px 0 12px' }}>Nenhum cliente cadastrado ainda.</div>
                {can('clientes:editar') && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> Cadastrar o primeiro cliente</button>}
              </div>
            )
          ) : (
            <div className="table-wrap" aria-busy={loading}>
              <table className="table customers-table">
                <thead>
                  <tr><th>Cliente</th><th>CPF / CNPJ</th><th>Contato</th><th>Cidade</th><th className="right">Pedidos</th><th className="right">Total comprado</th><th>Promoções</th></tr>
                </thead>
                <tbody>
                  {data?.rows.map((c) => (
                    <tr key={c.id} onClick={() => setOpenId(c.id)} style={{ cursor: 'pointer' }}>
                      <td>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <span className="rank" style={{ width: 34, height: 34, flex: 'none' }}>{c.type === 'PJ' ? <Building2 size={16} /> : <User size={16} />}</span>
                          <div style={{ minWidth: 0 }}>
                            <button className="link-btn cell-main" onClick={(e) => { e.stopPropagation(); setOpenId(c.id); }}>{c.name}</button>
                            <div className="cell-sub">{c.type === 'PJ' ? 'Empresa' : 'Pessoa física'} · desde {date(c.createdAt)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num col-doc">{doc(c.document)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}><div className="num">{phone(c.phone)}</div><div className="cell-sub col-email">{c.email}</div></td>
                      <td className="col-city">{c.city ?? '-'}</td>
                      <td className="right num col-orders">{c.orders}</td>
                      <td className="right num"><b>{brl(c.spentCents ?? 0)}</b></td>
                      <td className="col-mkt">{c.anonymized ? <Badge>Anonimizado</Badge> : c.marketingConsent ? <Badge tone="good" dot>Autorizou</Badge> : <Badge dot>Não</Badge>}</td>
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
      {editing && <CustomerForm customer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(c) => saved(c, editing === 'new')} />}
      {openId && (
        <CustomerDetail
          id={openId}
          onClose={() => setOpenId(null)}
          onEdit={(c) => { setOpenId(null); setEditing(c); }}
          onChanged={reload}
        />
      )}
    </>
  );
}

function CustomerForm({ customer, onClose, onSaved }: { customer: Customer | null; onClose: () => void; onSaved: (c: Customer) => void }) {
  const [f, setF] = useState({
    type: customer?.type ?? ('PF' as 'PF' | 'PJ'),
    name: customer?.name ?? '',
    document: customer?.document ? maskDocument(customer.document, customer.type) : '',
    phone: customer?.phone ? maskPhone(customer.phone) : '',
    email: customer?.email ?? '',
    city: customer?.city ?? 'São Luís',
    marketingConsent: customer?.marketingConsent ?? false,
    origin: customer?.origin ?? '',
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  const docErr = documentProblem(f.document, f.type);
  const phoneErr = phoneProblem(f.phone);
  const invalid = !!docErr || !!phoneErr || f.name.trim().length < 2;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched({ document: true, phone: true, name: true });
    if (invalid) return;
    setBusy(true);
    try {
      const body = { ...f, origin: f.origin || null, document: onlyDigits(f.document), phone: onlyDigits(f.phone), legalBasis: 'CONTRATO' };
      const c = customer
        ? await api<Customer>(`/api/customers/${customer.id}`, { method: 'PUT', body })
        : await api<Customer>('/api/customers', { method: 'POST', body });
      onSaved(c);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={customer ? 'Editar cliente' : 'Novo cliente'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="tabs" role="group" aria-label="Tipo de cliente">
          <button type="button" aria-pressed={f.type === 'PF'} className={f.type === 'PF' ? 'on' : ''} onClick={() => setF((s) => ({ ...s, type: 'PF', document: maskDocument(s.document, 'PF') }))}>Pessoa física</button>
          <button type="button" aria-pressed={f.type === 'PJ'} className={f.type === 'PJ' ? 'on' : ''} onClick={() => setF((s) => ({ ...s, type: 'PJ', document: maskDocument(s.document, 'PJ') }))}>Empresa</button>
        </div>
        <div className="field">
          <label htmlFor="cli-nome">{f.type === 'PF' ? 'Nome completo' : 'Razão social ou nome da empresa'}</label>
          <input id="cli-nome" className="input" value={f.name} onChange={(e) => set('name', e.target.value)} onBlur={() => setTouched((t) => ({ ...t, name: true }))} autoFocus />
          {touched.name && f.name.trim().length < 2 && <small className="field-error">Informe o nome do cliente.</small>}
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="cli-doc">{f.type === 'PF' ? 'CPF' : 'CNPJ'} (opcional)</label>
            <input id="cli-doc" className="input num" inputMode="numeric" value={f.document} placeholder={f.type === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
              onChange={(e) => set('document', maskDocument(e.target.value, f.type))} onBlur={() => setTouched((t) => ({ ...t, document: true }))} aria-invalid={touched.document && !!docErr} />
            {touched.document && docErr && <small className="field-error">{docErr}</small>}
          </div>
          <div className="field">
            <label htmlFor="cli-tel">WhatsApp</label>
            <input id="cli-tel" className="input num" inputMode="tel" value={f.phone} placeholder="(98) 98888-7777"
              onChange={(e) => set('phone', maskPhone(e.target.value))} onBlur={() => setTouched((t) => ({ ...t, phone: true }))} aria-invalid={touched.phone && !!phoneErr} />
            {touched.phone && phoneErr && <small className="field-error">{phoneErr}</small>}
          </div>
        </div>
        <div className="row2">
          <div className="field"><label htmlFor="cli-email">E-mail</label><input id="cli-email" className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
          <div className="field"><label htmlFor="cli-cidade">Cidade</label><input id="cli-cidade" className="input" value={f.city} onChange={(e) => set('city', e.target.value)} /></div>
        </div>
        <div className="field">
          <label htmlFor="cli-origem">Como conheceu a ClubGraf?</label>
          <select id="cli-origem" className="input" value={f.origin} onChange={(e) => set('origin', e.target.value)}>
            <option value="">Não perguntei</option>
            {ORIGINS.map((o) => <option key={o}>{o}</option>)}
          </select>
          <small className="cell-sub">Pergunte no primeiro atendimento. Mostra no painel de onde vêm os clientes.</small>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.marketingConsent} onChange={(e) => set('marketingConsent', e.target.checked)} />
          <span>O cliente autorizou receber promoções pelo WhatsApp (consentimento LGPD). Sem isso, usamos os dados só para o pedido.</span>
        </label>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : customer ? 'Salvar alterações' : 'Salvar cliente'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CustomerDetail({ id, onClose, onEdit, onChanged }: { id: string; onClose: () => void; onEdit: (c: Customer) => void; onChanged: () => void }) {
  const { can } = useAuth();
  const { data, error, reload } = useApi<Detail>(`/api/customers/${id}`);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [repeat, setRepeat] = useState<{ number: number; items: { productId: string; quantity: number }[] } | null>(null);
  const [report, setReport] = useState(false);

  async function exportData() {
    try {
      const d = await api(`/api/customers/${id}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `dados-cliente-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg('Arquivo gerado. Entregue ao cliente por um canal seguro.');
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function anonymize() {
    setBusy(true);
    try {
      await api(`/api/customers/${id}/anonymize`, { method: 'POST' });
      setConfirming(false);
      reload();
      onChanged();
      setMsg('Cliente anonimizado. Pedidos e valores continuam, sem dados pessoais.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const wa = data?.phone && !data.phone.includes('*') ? `https://wa.me/55${onlyDigits(data.phone)}` : null;
  const spentCents = data?.orders.filter((o) => o.status !== 'CANCELADO').reduce((s, o) => s + o.totalCents, 0) ?? 0;

  return (
    <Modal title={data?.name ?? 'Cliente'} onClose={onClose}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : data && (
        <div className="form">
          <div className="detail-grid">
            <div><div className="cell-sub">{data.type === 'PF' ? 'CPF' : 'CNPJ'}</div><div className="num">{doc(data.document)}</div></div>
            <div><div className="cell-sub">WhatsApp</div><div className="num">{phone(data.phone)}</div></div>
            <div><div className="cell-sub">E-mail</div><div className="wrap">{data.email ?? '-'}</div></div>
            <div><div className="cell-sub">Cidade</div><div>{data.city ?? '-'}</div></div>
            <div><div className="cell-sub">Total comprado</div><div className="num"><b>{brl(spentCents)}</b></div></div>
            <div><div className="cell-sub">Promoções</div><div>{data.marketingConsent ? 'Autorizou' : 'Não autorizou'}</div></div>
            <div><div className="cell-sub">Como conheceu</div><div>{data.origin ?? <span className="muted">Não informado</span>}</div></div>
          </div>
          {!data.anonymized && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {can('clientes:editar') && <button className="btn sm" onClick={() => onEdit(data as unknown as Customer)}><Pencil size={15} /> Editar</button>}
              {wa && <a className="btn sm" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Abrir WhatsApp</a>}
            </div>
          )}
          <div>
            <div className="cell-sub" style={{ marginBottom: 6 }}>Últimos pedidos</div>
            {data.orders.slice(0, 6).map((o) => (
              <div className="list-row cust-order" key={o.id}>
                <span className="grow">
                  #{o.number} · {date(o.createdAt)}
                  {o.items && <span className="cell-sub" style={{ display: 'block' }}>{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>}
                </span>
                <Badge tone={o.status === 'ENTREGUE' ? 'good' : o.status === 'CANCELADO' ? 'bad' : 'info'}>{STATUS_LABEL[o.status]}</Badge>
                <b className="num">{brl(o.totalCents)}</b>
                {o.items && can('pedidos:editar') && !data.anonymized && (
                  <button className="btn sm" aria-label={`Repetir pedido ${o.number}`} onClick={() => setRepeat({ number: o.number, items: o.items! })}><RotateCcw size={14} /> Repetir</button>
                )}
              </div>
            ))}
            {!data.orders.length && <div className="muted">Nenhum pedido ainda.</div>}
          </div>
          {can('clientes:lgpd') && !data.anonymized && (
            <div className="card" style={{ background: 'var(--card-2)', boxShadow: 'none' }}>
              <b>Direitos do titular (LGPD)</b>
              <p className="muted" style={{ margin: '4px 0 12px', fontSize: 13 }}>Use quando o cliente pedir uma cópia dos dados ou a exclusão.</p>
              {!confirming ? (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn sm primary" onClick={() => setReport(true)}><FileText size={15} /> Dados do cliente (PDF)</button>
                  <button className="btn sm" onClick={exportData}><Download size={15} /> Exportar arquivo</button>
                  <button className="btn sm danger" onClick={() => setConfirming(true)}><ShieldOff size={15} /> Anonimizar</button>
                </div>
              ) : (
                <div className="confirm-box" role="alert">
                  <p style={{ margin: '0 0 8px' }}><b>Isso não pode ser desfeito.</b> Nome, documento e contatos de {data.name} serão apagados para sempre. Pedidos e valores continuam.</p>
                  <label htmlFor="confirma-anon" className="cell-sub">Para confirmar, digite ANONIMIZAR</label>
                  <input id="confirma-anon" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
                  <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                    <button className="btn sm" onClick={() => { setConfirming(false); setTyped(''); }}>Cancelar</button>
                    <button className="btn sm danger" disabled={typed.trim().toUpperCase() !== 'ANONIMIZAR' || busy} onClick={anonymize}><ShieldOff size={15} /> Anonimizar agora</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {msg && <div className="alert ok" role="status">{msg}</div>}
        </div>
      )}
      {report && <LgpdReport customerId={id} onClose={() => setReport(false)} />}
      {repeat && data && (
        <NewOrder
          initial={{ customer: { id: data.id, name: data.name }, items: repeat.items, from: repeat.number }}
          onClose={() => setRepeat(null)}
          onSaved={(o) => { setRepeat(null); reload(); setMsg(`Pedido #${o.number} criado como Orçamento, repetindo o pedido #${repeat.number}. Ele está em Pedidos.`); }}
        />
      )}
    </Modal>
  );
}
