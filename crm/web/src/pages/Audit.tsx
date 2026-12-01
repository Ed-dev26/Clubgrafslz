import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, FileWarning, Lock, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { useApi } from '../lib/useApi';
import { ACTION_LABEL, dateTime } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface Row { id: string; at: string; userName: string | null; action: string; entity: string; label: string; ip: string | null; hasDetails: boolean }
interface Detail extends Omit<Row, 'hasDetails'> { changes: { field: string; label: string; before: string | null; after: string | null }[] }
interface Resp { total: number; pageSize: number; rows: Row[]; resumo: { falhas24h: number; bloqueios7d: number; lgpd30d: number; estornos30d: number } }

const GROUPS = [['', 'Tudo'], ['seguranca', 'Segurança'], ['acessos', 'Acessos e usuários'], ['clientes', 'Clientes'], ['pedidos', 'Pedidos'], ['financeiro', 'Financeiro'], ['sistema', 'Sistema']] as const;
const ENTITY_LABEL: Record<string, string> = { user: 'Usuário', customer: 'Cliente', order: 'Pedido', financial_entry: 'Lançamento', system: 'Sistema' };
const tone = (a: string) =>
  a.includes('falhou') || a.includes('bloqueado') ? 'bad' : a.startsWith('lgpd') || a.includes('estorn') || a.includes('cancel') || a.includes('redefinida') || a.includes('encerradas') ? 'warn' : a.includes('ok') ? 'good' : 'neutral';

export function Audit() {
  const [grupo, setGrupo] = useState('');
  const [quem, setQuem] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { setQ(busca.trim()); setPagina(1); }, 300);
    return () => clearTimeout(t);
  }, [busca]);
  useEffect(() => { if (pagina > 1 || window.scrollY > 0) window.scrollTo({ top: 0 }); }, [pagina]);
  const qs = new URLSearchParams({ pagina: String(pagina), ...(grupo && { grupo }), ...(quem && { quem }), ...(de && { de }), ...(ate && { ate }), ...(q && { busca: q }) }).toString();
  const { data, error, loading, reload } = useApi<Resp>(`/api/audit?${qs}`);
  const people = useApi<string[]>('/api/audit/pessoas');
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const r = data?.resumo;
  const go = (fn: () => void) => { fn(); setPagina(1); };
  const filtered = !!(grupo || quem || de || ate || q);

  return (
    <>
      <PageHead title="Auditoria" subtitle="Tudo o que acontece no sistema fica registrado. Ninguém consegue editar nem apagar este histórico.">
        <Badge tone="good"><ShieldCheck size={14} /> Registro protegido</Badge>
      </PageHead>

      {r && (
        <div className="audit-alerts">
          <button className={`audit-alert ${r.falhas24h >= 5 ? 'bad' : ''}`} onClick={() => go(() => setGrupo('seguranca'))}>
            <AlertTriangle size={18} /><span><b>{r.falhas24h}</b> {r.falhas24h === 1 ? 'senha errada' : 'senhas erradas'} nas últimas 24 h</span>
          </button>
          <button className={`audit-alert ${r.bloqueios7d ? 'bad' : ''}`} onClick={() => go(() => setGrupo('seguranca'))}>
            <Lock size={18} /><span><b>{r.bloqueios7d}</b> {r.bloqueios7d === 1 ? 'bloqueio' : 'bloqueios'} em 7 dias</span>
          </button>
          <button className="audit-alert" onClick={() => go(() => setGrupo('clientes'))}>
            <FileWarning size={18} /><span><b>{r.lgpd30d}</b> {r.lgpd30d === 1 ? 'ação' : 'ações'} de LGPD em 30 dias</span>
          </button>
          <button className="audit-alert" onClick={() => go(() => setGrupo('financeiro'))}>
            <RotateCcw size={18} /><span><b>{r.estornos30d}</b> {r.estornos30d === 1 ? 'estorno ou cancelamento' : 'estornos ou cancelamentos'} em 30 dias</span>
          </button>
        </div>
      )}

      <div className="tabs audit-tabs" role="group" aria-label="Assunto" style={{ marginBottom: 12 }}>
        {GROUPS.map(([v, l]) => <button key={v} aria-pressed={grupo === v} className={grupo === v ? 'on' : ''} onClick={() => go(() => setGrupo(v))}>{l}</button>)}
      </div>
      <div className="audit-filters">
        <div className="field">
          <label htmlFor="aud-quem">Quem</label>
          <select id="aud-quem" className="input" value={quem} onChange={(e) => go(() => setQuem(e.target.value))}>
            <option value="">Todas as pessoas</option>
            {people.data?.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="aud-de">De</label><input id="aud-de" className="input" type="date" value={de} max={ate || undefined} onChange={(e) => go(() => setDe(e.target.value))} /></div>
        <div className="field"><label htmlFor="aud-ate">Até</label><input id="aud-ate" className="input" type="date" value={ate} min={de || undefined} onChange={(e) => go(() => setAte(e.target.value))} /></div>
        <div className="field grow">
          <label htmlFor="aud-busca">Buscar</label>
          <div className="search"><Search size={16} /><input id="aud-busca" className="input" type="search" placeholder="Cliente, pedido, e-mail ou PC" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        </div>
        {filtered && <button className="btn sm" style={{ alignSelf: 'end' }} onClick={() => go(() => { setGrupo(''); setQuem(''); setDe(''); setAte(''); setBusca(''); setQ(''); })}>Limpar filtros</button>}
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && (
        <div className="card" style={{ padding: 8 }}>
          {loading && !data ? <Loading /> : data && !data.rows.length ? (
            <div className="empty">{filtered ? 'Nada registrado com esses filtros.' : 'Nenhum registro ainda. Tudo o que for feito no sistema aparece aqui.'}</div>
          ) : (
            <div className="table-wrap" aria-busy={loading}>
              <table className="table audit-table">
                <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Em quê</th><th>Computador</th></tr></thead>
                <tbody>
                  {data?.rows.map((a) => (
                    <tr key={a.id} onClick={() => setOpenId(a.id)} style={{ cursor: 'pointer' }}>
                      <td className="num col-when">{dateTime(a.at)}</td>
                      <td className="col-who">{a.userName ?? <span className="muted">Não identificado</span>}</td>
                      <td className="col-what"><Badge tone={tone(a.action)}>{ACTION_LABEL[a.action] ?? a.action}</Badge></td>
                      <td className="col-on">
                        <button className="link-btn" onClick={(e) => { e.stopPropagation(); setOpenId(a.id); }}>
                          <span className="cell-sub">{ENTITY_LABEL[a.entity] ?? a.entity}: </span>{a.label}
                        </button>
                        {a.hasDetails && <span className="cell-sub"> · ver o que mudou</span>}
                      </td>
                      <td className="mono muted col-ip">{a.ip ?? '-'}</td>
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
      {openId && <AuditDetail id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function AuditDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = useApi<Detail>(`/api/audit/${id}`);
  return (
    <Modal title="Registro da auditoria" onClose={onClose}>
      {error ? <ErrorBox message={error} /> : !data ? <Loading /> : (
        <div className="form">
          <div className="detail-grid">
            <div><div className="cell-sub">Quando</div><b className="num">{dateTime(data.at)}</b></div>
            <div><div className="cell-sub">Quem</div><b>{data.userName ?? 'Não identificado'}</b></div>
            <div><div className="cell-sub">O quê</div><Badge tone={tone(data.action)}>{ACTION_LABEL[data.action] ?? data.action}</Badge></div>
            <div><div className="cell-sub">Computador</div><b className="mono">{data.ip ?? '-'}</b></div>
            <div style={{ gridColumn: '1 / -1' }}><div className="cell-sub">Em quê</div><b className="wrap">{ENTITY_LABEL[data.entity] ?? data.entity}: {data.label}</b></div>
          </div>
          {data.changes.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Campo</th><th>Antes</th><th>Depois</th></tr></thead>
                <tbody>
                  {data.changes.map((c) => (
                    <tr key={c.field}><td>{c.label}</td><td className="muted">{c.before ?? '-'}</td><td><b>{c.after ?? '-'}</b></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>Nenhum campo foi alterado nesta ação.</p>}
          <p className="cell-sub" style={{ margin: 0 }}>CPF, telefone e senhas nunca aparecem aqui por completo.</p>
          <div className="actions"><button className="btn primary" onClick={onClose}>Fechar</button></div>
        </div>
      )}
    </Modal>
  );
}
