/**
 * API falsa do protótipo. Responde como o servidor de verdade (mesmos formatos),
 * mas com dados inventados guardados só no navegador. Nada é gravado em banco.
 */
import { ApiError } from '../lib/api';
import { getScenario } from './config';
import { dashboardFor } from './data';
import { customersApi } from './customers';
import { ordersApi } from './orders';
import { financeApi } from './finance';
import { adminApi } from './admin';
import { systemApi } from './system';
import { quotesApi } from './quotes';
import { receiptsApi } from './receipts';
import { repurchaseApi } from './repurchase';
import { salesApi } from './sales';
import { productsApi } from './products';
import { lgpdReportApi, orderDocsApi } from './orderdocs';

const PASSWORD = 'Demo2026clubgraf';
const USERS = [
  { id: 'u1', name: 'Edvan', email: 'admin@clubgraf.local', role: 'ADMIN', roleLabel: 'Administrador' },
  { id: 'u2', name: 'Joana Financeiro', email: 'financeiro@clubgraf.local', role: 'FINANCEIRO', roleLabel: 'Financeiro' },
  { id: 'u3', name: 'Pedro Atendimento', email: 'atendimento@clubgraf.local', role: 'ATENDIMENTO', roleLabel: 'Atendimento' },
  { id: 'u4', name: 'Rita Produção', email: 'producao@clubgraf.local', role: 'PRODUCAO', roleLabel: 'Produção' },
  { id: 'u5', name: 'Funcionário Novo', email: 'novo@clubgraf.local', role: 'ATENDIMENTO', roleLabel: 'Atendimento' },
] as const;

const PERMS: Record<string, string[]> = {
  ADMIN: ['dashboard:ver', 'dashboard:financeiro', 'clientes:ver', 'clientes:editar', 'clientes:dados_completos', 'clientes:lgpd', 'pedidos:ver', 'pedidos:editar', 'produtos:ver', 'produtos:editar', 'recibos:emitir', 'financeiro:ver', 'financeiro:editar', 'financeiro:estornar', 'usuarios:gerenciar', 'auditoria:ver', 'sistema:backup'],
  FINANCEIRO: ['dashboard:ver', 'dashboard:financeiro', 'clientes:ver', 'clientes:editar', 'clientes:dados_completos', 'pedidos:ver', 'produtos:ver', 'recibos:emitir', 'financeiro:ver', 'financeiro:editar', 'financeiro:estornar'],
  ATENDIMENTO: ['dashboard:ver', 'clientes:ver', 'clientes:editar', 'clientes:dados_completos', 'pedidos:ver', 'pedidos:editar', 'produtos:ver', 'recibos:emitir'],
  PRODUCAO: ['dashboard:ver', 'pedidos:ver'],
};

interface State { userId: string | null; failed: Record<string, number>; lockedUntil: Record<string, number>; changed: string[] }
const SKEY = 'crm-mock-estado';
function load(): State {
  try { return { userId: null, failed: {}, lockedUntil: {}, changed: [], ...JSON.parse(sessionStorage.getItem(SKEY) ?? '{}') }; } catch { return { userId: null, failed: {}, lockedUntil: {}, changed: [] }; }
}
function save(s: State) { try { sessionStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* ignora */ } }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function problems(pw: string, email: string) {
  const p: string[] = [];
  if (pw.length < 10) p.push('Use pelo menos 10 caracteres.');
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) p.push('Misture letras e números.');
  if (pw.toLowerCase().includes(email.split('@')[0]!)) p.push('Não use seu e-mail na senha.');
  return p;
}

export async function mockApi<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const scenario = getScenario();
  await wait(scenario === 'lento' ? 3000 : 350);
  if (scenario === 'servidor-fora') throw new ApiError(0, 'Sem conexão com o servidor do CRM. Verifique se o PC servidor está ligado e na rede.');

  const s = load();
  const method = opts.method ?? 'GET';
  const body = (opts.body ?? {}) as Record<string, string>;
  const me = USERS.find((u) => u.id === s.userId);
  const route = path.split('?')[0];

  if (route === '/api/auth/login' && method === 'POST') {
    const email = (body.email ?? '').trim().toLowerCase();
    const u = USERS.find((x) => x.email === email);
    if (u && (s.lockedUntil[email] ?? 0) > Date.now()) {
      throw new ApiError(423, `Muitas tentativas. Tente de novo em ${Math.ceil(((s.lockedUntil[email] ?? 0) - Date.now()) / 60000)} min.`);
    }
    const ok = u && (body.password === PASSWORD || (s.changed.includes(u.id) && body.password === sessionStorage.getItem('crm-mock-senha-' + u.id)));
    if (!ok) {
      if (u) {
        s.failed[email] = (s.failed[email] ?? 0) + 1;
        if (s.failed[email]! >= 5) { s.failed[email] = 0; s.lockedUntil[email] = Date.now() + 15 * 60000; save(s); throw new ApiError(423, 'Muitas tentativas. Acesso bloqueado por 15 min.'); }
        save(s);
      }
      throw new ApiError(401, 'E-mail ou senha incorretos.');
    }
    s.failed[email] = 0; s.userId = u!.id; save(s);
    return { ok: true } as T;
  }
  if (route === '/api/auth/logout') { s.userId = null; save(s); return { ok: true } as T; }

  if (!me) {
    if (route !== '/api/auth/me') window.dispatchEvent(new Event('crm:logout'));
    throw new ApiError(401, 'Faça login para continuar.');
  }
  const mustChange = me.email === 'novo@clubgraf.local' && !s.changed.includes(me.id);

  if (route === '/api/auth/me') return { ...me, mustChangePassword: mustChange, permissions: PERMS[me.role] } as T;
  if (route === '/api/auth/change-password') {
    if (body.current !== PASSWORD) throw new ApiError(400, 'Senha atual incorreta.');
    if (body.current === body.next) throw new ApiError(400, 'A nova senha precisa ser diferente da atual.');
    const p = problems(body.next ?? '', me.email);
    if (p.length) throw new ApiError(400, p.join(' '));
    s.changed.push(me.id); save(s);
    try { sessionStorage.setItem('crm-mock-senha-' + me.id, body.next!); } catch { /* ignora */ }
    return { ok: true } as T;
  }
  if (mustChange) throw new ApiError(403, 'Troque sua senha antes de continuar.');

  if (route === '/api/dashboard') {
    const d = dashboardFor(scenario);
    if (!PERMS[me.role]!.includes('dashboard:financeiro')) {
      return { ordersByStatus: d.ordersByStatus, lateOrders: d.lateOrders, ordersMonth: d.ordersMonth } as T;
    }
    return d as T;
  }
  if (route.startsWith('/api/sales')) {
    return salesApi(route, method, (opts.body ?? {}) as Record<string, unknown>, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route.startsWith('/api/repurchase')) {
    return repurchaseApi(route, method, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (/^\/api\/customers\/[^/]+\/lgpd-report$/.test(route)) {
    return lgpdReportApi(route, method, (opts.body ?? {}) as Record<string, unknown>, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route.startsWith('/api/customers')) {
    return customersApi(route, method, new URLSearchParams(path.split('?')[1] ?? ''), opts.body as never ?? {}, scenario, [...PERMS[me.role]!]) as T;
  }
  if (/^\/api\/orders\/[^/]+\/quote/.test(route)) {
    return quotesApi(route, method, (opts.body ?? {}) as Record<string, unknown>, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (/^\/api\/orders\/[^/]+\/docs/.test(route)) {
    return orderDocsApi(route, method, (opts.body ?? {}) as Record<string, unknown>, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (/^\/api\/orders\/[^/]+\/receipt/.test(route)) {
    return receiptsApi(route, method, (opts.body ?? {}) as Record<string, unknown>, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route.startsWith('/api/products')) {
    return productsApi(route, method, new URLSearchParams(path.split('?')[1] ?? ''), opts.body as never ?? {}, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route.startsWith('/api/orders')) {
    return ordersApi(route, method, new URLSearchParams(path.split('?')[1] ?? ''), opts.body as never ?? {}, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route.startsWith('/api/users') || route.startsWith('/api/audit')) {
    return adminApi(route, method, new URLSearchParams(path.split('?')[1] ?? ''), opts.body as never ?? {}, scenario, [...PERMS[me.role]!], me) as T;
  }
  if (route.startsWith('/api/finance/')) {
    return financeApi(route, method, new URLSearchParams(path.split('?')[1] ?? ''), opts.body as never ?? {}, scenario, [...PERMS[me.role]!], me.name) as T;
  }
  if (route === '/api/system/backup' || route.startsWith('/api/lgpd/')) {
    return (await systemApi(route, method, opts.body as never ?? {}, scenario, [...PERMS[me.role]!], me)) as T;
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}
