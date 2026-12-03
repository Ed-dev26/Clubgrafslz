/**
 * Regra de pagamento da ClubGraf (respostas da gráfica em 03/12/2026):
 * 50% na encomenda e 50% na retirada. Pedido abaixo de R$ 150 é pago todo adiantado.
 */
export const FULL_UPFRONT_BELOW_CENTS = 150_00;

export interface PaymentRule { condition: '50' | '100'; depositCents: number; restCents: number; label: string; short: string }

export function paymentRule(totalCents: number): PaymentRule {
  const total = Math.max(0, Math.round(totalCents));
  if (total < FULL_UPFRONT_BELOW_CENTS) {
    return { condition: '100', depositCents: total, restCents: 0, label: 'Valor total adiantado (pedido abaixo de R$ 150)', short: '100% adiantado' };
  }
  const deposit = Math.round(total / 2);
  return { condition: '50', depositCents: deposit, restCents: total - deposit, label: '50% na encomenda e 50% na retirada', short: '50% + 50%' };
}
