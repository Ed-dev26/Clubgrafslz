/** Etapas do pedido e quem pode mover de qual etapa para qual. A tela usa a mesma regra (web/src/lib/orderFlow.ts). */
export const FLOW = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'] as const;
export const STATUSES = [...FLOW, 'CANCELADO'] as const;
export type Status = (typeof STATUSES)[number];

export const LABEL: Record<Status, string> = {
  ORCAMENTO: 'Orçamento', ARTE: 'Arte', APROVACAO: 'Aprovação', PRODUCAO: 'Produção', PRONTO: 'Pronto', ENTREGUE: 'Entregue', CANCELADO: 'Cancelado',
};

const idx = (s: string) => FLOW.indexOf(s as (typeof FLOW)[number]);

/** Para onde o pedido pode ir. canEdit = perfil com pedidos:editar (Admin, Atendimento). */
export function allowedMoves(status: Status, canEdit: boolean): Status[] {
  if (status === 'ENTREGUE' || status === 'CANCELADO') return [];
  const i = idx(status);
  if (canEdit) return [FLOW[i + 1], i > 0 ? FLOW[i - 1] : undefined, 'CANCELADO'].filter(Boolean) as Status[];
  // Produção: só começa (Aprovação → Produção), termina (Produção → Pronto) ou volta Pronto → Produção.
  const m: Partial<Record<Status, Status[]>> = { APROVACAO: ['PRODUCAO'], PRODUCAO: ['PRONTO'], PRONTO: ['PRODUCAO'] };
  return m[status] ?? [];
}

export const isBack = (from: Status, to: Status) => to !== 'CANCELADO' && idx(to) < idx(from);
