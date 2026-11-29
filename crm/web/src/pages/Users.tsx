import { useState, type FormEvent } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface U { id: string; name: string; email: string; role: string; roleLabel: string; active: boolean; lastLoginAt: string | null; mustChangePassword: boolean; locked: boolean }
const ROLES = [['ADMIN', 'Administrador'], ['FINANCEIRO', 'Financeiro'], ['ATENDIMENTO', 'Atendimento'], ['PRODUCAO', 'Produção']];
const ROLE_HELP: Record<string, string> = {
  ADMIN: 'Tudo, inclusive usuários, auditoria e backup.',
  FINANCEIRO: 'Financeiro, relatórios e clientes.',
  ATENDIMENTO: 'Clientes, orçamentos e pedidos. Não vê o caixa.',
  PRODUCAO: 'Só a fila de pedidos, sem dados pessoais.',
};

export function Users() {
  const { me } = useAuth();
  const { data, error, loading, reload } = useApi<U[]>('/api/users');
  const [creating, setCreating] = useState(false);
  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function patch(u: U, body: object) {
    try { await api(`/api/users/${u.id}`, { method: 'PATCH', body }); setErr(null); reload(); } catch (e) { setErr((e as Error).message); }
  }
  async function reset(u: U) {
    try {
      const r = await api<{ temporaryPassword: string }>(`/api/users/${u.id}/reset-password`, { method: 'POST' });
      setTemp({ name: u.name, password: r.temporaryPassword });
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <PageHead title="Usuários" subtitle="Cada pessoa com seu próprio login. Nunca compartilhe senha.">
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Novo usuário</button>
      </PageHead>
      {(error || err) && <ErrorBox message={(error || err)!} />}
      <div className="grid g-4" style={{ marginBottom: 18 }}>
        {ROLES.map(([r, l]) => (
          <div className="card" key={r}><b>{l}</b><div className="cell-sub" style={{ marginTop: 4 }}>{ROLE_HELP[r!]}</div></div>
        ))}
      </div>
      <div className="card" style={{ padding: 8 }}>
        {loading && !data ? <Loading /> : (
          <table className="table">
            <thead><tr><th>Nome</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th /></tr></thead>
            <tbody>
              {data?.map((u) => (
                <tr key={u.id}>
                  <td><div className="cell-main">{u.name}{u.id === me?.id && <span className="cell-sub"> (você)</span>}</div><div className="cell-sub">{u.email}</div></td>
                  <td>
                    <select className="input" style={{ height: 34, width: 160 }} value={u.role} disabled={u.id === me?.id} onChange={(e) => patch(u, { role: e.target.value })}>
                      {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                  <td>{!u.active ? <Badge>Desativado</Badge> : u.locked ? <Badge tone="bad">Bloqueado</Badge> : u.mustChangePassword ? <Badge tone="warn">Aguardando 1º acesso</Badge> : <Badge tone="good" dot>Ativo</Badge>}</td>
                  <td className="num">{dateTime(u.lastLoginAt)}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => reset(u)}><KeyRound size={14} /> Nova senha</button>{' '}
                    {u.id !== me?.id && <button className="btn sm" onClick={() => patch(u, { active: !u.active })}>{u.active ? 'Desativar' : 'Reativar'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {creating && <NewUser onClose={() => setCreating(false)} onSaved={(name, password) => { setCreating(false); setTemp({ name, password }); reload(); }} />}
      {temp && (
        <Modal title="Senha provisória" onClose={() => setTemp(null)}>
          <p>Entregue esta senha pessoalmente para <b>{temp.name}</b>. Ela vale só para o primeiro acesso e não será mostrada de novo.</p>
          <div className="alert info mono" style={{ fontSize: 20, textAlign: 'center', letterSpacing: 1 }}>{temp.password}</div>
          <div className="actions"><button className="btn primary" onClick={() => setTemp(null)}>Anotei</button></div>
        </Modal>
      )}
    </>
  );
}

function NewUser({ onClose, onSaved }: { onClose: () => void; onSaved: (name: string, password: string) => void }) {
  const [f, setF] = useState({ name: '', email: '', role: 'ATENDIMENTO' });
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ temporaryPassword: string }>('/api/users', { method: 'POST', body: f });
      onSaved(f.name, r.temporaryPassword);
    } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal title="Novo usuário" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="field"><label>Nome</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label>E-mail (usado no login)</label><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
        <div className="field"><label>Perfil</label><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <p className="cell-sub" style={{ margin: 0 }}>{ROLE_HELP[f.role]}</p>
        {error && <div className="alert error">{error}</div>}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Criar e gerar senha</button></div>
      </form>
    </Modal>
  );
}
