/** Categorias e regras do financeiro (iguais no servidor). Lista fixa evita "Insumo" e "Insumos" virarem duas categorias. */
export const CATEGORIES = {
  RECEITA: ['Vendas', 'Sinal de pedido', 'Serviços avulsos', 'Outras receitas'],
  DESPESA: ['Insumos (papel, tinta, lona)', 'Aluguel', 'Energia', 'Internet e telefone', 'Salários', 'Impostos (DAS/MEI)', 'Manutenção de máquinas', 'Entregas e frete', 'Marketing', 'Outras despesas'],
} as const;

export const METHODS = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA'] as const;

/** AAAA-MM-DD de hoje no horário de São Luís (não usa o horário de Londres). */
export const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
export const thisMonth = () => todayYmd().slice(0, 7);
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
/** Mesmo dia em outro mês; dia 31 vira o último dia do mês quando ele não existe. */
export function sameDayIn(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number);
  const last = new Date(Date.UTC(y!, m! - 1 + n + 1, 0)).getUTCDate();
  const t = new Date(Date.UTC(y!, m! - 1 + n, Math.min(d!, last)));
  return t.toISOString().slice(0, 10);
}
export const monthName = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const s = new Date(y!, m! - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/** "1.234,56" ou "1234,5" → centavos. Vazio ou inválido → NaN. */
export function parseMoney(v: string) {
  const t = v.trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);
}
/** Data AAAA-MM-DD como texto dd/mm/aaaa, sem passar por fuso horário. */
export const ymdBr = (ymd: string) => ymd.split('-').reverse().join('/');
