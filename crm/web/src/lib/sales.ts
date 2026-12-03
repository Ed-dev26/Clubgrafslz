/** Regras do funil de orçamentos (Pacote Vendas). */
export const FOLLOW_STEPS = [
  { step: 1, days: 2, label: '1ª cobrança', hint: '2 dias sem resposta' },
  { step: 2, days: 5, label: '2ª cobrança', hint: '5 dias sem resposta' },
  { step: 3, days: 10, label: 'Última cobrança', hint: '10 dias sem resposta' },
] as const;

export const LOSS_REASONS = ['Preço', 'Prazo', 'Comprou em outro lugar', 'Desistiu', 'Sem resposta', 'Outro'] as const;
export type LossReason = (typeof LOSS_REASONS)[number];

export const STAGES = [
  { id: 'A_ENVIAR', label: 'A enviar', color: '#6B7390', help: 'Orçamento criado, ainda não mandado ao cliente.' },
  { id: 'AGUARDANDO', label: 'Aguardando resposta', color: '#F79009', help: 'Mandado ao cliente. O CRM avisa quando cobrar.' },
  { id: 'CONVERSA', label: 'Em conversa', color: '#7A5AF8', help: 'O cliente respondeu e está negociando.' },
  { id: 'APROVADO', label: 'Aprovado', color: '#12B76A', help: 'Virou pedido nos últimos 30 dias.' },
  { id: 'PERDIDO', label: 'Perdido', color: '#F04438', help: 'Não fechou nos últimos 30 dias, com o motivo.' },
] as const;

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const firstName = (c: { type: string; name: string }) => (c.type === 'PF' ? c.name.split(' ')[0]! : c.name);

/** Texto da cobrança de resposta (1, 2 ou 3). Usado pelo protótipo e pelo servidor. */
export function followMessage(step: number, c: { type: string; name: string }, number: number, totalCents: number) {
  const n = firstName(c);
  if (step === 1) return `Olá, ${n}! Tudo bem? Passando para saber se deu para ver o orçamento nº ${number} da ClubGraf, de ${brl(totalCents)}. Posso ajudar com alguma dúvida?`;
  if (step === 2) return `Olá, ${n}! O orçamento nº ${number} continua separado para você. Se precisar, ajusto a quantidade ou o prazo para caber no que você precisa.`;
  return `Olá, ${n}! Vou encerrar o orçamento nº ${number} por aqui. Se ainda precisar, é só me chamar que faço um novo na hora.`;
}
