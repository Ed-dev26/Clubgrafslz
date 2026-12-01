/** Usuários e auditoria falsos do protótipo (fase 5). Ficam só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';

export interface MockUser {
  id: string; name: string; email: string; role: string; roleLabel: string; active: boolean;
  lastLoginAt: string | null; lastLoginIp: string | null; mustChangePassword: boolean; locked: boolean; sessions: number; createdAt: string;
}
interface Change { field: string; label: string; before: string | null; after: string | null }
export interface MockAudit {
  id: string; at: string; userName: string | null; action: string; entity: string; entityId: string | null; label: string; ip: string | null; changes: Change[];
}

const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrador', FINANCEIRO: 'Financeiro', ATENDIMENTO: 'Atendimento', PRODUCAO: 'Produção' };
const H = 3600000;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
function rand(seed: number) { let x = seed; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); }

function seedUsers(): MockUser[] {
  const u = (id: string, name: string, email: string, role: string, extra: Partial<MockUser> = {}): MockUser => ({
    id, name, email, role, roleLabel: ROLE_LABEL[role]!, active: true, lastLoginAt: ago(2), lastLoginIp: '192.168.0.10', mustChangePassword: false, locked: false, sessions: 1, createdAt: ago(24 * 40), ...extra,
  });
  return [
    u('u1', 'Edvan', 'admin@clubgraf.local', 'ADMIN', { lastLoginAt: ago(0.1), lastLoginIp: '192.168.0.10' }),
    u('u2', 'Joana Financeiro', 'financeiro@clubgraf.local', 'FINANCEIRO', { lastLoginAt: ago(1.5), lastLoginIp: '192.168.0.11' }),
    u('u3', 'Pedro Atendimento', 'atendimento@clubgraf.local', 'ATENDIMENTO', { lastLoginAt: ago(0.5), lastLoginIp: '192.168.0.12', sessions: 2 }),
    u('u4', 'Rita Produção', 'producao@clubgraf.local', 'PRODUCAO', { lastLoginAt: ago(3), lastLoginIp: '192.168.0.12' }),
    u('u5', 'Funcionário Novo', 'novo@clubgraf.local', 'ATENDIMENTO', { lastLoginAt: null, lastLoginIp: null, mustChangePassword: true, sessions: 0, createdAt: ago(5) }),
    u('u6', 'Carlos Balcão', 'carlos@clubgraf.local', 'ATENDIMENTO', { locked: true, sessions: 0, lastLoginAt: ago(26), lastLoginIp: '192.168.0.12' }),
    u('u7', 'Ana (ex-funcionária)', 'ana@clubgraf.local', 'ATENDIMENTO', { active: false, sessions: 0, lastLoginAt: ago(24 * 32), lastLoginIp: '192.168.0.12' }),
  ];
}

const PEOPLE = ['Edvan', 'Joana Financeiro', 'Pedro Atendimento', 'Rita Produção'];
const IPS: Record<string, string> = { Edvan: '192.168.0.10', 'Joana Financeiro': '192.168.0.11', 'Pedro Atendimento': '192.168.0.12', 'Rita Produção': '192.168.0.12' };
const CUSTOMERS = ['Padaria Pão Quente', 'Academia Força Total', 'Clínica Sorriso', 'Colégio Dom Bosco', 'Thiago Nogueira Lima', 'Ótica Visão'];
const STAGES = ['Orçamento', 'Arte', 'Aprovação', 'Produção', 'Pronto', 'Entregue'];

function seedAudit(scenario: Scenario): MockAudit[] {
  if (scenario === 'sem-dados') return [];
  const r = rand(91);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  const list: MockAudit[] = [];
  let n = 0;
  const add = (hAgo: number, who: string | null, action: string, entity: string, label: string, changes: Change[] = [], ip?: string | null) => {
    list.push({ id: String(++n), at: ago(hAgo), userName: who, action, entity, entityId: entity === 'system' ? null : `x${n}`, label, ip: ip === undefined ? (who ? IPS[who] ?? '192.168.0.12' : '192.168.0.12') : ip, changes });
  };
  const count = scenario === 'muitos-clientes' ? 900 : 260;
  for (let i = 0; i < count; i++) {
    const h = (i / count) * 24 * 14 + r() * 2;
    const who = pick(PEOPLE);
    const t = r();
    if (t < 0.18) add(h, who, 'login', 'user', who);
    else if (t < 0.26) {
      const c = pick(CUSTOMERS);
      add(h, who === 'Rita Produção' ? 'Pedro Atendimento' : who, 'cliente_visualizado', 'customer', c);
    } else if (t < 0.34) {
      const c = pick(CUSTOMERS);
      add(h, 'Pedro Atendimento', 'cliente_alterado', 'customer', c, [{ field: 'phone', label: 'WhatsApp', before: '(98) 9****-**21', after: '(98) 9****-**77' }]);
    } else if (t < 0.6) {
      const k = Math.floor(r() * 5);
      const num = 1001 + Math.floor(r() * 40);
      add(h, k >= 2 ? 'Rita Produção' : 'Pedro Atendimento', 'pedido_etapa', 'order', `Pedido #${num}`, [{ field: 'status', label: 'Etapa', before: STAGES[k]!, after: STAGES[k + 1]! }]);
    } else if (t < 0.7) {
      const num = 1001 + Math.floor(r() * 40);
      add(h, 'Pedro Atendimento', 'pedido_criado', 'order', `Pedido #${num}`, [{ field: 'customer', label: 'Cliente', before: null, after: pick(CUSTOMERS) }, { field: 'total', label: 'Total', before: null, after: `R$ ${(50 + Math.floor(r() * 900))},00` }]);
    } else if (t < 0.82) {
      add(h, 'Joana Financeiro', 'lancamento_pago', 'financial_entry', pick(['Restante pedido #1012', 'Aluguel da loja', 'Conta de luz (Equatorial)', 'Sinal 50% pedido #1020']), [{ field: 'status', label: 'Situação', before: 'Pendente', after: 'Pago' }, { field: 'method', label: 'Forma', before: null, after: pick(['Pix', 'Dinheiro', 'Boleto']) }]);
    } else if (t < 0.9) {
      add(h, 'Joana Financeiro', 'lancamento_criado', 'financial_entry', pick(['Papel couché e sulfite', 'Tinta sublimática', 'Impressões no balcão']), [{ field: 'amount', label: 'Valor', before: null, after: `R$ ${(80 + Math.floor(r() * 600))},00` }]);
    } else if (t < 0.95) add(h, null, 'backup_ok', 'system', 'Backup diário', [], null);
    else add(h, who, 'logout', 'user', who);
  }
  // Situações que a auditoria precisa deixar visíveis.
  add(26.2, null, 'login_falhou', 'user', 'carlos@clubgraf.local', [], '192.168.0.12');
  add(26.1, null, 'login_falhou', 'user', 'carlos@clubgraf.local', [], '192.168.0.12');
  add(26.05, null, 'login_falhou', 'user', 'carlos@clubgraf.local', [], '192.168.0.12');
  add(26.02, null, 'login_falhou', 'user', 'carlos@clubgraf.local', [], '192.168.0.12');
  add(26.0, null, 'usuario_bloqueado', 'user', 'Carlos Balcão', [], '192.168.0.12');
  add(5, 'Edvan', 'usuario_criado', 'user', 'Funcionário Novo', [{ field: 'role', label: 'Perfil', before: null, after: 'Atendimento' }]);
  add(30, 'Edvan', 'lgpd_exportacao', 'customer', 'Thiago Nogueira Lima');
  add(50, 'Joana Financeiro', 'lancamento_estornado', 'financial_entry', 'Impressões no balcão', [{ field: 'reason', label: 'Motivo', before: null, after: 'Pix recebido em duplicidade, devolvido ao cliente.' }]);
  add(24 * 3, 'Edvan', 'usuario_alterado', 'user', 'Ana (ex-funcionária)', [{ field: 'active', label: 'Situação', before: 'Ativo', after: 'Desativado' }]);
  if (scenario === 'mes-fraco') {
    for (let k = 0; k < 6; k++) add(1 + k * 0.05, null, 'login_falhou', 'user', 'admin@clubgraf.local', [], '192.168.0.47');
    add(0.7, null, 'usuario_bloqueado', 'user', 'Edvan', [], '192.168.0.47');
  }
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

const KEY = 'crm-mock-admin';
interface Store { scenario: string; users: MockUser[]; audit: MockAudit[] }
function load(scenario: Scenario): Store {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as Store; if (v.scenario === scenario) return v; }
  } catch { /* começa de novo */ }
  return { scenario, users: seedUsers(), audit: seedAudit(scenario) };
}
function save(s: Store) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignora */ } }

function tempPassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}${Math.floor(Math.random() * 10)}`;
}
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GROUPS: Record<string, (a: MockAudit) => boolean> = {
  seguranca: (a) => ['login_falhou', 'usuario_bloqueado', 'senha_redefinida', 'usuario_desbloqueado', 'sessoes_encerradas'].includes(a.action),
  acessos: (a) => a.entity === 'user',
  clientes: (a) => a.entity === 'customer',
  pedidos: (a) => a.entity === 'order',
  financeiro: (a) => a.entity === 'financial_entry',
  sistema: (a) => a.entity === 'system',
};
const PAGE = 30;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

interface Body { name?: string; email?: string; role?: string; active?: boolean }

export function adminApi(route: string, method: string, q: URLSearchParams, body: Body, scenario: Scenario, perms: string[], me: { id: string; name: string }) {
  const s = load(scenario);
  const log = (action: string, entity: string, label: string, changes: Change[] = []) => {
    s.audit.unshift({ id: String(Date.now()), at: new Date().toISOString(), userName: me.name, action, entity, entityId: entity, label, ip: '192.168.0.10', changes });
  };

  if (route.startsWith('/api/audit')) {
    if (!perms.includes('auditoria:ver')) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.');
    if (route === '/api/audit/pessoas') return [...new Set(s.audit.map((a) => a.userName).filter(Boolean))].sort();
    const one = route.match(/^\/api\/audit\/(\d+)$/);
    if (one) {
      const a = s.audit.find((x) => x.id === one[1]);
      if (!a) throw new ApiError(404, 'Registro não encontrado.');
      return a;
    }
    let rows = s.audit;
    const grupo = q.get('grupo') ?? '';
    if (GROUPS[grupo]) rows = rows.filter(GROUPS[grupo]);
    const quem = q.get('quem') ?? '';
    if (quem) rows = rows.filter((a) => a.userName === quem);
    const de = q.get('de'); const ate = q.get('ate');
    if (de) rows = rows.filter((a) => a.at >= new Date(`${de}T00:00:00-03:00`).toISOString());
    if (ate) rows = rows.filter((a) => a.at < new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 24 * H).toISOString());
    // Igual ao servidor: "1012", "#1012" e "pedido 1012" acham o mesmo pedido.
    const busca = norm((q.get('busca') ?? '').trim()).replace(/#/g, '');
    if (busca) rows = rows.filter((a) => norm(`${a.label} ${a.userName ?? ''} ${a.ip ?? ''}`).replace(/#/g, '').includes(busca));
    const pagina = Math.max(1, Number(q.get('pagina') ?? 1));
    const since = (h: number) => s.audit.filter((a) => a.at >= ago(h));
    const resumo = {
      falhas24h: since(24).filter((a) => a.action === 'login_falhou').length,
      bloqueios7d: since(24 * 7).filter((a) => a.action === 'usuario_bloqueado').length,
      lgpd30d: since(24 * 30).filter((a) => a.action.startsWith('lgpd')).length,
      estornos30d: since(24 * 30).filter((a) => a.action === 'lancamento_estornado' || a.action === 'lancamento_cancelado').length,
    };
    return { total: rows.length, pageSize: PAGE, rows: rows.slice((pagina - 1) * PAGE, pagina * PAGE).map(({ changes, ...a }) => ({ ...a, hasDetails: changes.length > 0 })), resumo };
  }

  if (!perms.includes('usuarios:gerenciar')) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.');
  if (route === '/api/users' && method === 'GET') return s.users;
  const activeAdmins = (exceptId: string) => s.users.filter((u) => u.role === 'ADMIN' && u.active && u.id !== exceptId).length;

  if (route === '/api/users' && method === 'POST') {
    const name = (body.name ?? '').trim();
    const email = (body.email ?? '').trim().toLowerCase();
    if (name.length < 2) throw new ApiError(400, 'Escreva o nome da pessoa.');
    if (!emailOk(email)) throw new ApiError(400, 'E-mail inválido.');
    if (!ROLE_LABEL[body.role ?? '']) throw new ApiError(400, 'Escolha o perfil.');
    if (s.users.some((u) => u.email === email)) throw new ApiError(409, 'Já existe um usuário com esse e-mail.');
    const u: MockUser = { id: `u${Date.now()}`, name, email, role: body.role!, roleLabel: ROLE_LABEL[body.role!]!, active: true, lastLoginAt: null, lastLoginIp: null, mustChangePassword: true, locked: false, sessions: 0, createdAt: new Date().toISOString() };
    s.users.push(u);
    log('usuario_criado', 'user', name, [{ field: 'role', label: 'Perfil', before: null, after: u.roleLabel }]);
    save(s);
    return { user: u, temporaryPassword: tempPassword() };
  }

  const m = route.match(/^\/api\/users\/([^/]+)(?:\/(reset-password|unlock|logout-all))?$/);
  const u = m && s.users.find((x) => x.id === m[1]);
  if (!m || !u) throw new ApiError(404, 'Usuário não encontrado.');
  const action = m[2];

  if (!action && method === 'PATCH') {
    const changes: Change[] = [];
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (name.length < 2) throw new ApiError(400, 'Escreva o nome da pessoa.');
      if (name !== u.name) changes.push({ field: 'name', label: 'Nome', before: u.name, after: name });
      u.name = name;
    }
    if (body.email !== undefined) {
      const email = body.email.trim().toLowerCase();
      if (!emailOk(email)) throw new ApiError(400, 'E-mail inválido.');
      if (s.users.some((x) => x.email === email && x.id !== u.id)) throw new ApiError(409, 'Já existe um usuário com esse e-mail.');
      if (email !== u.email) changes.push({ field: 'email', label: 'E-mail', before: u.email, after: email });
      u.email = email;
    }
    if (body.role !== undefined && body.role !== u.role) {
      if (!ROLE_LABEL[body.role]) throw new ApiError(400, 'Escolha o perfil.');
      if (u.id === me.id) throw new ApiError(409, 'Você não pode mudar o seu próprio perfil. Peça a outro administrador.');
      if (u.role === 'ADMIN' && activeAdmins(u.id) === 0) throw new ApiError(409, 'O sistema precisa ter pelo menos um administrador ativo.');
      changes.push({ field: 'role', label: 'Perfil', before: u.roleLabel, after: ROLE_LABEL[body.role]! });
      u.role = body.role; u.roleLabel = ROLE_LABEL[body.role]!; u.sessions = 0;
    }
    if (body.active !== undefined && body.active !== u.active) {
      if (u.id === me.id) throw new ApiError(409, 'Você não pode desativar o seu próprio usuário.');
      if (body.active === false && u.role === 'ADMIN' && activeAdmins(u.id) === 0) throw new ApiError(409, 'O sistema precisa ter pelo menos um administrador ativo.');
      changes.push({ field: 'active', label: 'Situação', before: u.active ? 'Ativo' : 'Desativado', after: body.active ? 'Ativo' : 'Desativado' });
      u.active = body.active;
      if (!u.active) u.sessions = 0;
    }
    if (changes.length) log('usuario_alterado', 'user', u.name, changes);
    save(s);
    return u;
  }
  if (action === 'reset-password' && method === 'POST') {
    if (u.id === me.id) throw new ApiError(409, 'Para a sua própria senha, use "Trocar minha senha".');
    u.mustChangePassword = true; u.locked = false; u.sessions = 0;
    log('senha_redefinida', 'user', u.name);
    save(s);
    return { temporaryPassword: tempPassword() };
  }
  if (action === 'unlock' && method === 'POST') {
    if (!u.locked) throw new ApiError(409, 'Este usuário não está bloqueado.');
    u.locked = false;
    log('usuario_desbloqueado', 'user', u.name);
    save(s);
    return u;
  }
  if (action === 'logout-all' && method === 'POST') {
    const n = u.sessions;
    u.sessions = 0;
    log('sessoes_encerradas', 'user', u.name, [{ field: 'sessions', label: 'Computadores conectados', before: String(n), after: '0' }]);
    save(s);
    return { encerradas: n, self: u.id === me.id };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}
