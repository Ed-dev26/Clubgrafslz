/** Cadastro de produtos do protótipo. Fica só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import { MOCK_PRODUCTS, mockOrderList } from './orders';
import type { Scenario } from './config';

export const UNITS = ['UN', 'M²', 'ML', 'MIL', 'CX', 'PCT', 'KIT', 'HR'];
export const CATEGORIES = ['Camisas e Bonés', 'Impressão e Fotos', 'Cartão de Visita', 'Adesivos e Etiquetas', 'Banners e Placas', 'Blocos e Cardápios', 'Brindes', 'Serviços', 'Outros'];

export interface MockProduct {
  id: string; name: string; category: string; unit: string; description: string | null;
  priceCents: number; costCents: number; leadDays: number; active: boolean; createdAt: string; updatedAt: string;
  priceHistory: { at: string; by: string; fromCents: number; toCents: number }[];
}

const SEED_EXTRA: Record<string, [string, string | null]> = {
  'Banner em Lona': ['M²', 'Lona fosca 440g com ilhós'], 'Placa em PVC/ACM': ['M²', 'PVC 3 mm ou ACM, impressão UV'],
  'Cartão de Visita (500 un.)': ['UN', '4x4 cores, couché 300g, 9 x 5 cm'], 'Cartão de Visita (1000 un.)': ['UN', '4x4 cores, couché 300g, 9 x 5 cm'],
  'Panfletos e Folders (1000 un.)': ['UN', 'Couché 115g, A5, frente e verso'], 'Cardápio (5 un.)': ['UN', 'PVC 0,3 mm, A4, frente e verso'],
  'Camiseta Personalizada': ['UN', 'Algodão, estampa frente'], 'Adesivos Personalizados (100 un.)': ['UN', 'Vinil brilho, recorte eletrônico'],
};
const KEY = 'crm-mock-produtos';
function seed(): MockProduct[] {
  const at = new Date(Date.now() - 200 * 86400000).toISOString();
  return MOCK_PRODUCTS.map((p) => {
    const [unit, description] = SEED_EXTRA[p.name] ?? ['UN', null];
    return { ...p, unit, description, createdAt: at, updatedAt: at, priceHistory: [] };
  });
}
export function productStore(): MockProduct[] {
  try { const raw = sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw) as MockProduct[]; } catch { /* começa de novo */ }
  return seed();
}
function save(list: MockProduct[]) { try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignora */ } }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const usedIn = (scenario: Scenario, id: string) => mockOrderList(scenario).filter((o) => o.items.some((i) => i.productId === id)).length;

interface Body { name?: string; category?: string; unit?: string; description?: string; priceCents?: number; costCents?: number; leadDays?: number; active?: boolean }

function validate(b: Body, list: MockProduct[], selfId: string | null) {
  const name = (b.name ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 3) throw new ApiError(400, 'Informe o nome do produto (pelo menos 3 letras).');
  if (name.length > 80) throw new ApiError(400, 'Nome muito longo (até 80 letras).');
  const dup = list.find((p) => p.id !== selfId && norm(p.name) === norm(name));
  if (dup) throw new ApiError(409, `Já existe um produto com esse nome${dup.active ? '' : ' (desativado)'}.`);
  const category = (b.category ?? '').trim();
  if (category.length < 2 || category.length > 40) throw new ApiError(400, 'Escolha a categoria.');
  if (!UNITS.includes(b.unit ?? '')) throw new ApiError(400, 'Escolha a unidade.');
  const price = Number(b.priceCents), cost = Number(b.costCents ?? 0), lead = Number(b.leadDays);
  if (!Number.isInteger(price) || price <= 0 || price > 100_000_00) throw new ApiError(400, 'Preço de venda inválido.');
  if (!Number.isInteger(cost) || cost < 0 || cost > 100_000_00) throw new ApiError(400, 'Custo inválido.');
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
