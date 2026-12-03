import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { IS_MOCK } from '../mock/config';
import ilustracao from '../assets/login-ilustracao.svg';

export function Login() {
  const { refresh } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-art">
        <div className="login-logo">
          <img src={`${import.meta.env.BASE_URL}logo-clubgraf.png`} alt="Logo ClubGraf" />
          <div><b>ClubGraf</b><small>Soluções gráficas · CRM</small></div>
        </div>
        <img className="login-ilustra" src={ilustracao} alt="" aria-hidden />
        <div>
          <h1>Clientes, pedidos e caixa num lugar só.</h1>
          <p>Acompanhe cada pedido do orçamento à entrega e saiba quanto entrou e saiu no mês.</p>
        </div>
        <div className="dots" aria-hidden><i style={{ background: '#00B8F0' }} /><i style={{ background: '#EC1C8C' }} /><i style={{ background: '#FFE100' }} /></div>
      </section>
      <section className="login-form">
        <form className="login-box form" onSubmit={submit}>
          <div>
            <img src={`${import.meta.env.BASE_URL}logo-clubgraf.png`} className="form-logo" alt="Logo ClubGraf" />
            <h2>Entrar</h2>
            <p className="sub">Use o e-mail e a senha que o administrador criou para você.</p>
          </div>
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="senha">Senha</label>
            <input id="senha" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <div className="alert error">{error}</div>}
          <button className="btn primary" style={{ height: 46 }} disabled={busy}><Lock size={16} /> {busy ? 'Entrando...' : 'Entrar'}</button>
          <div className="lock-note"><ShieldCheck size={16} /> Conexão protegida. Após 5 tentativas erradas o acesso é bloqueado por 15 min.</div>
          {IS_MOCK && (
            <div className="demo-users">
              <b>Protótipo: entre como</b> <span className="muted">(senha Demo2026clubgraf)</span>
              {[['admin@clubgraf.local', 'Administrador'], ['financeiro@clubgraf.local', 'Financeiro'], ['atendimento@clubgraf.local', 'Atendimento'], ['producao@clubgraf.local', 'Produção'], ['novo@clubgraf.local', 'Funcionário novo (1º acesso)']].map(([e, l]) => (
                <button type="button" key={e} onClick={() => { setEmail(e!); setPassword('Demo2026clubgraf'); }}>{l}</button>
              ))}
            </div>
          )}
        </form>
      </section>
    </div>
  );
}

export function ChangePassword({ forced }: { forced?: boolean }) {
  const { refresh, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) return setError('As duas senhas novas não são iguais.');
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { current, next } });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-form" style={{ minHeight: '100%' }}>
      <form className="login-box form card" onSubmit={submit}>
        <div>
          <img src={`${import.meta.env.BASE_URL}logo-clubgraf.png`} alt="ClubGraf" width={56} height={56} style={{ borderRadius: '50%', marginBottom: 10 }} />
          <h2>Crie sua senha</h2>
          <p className="sub">{forced ? 'No primeiro acesso, troque a senha provisória por uma só sua.' : 'Troque sua senha.'}</p>
        </div>
        <div className="field"><label htmlFor="senha-atual">Senha atual</label><input id="senha-atual" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
        <div className="field"><label htmlFor="nova-senha">Nova senha</label><input id="nova-senha" className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></div>
        <div className="field"><label htmlFor="repita-senha">Repita a nova senha</label><input id="repita-senha" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></div>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Mínimo de 10 caracteres, com letras e números. Não use seu nome nem datas.</p>
        {error && <div className="alert error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : 'Salvar senha'}</button>
        <button type="button" className="btn" onClick={logout}>Sair</button>
      </form>
    </div>
  );
}
