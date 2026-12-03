/** Monta o orçamento a partir do pedido, do cliente e das escolhas da tela. Usado pela prévia e pelo envio. */
import { DEFAULT_NOTES, type QuoteData } from './html';
import { paymentRule } from '../payment';

export interface QuoteSettings {
  validDays: number;
  deadline: string;
  condition: '50' | '100';
  method: string;
  shippingCents: number;
  notes: string[];
}
export interface QuoteOrder {
  number: number;
  dueDate: string | null;
  discountCents: number;
  items: { quantity: number; unitPriceCents: number; product: { name: string; unit?: string | null; description?: string | null } }[];
}
export interface QuoteCustomer { name: string; type: 'PF' | 'PJ'; document: string | null; city: string | null; email: string | null }

export const METHODS = ['PIX', 'Dinheiro', 'Transferência', 'Cartão de débito', 'Cartão de crédito'];
export const VALID_DAYS = [7, 15, 30];
export const PIX_KEY = '55.550.929/0001-86';
export const SHOP_ADDRESS = 'São Luís - MA';
/** Link do cliente vence em 30 dias (LGPD: o PDF é apagado da nuvem depois). */
export const LINK_DAYS = 30;

const dBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

/** Condição padrão segue a regra da gráfica: 50% + 50%, ou tudo adiantado abaixo de R$ 150. */
export function defaultSettings(o: Pick<QuoteOrder, 'dueDate'> & Partial<Pick<QuoteOrder, 'items' | 'discountCents'>>): QuoteSettings {
  const total = (o.items ?? []).reduce((t, i) => t + i.quantity * i.unitPriceCents, 0) - (o.discountCents ?? 0);
  return { validDays: 7, deadline: o.dueDate && new Date(o.dueDate) >= new Date(new Date().toDateString()) ? `Até ${dBR(o.dueDate)}` : '2 a 5 dias úteis', condition: o.items ? paymentRule(total).condition : '50', method: 'PIX', shippingCents: 0, notes: [...DEFAULT_NOTES] };
}

/** CNPJ aparece inteiro (é da empresa). CPF aparece mascarado: o PDF pode ir para a nuvem. */
export function docForQuote(c: Pick<QuoteCustomer, 'type' | 'document'>) {
  const d = (c.document ?? '').replace(/\D/g, '');
  if (!d) return { docLabel: c.type === 'PJ' ? 'CNPJ' : 'CPF', doc: null };
  if (d.length === 14) return { docLabel: 'CNPJ', doc: d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') };
  return { docLabel: 'CPF', doc: `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` };
}

export function buildQuote(o: QuoteOrder, c: QuoteCustomer, s: QuoteSettings, version: number, dateIso: string): QuoteData {
  return {
    number: o.number, version, date: dateIso,
    validUntil: new Date(new Date(dateIso).getTime() + s.validDays * 86400000).toISOString(),
    deadline: s.deadline.trim() || '2 a 5 dias úteis',
    customer: { name: c.name, ...docForQuote(c), city: c.city, email: c.email },
    items: o.items.map((i) => ({ name: i.product.name, detail: i.product.description ?? null, unit: i.product.unit || 'UN', quantity: i.quantity, unitPriceCents: i.unitPriceCents })),
    discountCents: o.discountCents, shippingCents: s.shippingCents, condition: s.condition, method: s.method,
    notes: s.notes.map((n) => n.trim()).filter(Boolean), pixKey: PIX_KEY, shopAddress: SHOP_ADDRESS,
  };
}

/** O que muda o conteúdo do orçamento. Se mudar depois de enviado, o próximo envio vira uma versão nova. */
export function quoteKey(q: QuoteData, validDays: number) {
  const { number, version, date, validUntil, ...rest } = q;
  void number; void version; void date; void validUntil;
  return JSON.stringify({ ...rest, validDays });
}
