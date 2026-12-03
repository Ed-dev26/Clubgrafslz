/** Protótipo (mock): telas com dados falsos, sem servidor nem banco. Ligado com VITE_MOCK=1. */
export const IS_MOCK = import.meta.env.VITE_MOCK === '1';

/** Fase atual do protótipo e em que fase cada tela entra. */
export const CURRENT_PHASE = 6;
export const ROUTE_PHASE: Record<string, number> = {
  '/': 1,
  '/clientes': 2,
  '/pedidos': 3,
  '/vendas': 6,
  '/produtos': 6,
  '/financeiro': 4,
  '/usuarios': 5,
  '/auditoria': 5,
  '/configuracoes': 6,
};

export type Scenario = 'normal' | 'backup-atrasado' | 'mes-fraco' | 'sem-dados' | 'muitos-clientes' | 'servidor-fora' | 'lento' | 'sem-internet';
export const SCENARIOS: { id: Scenario; label: string; help: string }[] = [
  { id: 'normal', label: 'Dia normal', help: 'Mês com vendas boas e backup em dia.' },
  { id: 'backup-atrasado', label: 'Backup atrasado', help: 'O último backup tem 3 dias: o painel precisa avisar.' },
  { id: 'mes-fraco', label: 'Mês no prejuízo', help: 'Despesas maiores que receitas e vários pedidos atrasados.' },
  { id: 'sem-dados', label: 'Sistema novo', help: 'Primeiro dia de uso, sem nenhum cliente nem pedido ainda.' },
  { id: 'muitos-clientes', label: 'Movimento grande', help: '1.250 clientes e 320 pedidos: busca, páginas e quadro precisam dar conta.' },
  { id: 'lento', label: 'Rede lenta', help: 'Cada tela demora 3 segundos para carregar.' },
  { id: 'sem-internet', label: 'Internet caiu', help: 'A rede da gráfica funciona, mas a internet caiu: o CRM segue normal e os envios de orçamento ficam na fila.' },
  { id: 'servidor-fora', label: 'PC servidor desligado', help: 'O CRM não consegue falar com o servidor.' },
];

const KEY = 'crm-mock-cenario';
export function getScenario(): Scenario {
  try {
    const v = localStorage.getItem(KEY) as Scenario | null;
    if (v && SCENARIOS.some((s) => s.id === v)) return v;
  } catch { /* sem armazenamento */ }
  return 'normal';
}
export function setScenario(s: Scenario) {
  try { localStorage.setItem(KEY, s); } catch { /* ignora */ }
}
