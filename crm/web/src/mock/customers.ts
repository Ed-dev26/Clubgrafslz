/** Clientes falsos do protótipo (fase 2). Ficam só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import { isValidCNPJ, isValidCPF, onlyDigits } from '../lib/documents';
import type { Scenario } from './config';

export interface MockCustomer {
  id: string; type: 'PF' | 'PJ'; name: string; document: string | null; phone: string | null; email: string | null;
  city: string | null; legalBasis: string; marketingConsent: boolean; anonymized: boolean; createdAt: string;
  orders: { id: string; number: number; status: string; totalCents: number; createdAt: string }[];
}

const FIRST = ['Ana', 'Bruno', 'Camila', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Patrícia', 'Rafael', 'Sabrina', 'Thiago', 'Vanessa', 'Wesley', 'Larissa', 'Marcos', 'Juliana', 'Antônio'];
const LAST = ['Silva', 'Souza', 'Costa', 'Pereira', 'Oliveira', 'Lima', 'Ribeiro', 'Gomes', 'Nogueira', 'Rocha', 'Almeida', 'Carvalho', 'Araújo', 'Mendes', 'Barros', 'Freitas'];
const COMPANIES = ['Academia Força Total', 'Padaria Pão Dourado', 'Igreja Batista Renascer', 'Clínica Sorriso', 'Escola Pequeno Saber', 'Açaí do Porto', 'Barbearia Navalha', 'Pet Shop Amigo Fiel', 'Restaurante Sabor da Ilha', 'Ótica Visão Clara', 'Auto Peças Ilha', 'Buffet Festa Boa'];
const CITIES = ['São Luís', 'São Luís', 'São Luís', 'São José de Ribamar', 'Paço do Lumiar', 'Raposa'];
const STATUS = ['ENTREGUE', 'ENTREGUE', 'ENTREGUE', 'PRODUCAO', 'ARTE', 'CANCELADO', 'ORCAMENTO'];

function rand(seed: number) { let x = seed; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); }

function cpf(r: () => number) {
  const n = Array.from({ length: 9 }, () => Math.floor(r() * 10));
  for (const len of [9, 10]) { let s = 0; for (let i = 0; i < len; i++) s += n[i]! * (len + 1 - i); n.push(((s * 10) % 11) % 10); }
  return n.join('');
}
function cnpj(r: () => number) {
  const n = [...Array.from({ length: 8 }, () => Math.floor(r() * 10)), 0, 0, 0, 1];
  for (const w of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const s = w.reduce((a, wi, i) => a + n[i]! * wi, 0) % 11; n.push(s < 2 ? 0 : 11 - s);
  }
  return n.join('');
}
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');

function generate(count: number): MockCustomer[] {
  const r = rand(count + 7);
  let orderNo = 100;
  const list: MockCustomer[] = [];
  for (let i = 0; i < count; i++) {
    const pj = i % 5 === 0;
    const name = pj ? COMPANIES[i % COMPANIES.length]! + (i >= COMPANIES.length * 5 ? ` ${Math.floor(i / (COMPANIES.length * 5)) + 1}` : '') : `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
    const created = new Date(Date.now() - Math.floor(r() * 400) * 86400000);
    const nOrders = Math.floor(r() * 9);
    const orders = Array.from({ length: nOrders }, (_, k) => ({
      id: `o${i}-${k}`, number: ++orderNo, status: STATUS[Math.floor(r() * STATUS.length)]!,
      totalCents: Math.round((40 + r() * 900) * 100) / 1 | 0, createdAt: new Date(created.getTime() + k * 20 * 86400000).toISOString(),
    })).reverse();
    list.push({
      id: `c${i + 1}`, type: pj ? 'PJ' : 'PF', name,
      document: r() < 0.75 ? (pj ? cnpj(r) : cpf(r)) : null,
      phone: r() < 0.92 ? `98${r() < 0.85 ? '9' : '3'}${String(Math.floor(r() * 1e8)).padStart(8, '0')}` : null,
      email: r() < 0.6 ? `${slug(name)}@${pj ? 'empresa.com.br' : 'gmail.com'}` : null,
      city: CITIES[Math.floor(r() * CITIES.length)]!, legalBasis: 'CONTRATO', marketingConsent: r() < 0.4, anonymized: false,
      createdAt: created.toISOString(), orders,
    });
  }
  // Clientes conhecidos, para testar busca e duplicidade.
  if (list.length > 1) list[1] = { ...list[1]!, type: 'PF', name: 'Thiago Nogueira Lima', document: '52998224725', phone: '98981572897', email: 'thiago.nogueira@gmail.com' };
  return list;
}

const KEY = 'crm-mock-clientes';
function load(scenario: Scenario): MockCustomer[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as { scenario: string; list: MockCustomer[] }; if (v.scenario === scenario) return v.list; }
  } catch { /* começa de novo */ }
  return generate(scenario === 'sem-dados' ? 0 : scenario === 'muitos-clientes' ? 1250 : 46);
}
function save(scenario: Scenario, list: MockCustomer[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ scenario, list })); } catch { /* ignora */ }
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const spent = (c: MockCustomer) => c.orders.filter((o) => o.status !== 'CANCELADO').reduce((s, o) => s + o.totalCents, 0);
const present = ({ orders, ...c }: MockCustomer) => ({ ...c, orders: orders.length, spentCents: spent({ orders } as MockCustomer) });

interface Body { type?: 'PF' | 'PJ'; name?: string; document?: string; phone?: string; email?: string; city?: string; marketingConsent?: boolean }

function validate(b: Body, list: MockCustomer[], selfId?: string) {
  const name = (b.name ?? '').trim();
  if (name.length < 2) throw new ApiError(400, 'Informe o nome do cliente.');
  const doc = b.document === undefined ? undefined : onlyDigits(b.document);
  if (doc) {
    const ok = b.type === 'PF' ? isValidCPF(doc) : isValidCNPJ(doc);
    if (!ok) throw new ApiError(400, b.type === 'PF' ? 'CPF inválido.' : 'CNPJ inválido.');
    const dup = list.find((c) => c.document === doc && c.id !== selfId);
    if (dup) throw new ApiError(409, `Já existe um cliente com esse ${b.type === 'PF' ? 'CPF' : 'CNPJ'}: ${dup.name}.`);
  }
  const phone = b.phone === undefined ? undefined : onlyDigits(b.phone);
  if (phone && phone.length !== 10 && phone.length !== 11) throw new ApiError(400, 'Telefone incompleto. Use DDD + número.');
  const email = (b.email ?? '').trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'E-mail inválido.');
  return { name, doc, phone, email: email || null };
}

export function customersApi(route: string, method: string, query: URLSearchParams, body: Body, scenario: Scenario, perms: string[]) {
  const need = (p: string) => { if (!perms.includes(p)) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.'); };
  need('clientes:ver');
  const list = load(scenario);

  if (route === '/api/customers' && method === 'GET') {
    if (query.get('lista') === '1') return { total: list.length, rows: list.filter((c) => !c.anonymized).map((c) => ({ id: c.id, name: c.name })) };
    const busca = (query.get('busca') ?? '').trim();
    const digits = onlyDigits(busca);
    const pagina = Math.max(1, Number(query.get('pagina')) || 1);
    const hit = busca
      ? list.filter((c) => norm(c.name).includes(norm(busca)) || (c.email ?? '').includes(busca.toLowerCase())
          || (digits.length >= 8 && ((c.phone ?? '').endsWith(digits.slice(-11)) || (c.phone ?? '').includes(digits)))
          || ((digits.length === 11 || digits.length === 14) && c.document === digits))
      : list;
    const sorted = [...hit].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return { total: sorted.length, pageSize: 20, rows: sorted.slice((pagina - 1) * 20, pagina * 20).map(present) };
  }

  if (route === '/api/customers' && method === 'POST') {
    need('clientes:editar');
    const v = validate(body, list);
    const c: MockCustomer = {
      id: `c${Date.now()}`, type: body.type ?? 'PF', name: v.name, document: v.doc || null, phone: v.phone || null, email: v.email,
      city: (body.city ?? '').trim() || null, legalBasis: 'CONTRATO', marketingConsent: !!body.marketingConsent, anonymized: false,
      createdAt: new Date().toISOString(), orders: [],
    };
    list.push(c); save(scenario, list);
    return present(c);
  }

  const m = route.match(/^\/api\/customers\/([^/]+)(\/export|\/anonymize)?$/);
  const c = m && list.find((x) => x.id === m[1]);
  if (!m || !c) throw new ApiError(404, 'Cliente não encontrado.');

  if (!m[2] && method === 'GET') return { ...c };
  if (!m[2] && method === 'PUT') {
    need('clientes:editar');
    if (c.anonymized) throw new ApiError(409, 'Cliente anonimizado não pode ser editado.');
    const v = validate(body, list, c.id);
    Object.assign(c, {
      type: body.type ?? c.type, name: v.name, email: v.email, city: (body.city ?? '').trim() || null, marketingConsent: !!body.marketingConsent,
      // Campo não enviado = continua como estava. Enviado vazio = apaga.
      ...(v.doc !== undefined ? { document: v.doc || null } : {}),
      ...(v.phone !== undefined ? { phone: v.phone || null } : {}),
    });
    save(scenario, list);
    return { ...c };
  }
  if (m[2] === '/export') {
    need('clientes:lgpd');
    return { geradoEm: new Date().toISOString(), titular: { nome: c.name, tipo: c.type, documento: c.document, telefone: c.phone, email: c.email, cidade: c.city, baseLegal: c.legalBasis, consentimentoMarketing: c.marketingConsent, cadastradoEm: c.createdAt }, pedidos: c.orders };
  }
  if (m[2] === '/anonymize' && method === 'POST') {
    need('clientes:lgpd');
    if (c.anonymized) throw new ApiError(409, 'Cliente já anonimizado.');
    Object.assign(c, { name: `Cliente anonimizado ${c.id.slice(0, 8)}`, document: null, phone: null, email: null, city: null, marketingConsent: false, anonymized: true });
    save(scenario, list);
    return { ok: true };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}

/** Lista curta de clientes (para os pedidos falsos usarem os mesmos nomes). */
export function mockCustomerList(scenario: Scenario) {
  return load(scenario).filter((c) => !c.anonymized).map((c) => ({ id: c.id, name: c.name }));
}

/** Cadastro completo de um cliente (orçamento). */
export function mockCustomerById(scenario: Scenario, id: string) {
  return load(scenario).find((c) => c.id === id) ?? null;
}

/** Números de LGPD dos clientes (tela Backup e LGPD). */
export function mockCustomerStats(scenario: Scenario) {
  const all = load(scenario);
  return {
    clientes: all.filter((c) => !c.anonymized).length,
    comConsentimento: all.filter((c) => !c.anonymized && c.marketingConsent).length,
    anonimizados: all.filter((c) => c.anonymized).length,
  };
}
