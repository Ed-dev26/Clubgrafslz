/** Cadastro de produtos do protótipo. Fica só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import { mockOrderList } from './orders';
import { PRODUCT_CATEGORIES, REAL_PRODUCTS } from '../lib/realProducts';
import type { Scenario } from './config';

export const UNITS = ['UN', 'M²', 'ML', 'MIL', 'CX', 'PCT', 'KIT', 'HR'];
export const CATEGORIES = PRODUCT_CATEGORIES;

export interface MockProduct {
  id: string; name: string; category: string; unit: string; description: string | null;
  priceCents: number | null; costCents: number | null; leadDays: number; active: boolean; createdAt: string; updatedAt: string;
  priceHistory: { at: string; by: string; fromCents: number | null; toCents: number | null }[];
}

const KEY = 'crm-mock-produtos';
/** Lista real da gráfica, sem preço (a gráfica preenche). Os testes automáticos podem dar preço a alguns. */
function seed(): MockProduct[] {
  const at = new Date(Date.now() - 2 * 86400000).toISOString();
  let test: Record<string, [number, number, number, string?]> = {};
  try { test = JSON.parse(sessionStorage.getItem('crm-mock-precos-teste') ?? '{}'); } catch { /* sem preços de teste */ }
  return REAL_PRODUCTS.map((p, i) => {
    const t = test[p.name];
    return { id: `p${i + 1}`, name: p.name, category: p.category, unit: p.unit, description: t?.[3] ?? null, priceCents: t ? t[0] : null, costCents: t ? t[1] : null, leadDays: t ? t[2] : 3, active: true, createdAt: at, updatedAt: at, priceHistory: [] };
  });
}
export function productStore(): MockProduct[] {
  try { const raw = sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw) as MockProduct[]; } catch { /* começa de novo */ }
  return seed();
}
function save(list: MockProduct[]) { try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignora */ } }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const usedIn = (scenario: Scenario, id: string) => mockOrderList(scenario).filter((o) => o.items.some((i) => i.productId === id)).length;

interface Body { name?: string; category?: string; unit?: string; description?: string; priceCents?: number | null; costCents?: number | null; leadDays?: number; active?: boolean }

function validate(b: Body, list: MockProduct[], selfId: string | null) {
  const name = (b.name ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 3) throw new ApiError(400, 'Informe o nome do produto (pelo menos 3 letras).');
  if (name.length > 80) throw new ApiError(400, 'Nome muito longo (até 80 letras).');
  const dup = list.find((p) => p.id !== selfId && norm(p.name) === norm(name));
  if (dup) throw new ApiError(409, `Já existe um produto com esse nome${dup.active ? '' : ' (desativado)'}.`);
  const category = (b.category ?? '').trim();
  if (category.length < 2 || category.length > 40) throw new ApiError(400, 'Escolha a categoria.');
  if (!UNITS.includes(b.unit ?? '')) throw new ApiError(400, 'Escolha a unidade.');
  // Preço e custo podem ficar em branco (produto "sem preço" não entra em pedido novo).
  const price = b.priceCents === null || b.priceCents === undefined ? null : Number(b.priceCents);
  const cost = b.costCents === null || b.costCents === undefined ? null : Number(b.costCents);
  const lead = Number(b.leadDays);
  if (price !== null && (!Number.isInteger(price) || price <= 0 || price > 100_000_00)) throw new ApiError(400, 'Preço de venda inválido.');
  if (cost !== null && (!Number.isInteger(cost) || cost < 0 || cost > 100_000_00)) throw new ApiError(400, 'Custo inválido.');
  if (!Number.isInteger(lead) || lead < 0 || lead > 60) throw new ApiError(400, 'Prazo de produção precisa ser de 0 a 60 dias.');
  const description = (b.description ?? '').trim();
  if (description.length > 120) throw new ApiError(400, 'Descrição padrão muito longa (até 120 letras).');
  return { name, category, unit: b.unit!, description: description || null, priceCents: price, costCents: cost, leadDays: lead };
}

export function productsApi(route: string, method: string, query: URLSearchParams, body: Body, scenario: Scenario, perms: string[], userName: string) {
  const list = productStore();
  const showCost = perms.includes('financeiro:ver');
  const out = (p: MockProduct) => {
    const { costCents, priceHistory, ...rest } = p;
    const base = { ...rest, usedIn: usedIn(scenario, p.id) };
    return showCost ? { ...base, costCents, priceHistory } : { ...base, priceHistory: perms.includes('produtos:editar') ? priceHistory : [] };
  };
  if (route === '/api/products' && method === 'GET') {
    if (!perms.includes('pedidos:ver')) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.');
    // Pedido novo só lista os ativos; a tela de produtos pede todos.
    const all = query.get('todos') === '1' && perms.includes('produtos:ver');
    return list.filter((p) => all || p.active).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)).map(out);
  }
  if (!perms.includes('produtos:editar')) throw new ApiError(403, 'Só o administrador cadastra e altera produtos.');
  if (route === '/api/products' && method === 'POST') {
    const v = validate(body, list, null);
    const now = new Date().toISOString();
    const p: MockProduct = { id: `p${Date.now()}`, ...v, active: true, createdAt: now, updatedAt: now, priceHistory: [] };
    list.push(p); save(list);
    return out(p);
  }
  const m = route.match(/^\/api\/products\/([^/]+)$/);
  const p = m && list.find((x) => x.id === m[1]);
  if (!m || !p) throw new ApiError(404, 'Produto não encontrado.');
  if (method === 'PUT') {
    const v = validate(body, list, p.id);
    const now = new Date().toISOString();
    if (v.priceCents !== p.priceCents) p.priceHistory.push({ at: now, by: userName, fromCents: p.priceCents, toCents: v.priceCents });
    Object.assign(p, v, { active: body.active ?? p.active, updatedAt: now });
    save(list);
    return out(p);
  }
  if (method === 'DELETE') {
    const n = usedIn(scenario, p.id);
    if (n > 0) throw new ApiError(409, `Este produto está em ${n} ${n === 1 ? 'pedido' : 'pedidos'}. Desative em vez de apagar: ele some dos pedidos novos e os antigos continuam iguais.`);
    list.splice(list.indexOf(p), 1); save(list);
    return { ok: true };
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}
