// Espelho de ../src/data.ts (app). Ao mudar preços/horário lá, atualize aqui também.
// Preços de EXEMPLO, como no app: substitua pelos valores reais.

export const STORE = {
  name: 'ClubGraf Soluções Gráficas',
  address: 'Av. 01, Pirâmide, Raposa - MA',
  instagram: '@clubgrafslz',
  hoursText: 'Seg a Sex 8h às 18h · Sáb 8h às 12h',
  timezone: 'America/Fortaleza',
  /** Página com a política de privacidade (gerada pelo cardápio web). */
  privacyUrl: process.env.PRIVACY_URL ?? 'https://ed-dev26.github.io/Clubgrafslz/cardapio-web/privacidade.html',
};

// [dia da semana (0=dom), abre, fecha]
export const HOURS: Record<number, [number, number] | undefined> = {
  1: [8, 18], 2: [8, 18], 3: [8, 18], 4: [8, 18], 5: [8, 18], 6: [8, 12],
};

export type Product = {
  name: string;
  unit: string;
  options: [qty: number, price: number][];
  variants?: string;
  deadline: string;
};

export const products: Product[] = [
  { name: 'Camiseta Personalizada', unit: 'unidade', options: [[1, 49.9], [5, 229.9], [10, 429.9]], variants: 'Tamanhos P, M, G, GG, XG', deadline: '3 dias úteis' },
  { name: 'Nome e Número em Camisa de Clube', unit: 'aplicação', options: [[1, 35], [3, 99]], deadline: '2 dias úteis' },
  { name: 'Impressão de Fotos A4 até A1', unit: 'foto', options: [[1, 9.9], [5, 44.9], [10, 84.9]], variants: 'A4, A3, A2, A1', deadline: 'Na hora' },
  { name: 'Revelação de Fotografias', unit: 'fotos', options: [[20, 24.9], [50, 54.9], [100, 99.9]], variants: '10x15, 13x18, 15x21, 20x30', deadline: '1 dia útil' },
  { name: 'Plotagem de Projetos', unit: 'folha', options: [[1, 12], [5, 55], [10, 100]], variants: 'A3, A2, A1, A0', deadline: 'Na hora' },
  { name: 'Bloco de Pedidos e Comandas', unit: 'blocos', options: [[5, 69.9], [10, 119.9], [20, 219.9]], variants: '1, 2 ou 3 vias', deadline: '4 dias úteis' },
  { name: 'Etiquetas Escolares', unit: 'cartela', options: [[1, 24.9], [3, 64.9]], deadline: '2 dias úteis' },
  { name: 'Necessaire com Nome', unit: 'unidade', options: [[1, 39.9], [10, 349]], deadline: '5 dias úteis' },
  { name: 'Troféu em Acrílico', unit: 'unidade', options: [[1, 59.9], [10, 549]], deadline: '5 dias úteis' },
  { name: 'Placa de Homenagem', unit: 'unidade', options: [[1, 89.9]], deadline: '5 dias úteis' },
  { name: 'Cartão de Visita', unit: 'unidades', options: [[500, 69.9], [1000, 99.9], [2000, 179.9]], variants: 'Sem laminação, laminação fosca, verniz localizado', deadline: '3 dias úteis' },
  { name: 'Adesivos Personalizados', unit: 'unidades', options: [[100, 39.9], [500, 149.9]], deadline: '3 dias úteis' },
  { name: 'Panfletos e Folders', unit: 'unidades', options: [[1000, 149.9], [2500, 299.9]], deadline: '4 dias úteis' },
  { name: 'Banner em Lona', unit: 'unidade', options: [[1, 59.9], [3, 159.9]], variants: '60x90cm, 80x120cm, 100x150cm', deadline: '2 dias úteis' },
  { name: 'Cardápio', unit: 'unidades', options: [[5, 79.9], [10, 139.9]], deadline: '3 dias úteis' },
  { name: 'Agenda Capa Dura', unit: 'unidade', options: [[1, 69.9], [10, 599]], deadline: '7 dias úteis' },
  { name: 'Boné Personalizado', unit: 'unidade', options: [[1, 39.9], [10, 349]], deadline: '5 dias úteis' },
  { name: 'Caixas Cartonadas', unit: 'unidades', options: [[50, 189.9], [100, 329.9]], deadline: '7 dias úteis' },
  { name: 'Placa em PVC/ACM', unit: 'unidade', options: [[1, 89.9]], deadline: '4 dias úteis' },
];

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function productLine(p: Product): string {
  const prices = p.options.map(([q, pr]) => `${q} ${p.unit}: ${brl(pr)}`).join(' | ');
  return `${p.name} — ${prices}${p.variants ? ` (${p.variants})` : ''} — prazo: ${p.deadline}`;
}

export function isOpenNow(date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STORE.timezone, weekday: 'short', hour: 'numeric', hour12: false,
  }).formatToParts(date);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')!.value);
  const hour = Number(parts.find((p) => p.type === 'hour')!.value) % 24;
  const h = HOURS[wd];
  return !!h && hour >= h[0] && hour < h[1];
}
