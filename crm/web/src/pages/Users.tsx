import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogOut, Minus, Pencil, Plus, Unlock, UserCheck, UserX } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface U {
  id: string; name: string; email: string; role: string; roleLabel: string; active: boolean; lastLoginAt: string | null;
  lastLoginIp?: string | null; mustChangePassword: boolean; locked: boolean; sessions?: number;
}
const ROLES = [['ADMIN', 'Administrador'], ['FINANCEIRO', 'Financeiro'], ['ATENDIMENTO', 'Atendimento'], ['PRODUCAO', 'Produção']] as const;
const ROLE_LABEL: Record<string, string> = Object.fromEntries(ROLES);
const ROLE_HELP: Record<string, string> = {
  ADMIN: 'Tudo, inclusive usuários, auditoria e backup.',
  FINANCEIRO: 'Financeiro, relatórios e clientes.',
  ATENDIMENTO: 'Clientes e pedidos. Não vê o caixa.',
  PRODUCAO: 'Só a fila de pedidos, sem valores nem dados pessoais.',
};
/** O que cada perfil pode fazer (igual às regras do servidor). */
const MATRIX: [string, string[]][] = [
  ['Ver o painel', ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO', 'PRODUCAO']],
  ['Ver valores em dinheiro no painel', ['ADMIN', 'FINANCEIRO']],
  ['Cadastrar e editar clientes', ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO']],
  ['Exportar ou anonimizar cliente (LGPD)', ['ADMIN']],
  ['Criar pedidos e dar desconto', ['ADMIN', 'ATENDIMENTO']],
  ['Ver a tabela de preços (produtos)', ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO']],
  ['Cadastrar e alterar produtos e preços', ['ADMIN']],
  ['Emitir recibo de pagamento (pedido entregue)', ['ADMIN', 'FINANCEIRO', 'ATENDIMENTO']],
  ['Mover pedido na produção', ['ADMIN', 'ATENDIMENTO', 'PRODUCAO']],
  ['Lançar, dar baixa e estornar no financeiro', ['ADMIN', 'FINANCEIRO']],
  ['Gerenciar usuários e ver a auditoria', ['ADMIN']],
  ['Backup do sistema', ['ADMIN']],
];

type Confirm = { title: string; text: string; button: string; danger?: boolean; run: () => Promise<string> };

function status(u: U) {
  if (!u.active) return <Badge>Desativado</Badge>;
  if (u.locked) return <Badge tone="bad" dot>Bloqueado</Badge>;
  if (u.mustChangePassword) return <Badge tone="warn">Aguardando 1º acesso</Badge>;
  return <Badge tone="good" dot>Ativo</Badge>;
}

export function Users() {
  const { me, logout } = useAuth();
  const { data, error, loading, reload } = useApi<U[]>('/api/users');
  const [editing, setEditing] = useState<U | 'new' | null>(null);
  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showMatrix, setShowMatrix] = useState(false);

  const counts = useMemo(() => ({
    ativos: data?.filter((u) => u.active).length ?? 0,
    bloqueados: data?.filter((u) => u.active && u.locked).length ?? 0,
    admins: data?.filter((u) => u.active && u.role === 'ADMIN').length ?? 0,
  }), [data]);

  const ask = (c: Confirm) => { setNotice(null); setConfirm(c); };
  const resetPw = (u: U) => ask({
    title: 'Gerar nova senha',
    text: `${u.name} vai sair de todos os computadores e precisará entrar com uma senha provisória, criando a própria senha em seguida.`,
    button: 'Gerar senha provisória',
    run: async () => {
      const r = await api<{ temporaryPassword: string }>(`/api/users/${u.id}/reset-password`, { method: 'POST' });
      setTemp({ name: u.name, password: r.temporaryPassword });
      return '';
    },
  });
  const unlock = (u: U) => ask({
    title: 'Desbloquear acesso',
    text: `${u.name} errou a senha 5 vezes. Desbloqueie só se tiver certeza de que foi a própria pessoa. A senha continua a mesma.`,
    button: 'Desbloquear',
    run: async () => { await api(`/api/users/${u.id}/unlock`, { method: 'POST' }); return `${u.name} pode entrar de novo.`; },
  });
  const disconnect = (u: U) => ask({
    title: 'Desconectar de todos os computadores',
    text: u.id === me?.id ? 'Você também sairá deste computador e precisará entrar de novo.' : `${u.name} sai de todos os computadores agora (use se esqueceu o CRM aberto ou se um PC sumiu).`,
    button: 'Desconectar',
    danger: true,
    run: async () => {
      const r = await api<{ encerradas: number; self: boolean }>(`/api/users/${u.id}/logout-all`, { method: 'POST' });
      if (r.self) { await logout(); return ''; }
      return `${u.name} foi desconectado de ${r.encerradas} ${r.encerradas === 1 ? 'computador' : 'computadores'}.`;
    },
  });
  const toggle = (u: U) => ask({
    title: u.active ? 'Desativar usuário' : 'Reativar usuário',
    text: u.active
      ? `${u.name} não consegue mais entrar e sai de todos os computadores. Nada que essa pessoa fez é apagado: o histórico continua na auditoria.`
      : `${u.name} volta a poder entrar, com o perfil ${u.roleLabel}.`,
    button: u.active ? 'Desativar' : 'Reativar',
    danger: u.active,
    run: async () => { await api(`/api/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } }); return u.active ? `${u.name} foi desativado.` : `${u.name} foi reativado.`; },
  });

  return (
    <>
      <PageHead title="Usuários" subtitle="Cada pessoa com seu próprio login. Nunca compartilhe senha.">
        <button className="btn" onClick={() => setShowMatrix((v) => !v)} aria-expanded={showMatrix}>{showMatrix ? 'Esconder' : 'O que cada perfil pode fazer'}</button>
        <button className="btn primary" onClick={() => { setNotice(null); setEditing('new'); }}><Plus size={16} /> Novo usuário</button>
      </PageHead>
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 14 }}>{notice}</div>}
      {error && <ErrorBox message={error} onRetry={reload} />}

      {data && (
        <div className="user-stats">
          <span><b>{counts.ativos}</b> ativos</span>
          <span className={counts.bloqueados ? 'bad' : ''}><b>{counts.bloqueados}</b> {counts.bloqueados === 1 ? 'bloqueado' : 'bloqueados'}</span>
          <span><b>{counts.admins}</b> {counts.admins === 1 ? 'administrador' : 'administradores'}</span>
        </div>
      )}

      {showMatrix && (
        <div className="card" style={{ padding: 8, marginBottom: 14 }}>
          <div className="table-wrap">
            <table className="table perm-table">
              <thead><tr><th>Pode...</th>{ROLES.map(([r, l]) => <th key={r} className="center" title={ROLE_HELP[r]}>{l}</th>)}</tr></thead>
              <tbody>
                {MATRIX.map(([what, roles]) => (
                  <tr key={what}>
                    <td>{what}</td>
                    {ROLES.map(([r, l]) => <td key={r} className="center" aria-label={`${l}: ${roles.includes(r) ? 'sim' : 'não'}`}>{roles.includes(r) ? <Check size={16} className="yes" /> : <Minus size={16} className="no" />}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!error && (
        <div className="card" style={{ padding: 8 }}>
          {loading && !data ? <Loading /> : (
            <div className="table-wrap">
              <table className="table users-table">
                <thead><tr><th>Nome</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th className="right">Ações</th></tr></thead>
                <tbody>
                  {data?.map((u) => (
                    <tr key={u.id} className={u.active ? '' : 'muted-row'}>
                      <td>
                        <div className="cell-main">{u.name}{u.id === me?.id && <span className="cell-sub"> (você)</span>}</div>
                        <div className="cell-sub">{u.email}</div>
                      </td>
                      <td className="col-role"><Badge tone={u.role === 'ADMIN' ? 'info' : 'neutral'}>{u.roleLabel}</Badge></td>
                      <td className="col-status">{status(u)}{!!u.sessions && u.active && <div className="cell-sub">Conectado em {u.sessions} {u.sessions === 1 ? 'computador' : 'computadores'}</div>}</td>
                      <td className="num col-last">{u.lastLoginAt ? dateTime(u.lastLoginAt) : 'Nunca entrou'}{u.lastLoginIp && <div className="cell-sub">PC {u.lastLoginIp}</div>}</td>
                      <td className="right user-actions"><div className="ua">
                        {u.locked && u.active && <button className="btn sm primary" onClick={() => unlock(u)}><Unlock size={14} /> Desbloquear</button>}
                        <button className="btn sm" onClick={() => { setNotice(null); setEditing(u); }}><Pencil size={14} /> Editar</button>
                        {u.id !== me?.id && u.active && <button className="btn sm" onClick={() => resetPw(u)}><KeyRound size={14} /> Nova senha</button>}
                        {u.active && !!u.sessions && <button className="btn sm" onClick={() => disconnect(u)}><LogOut size={14} /> Desconectar</button>}
                        {u.id !== me?.id && <button className="btn sm" onClick={() => toggle(u)}>{u.active ? <><UserX size={14} /> Desativar</> : <><UserCheck size={14} /> Reativar</>}</button>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {editing && (
        <UserForm
          user={editing === 'new' ? null : editing}
          isMe={editing !== 'new' && editing.id === me?.id}
          onClose={() => setEditing(null)}
          onSaved={(msg, pw) => { setEditing(null); if (pw) setTemp(pw); else setNotice(msg); reload(); }}
        />
      )}
      {confirm && <ConfirmBox c={confirm} onClose={() => setConfirm(null)} onDone={(msg) => { setConfirm(null); if (msg) setNotice(msg); reload(); }} />}
      {temp && <TempPassword name={temp.name} password={temp.password} onClose={() => { setTemp(null); reload(); }} />}
    </>
  );
}

function ConfirmBox({ c, onClose, onDone }: { c: Confirm; onClose: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    try { onDone(await c.run()); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <Modal title={c.title} onClose={onClose}>
      <div className="form">
        <p style={{ margin: 0 }}>{c.text}</p>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Voltar</button>
          <button type="button" className={`btn primary ${c.danger ? 'danger' : ''}`} onClick={go} disabled={busy}>{busy ? 'Aguarde...' : c.button}</button>
        </div>
      </div>
    </Modal>
  );
}

function TempPassword({ name, password, onClose }: { name: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(password); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <Modal title="Senha provisória" onClose={onClose}>
      <div className="form">
        <p style={{ margin: 0 }}>Entregue esta senha pessoalmente para <b>{name}</b>. Ela vale só para o primeiro acesso e <b>não será mostrada de novo</b>.</p>
        <div className="temp-pw mono" aria-label="Senha provisória">{password}</div>
        <button type="button" className="btn" onClick={copy} style={{ justifySelf: 'center' }}><Copy size={14} /> {copied ? 'Copiada' : 'Copiar senha'}</button>
        <p className="cell-sub" style={{ margin: 0 }}>Não mande por WhatsApp nem e-mail: quem ler a mensagem entra como essa pessoa.</p>
        <div className="actions"><button className="btn primary" onClick={onClose}>Já entreguei</button></div>
      </div>
    </Modal>
  );
}

function UserForm({ user, isMe, onClose, onSaved }: { user: U | null; isMe: boolean; onClose: () => void; onSaved: (msg: string, pw?: { name: string; password: string }) => void }) {
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'ATENDIMENTO' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problems: Record<string, string> = {};
  if (f.name.trim().length < 2) problems.name = 'Escreva o nome da pessoa.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) problems.email = 'E-mail inválido (ex.: pedro@clubgraf.com.br).';
  const show = (k: string) => (touched ? problems[k] : undefined);
  const roleChanged = !!user && user.role !== f.role;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    const first = Object.keys(problems)[0];
    if (first) { document.getElementById(`usr-${first}`)?.focus(); return; }
    setBusy(true); setError(null);
    try {
      if (!user) {
        const r = await api<{ temporaryPassword: string }>('/api/users', { method: 'POST', body: { name: f.name.trim(), email: f.email.trim(), role: f.role } });
        onSaved('', { name: f.name.trim(), password: r.temporaryPassword });
      } else {
        await api(`/api/users/${user.id}`, { method: 'PATCH', body: { name: f.name.trim(), email: f.email.trim(), ...(roleChanged ? { role: f.role } : {}) } });
        onSaved(roleChanged ? `${f.name.trim()} agora é ${ROLE_LABEL[f.role]} e precisa entrar de novo.` : `${f.name.trim()} atualizado.`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={user ? `Editar ${user.name}` : 'Novo usuário'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="usr-name">Nome</label>
          <input id="usr-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={100} aria-invalid={!!show('name')} autoFocus />
          {show('name') && <small className="field-error">{show('name')}</small>}
        </div>
        <div className="field">
          <label htmlFor="usr-email">E-mail (usado para entrar)</label>
          <input id="usr-email" className="input" type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={160} aria-invalid={!!show('email')} />
          {show('email') && <small className="field-error">{show('email')}</small>}
        </div>
        <div className="field">
          <label htmlFor="usr-role">Perfil</label>
          <select id="usr-role" className="input" value={f.role} disabled={isMe} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <small className="cell-sub">{isMe ? 'Você não pode mudar o seu próprio perfil.' : ROLE_HELP[f.role]}</small>
        </div>
        {roleChanged && <div className="alert info" role="note">Ao salvar, {user!.name} sai de todos os computadores e entra de novo já com o perfil {ROLE_LABEL[f.role]}.</div>}
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : user ? 'Salvar' : 'Criar e gerar senha'}</button>
        </div>
      </form>
    </Modal>
  );
}
