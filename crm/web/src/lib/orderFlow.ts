/** Etapas do pedido e quem pode mover de qual etapa para qual (igual ao servidor). */
export const FLOW = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'] as const;

export function allowedMoves(status: string, perms: string[]): string[] {
  if (status === 'ENTREGUE' || status === 'CANCELADO') return [];
  const i = FLOW.indexOf(status as (typeof FLOW)[number]);
  const fwd = FLOW[i + 1];
  const back = i > 0 ? FLOW[i - 1] : undefined;
  if (perms.includes('pedidos:editar')) return [fwd, back, 'CANCELADO'].filter(Boolean) as string[];
  // Produção: só começa (Aprovação → Produção), termina (Produção → Pronto) ou volta Pronto → Produção.
  const m: Record<string, string[]> = { APROVACAO: ['PRODUCAO'], PRODUCAO: ['PRONTO'], PRONTO: ['PRODUCAO'] };
  return m[status] ?? [];
}

export const isBack = (from: string, to: string) =>
  to !== 'CANCELADO' && FLOW.indexOf(to as (typeof FLOW)[number]) < FLOW.indexOf(from as (typeof FLOW)[number]);
