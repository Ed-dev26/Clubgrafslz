/** Regras do financeiro (iguais às da tela: web/src/lib/finance.ts). */
export const CATEGORIES = {
  RECEITA: ['Vendas', 'Sinal de pedido', 'Serviços avulsos', 'Outras receitas'],
  DESPESA: ['Insumos (papel, tinta, lona)', 'Aluguel', 'Energia', 'Internet e telefone', 'Salários', 'Impostos (DAS/MEI)', 'Manutenção de máquinas', 'Entregas e frete', 'Marketing', 'Outras despesas'],
} as const;
export const METHODS = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA'] as const;

const TZ = 'America/Fortaleza';
/** AAAA-MM-DD no horário de São Luís. */
export const ymdOf = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
export const todayYmd = () => ymdOf(new Date());
/** Datas sem hora são guardadas ao meio-dia de São Luís: nunca "pulam" um dia. */
export const atNoon = (ymd: string) => new Date(`${ymd}T12:00:00-03:00`);
/** Início do mês e início do mês seguinte (meia-noite de São Luís). */
export function monthRange(ym: string) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { gte: new Date(`${ym}-01T00:00:00-03:00`), lt: new Date(`${next}-01T00:00:00-03:00`) };
}
/** Mesmo dia em outro mês; dia 31 vira o último dia quando o mês é menor. */
export function sameDayIn(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
