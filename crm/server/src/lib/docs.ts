/**
 * Orçamento, recibo e páginas do cliente: o mesmo código da tela, empacotado em generated/docs.mjs
 * (`npm run docs:build`, roda sozinho no build e nos testes). Assim a prévia, o PDF e o link saem iguais.
 */
export interface QuoteSettings { validDays: number; deadline: string; condition: '50' | '100'; method: string; shippingCents: number; notes: string[] }
export interface QuoteOrder { number: number; dueDate: string | null; discountCents: number; items: { quantity: number; unitPriceCents: number; product: { name: string; unit?: string | null; description?: string | null } }[] }
export interface QuoteCustomer { name: string; type: 'PF' | 'PJ'; document: string | null; city: string | null; email: string | null }
export interface QuoteData {
  number: number; version: number; date: string; validUntil: string; deadline: string;
  customer: { name: string; doc: string | null; docLabel: string; city: string | null; email: string | null };
  items: { name: string; detail?: string | null; unit: string; quantity: number; unitPriceCents: number }[];
  discountCents: number; shippingCents: number; condition: '50' | '100'; method: string; notes: string[]; pixKey: string; shopAddress: string;
}
export interface ReceiptData {
  number: number; date: string; orderNumber: number; replaces: number | null;
  customer: { name: string; doc: string | null; docLabel: string; city: string | null };
  items: { name: string; unit: string; quantity: number; unitPriceCents: number }[];
  discountCents: number; orderTotalCents: number; payments: { date: string; method: string; description: string; amountCents: number }[]; issuedBy: string; shopAddress: string;
}
export interface DocItem { name: string; unit: string; quantity: number; spec: string | null; unitPriceCents?: number }
export interface DocCustomer { name: string; doc: string | null; docLabel: string; city: string | null }
export interface WorkOrderData { orderNumber: number; createdAt: string; dueDate: string | null; stage: string; customerName: string; items: DocItem[]; notes: string | null; artApprovedAt: string | null; printedBy: string; printedAt: string }
export interface ConfirmationData { orderNumber: number; date: string; customer: DocCustomer; items: DocItem[]; discountCents: number; totalCents: number; paidCents: number; dueDate: string | null; artApprovedAt: string | null; notes: string | null; issuedBy: string; shopAddress: string }
export interface DeliveryData { orderNumber: number; customer: DocCustomer; items: DocItem[]; deliveredAt: string; receiver: { name: string; doc: string | null; isCustomer: boolean }; totalCents: number | null; paidCents: number | null; registeredBy: string; shopAddress: string }
export interface LgpdData {
  protocol: string | null; requestedAt: string; answeredAt: string; answeredBy: string; channel: string;
  customer: { name: string; type: 'PF' | 'PJ'; document: string | null; phone: string | null; email: string | null; city: string | null; origin: string | null; createdAt: string };
  legalBasis: string; marketingConsent: boolean;
  orders: { number: number; date: string; status: string; items: string; totalCents: number }[];
  payments: { date: string; method: string; description: string; amountCents: number }[];
  links: { date: string; what: string; channel: string; expiresAt: string; state: string }[];
  encarregado: { nome: string; contato: string };
}
interface Docs {
  workOrderHtml(d: WorkOrderData): string; confirmationHtml(d: ConfirmationData): string; deliveryHtml(d: DeliveryData): string; lgpdHtml(d: LgpdData): string;
  workOrderFileName(d: { orderNumber: number }): string; confirmationFileName(d: Pick<ConfirmationData, 'orderNumber' | 'customer'>): string;
  deliveryFileName(d: Pick<DeliveryData, 'orderNumber' | 'customer'>): string; lgpdFileName(d: Pick<LgpdData, 'customer' | 'protocol'>): string;
  clientConfirmPage(d: ConfirmationData, o: { expiresAt: string; pdfUrl: string }): string;
  buildQuote(o: QuoteOrder, c: QuoteCustomer, s: QuoteSettings, version: number, dateIso: string): QuoteData;
  defaultSettings(o: { dueDate: string | null; items?: { quantity: number; unitPriceCents: number }[]; discountCents?: number }): QuoteSettings;
  docForQuote(c: { type: 'PF' | 'PJ'; document: string | null }): { docLabel: string; doc: string | null };
  quoteKey(q: QuoteData, validDays: number): string;
  quoteHtml(q: QuoteData): string;
  quoteTotals(q: Pick<QuoteData, 'items' | 'discountCents' | 'shippingCents' | 'condition'>): { products: number; total: number; deposit: number; rest: number; quantity: number };
  quoteFileName(q: Pick<QuoteData, 'number' | 'version' | 'customer'>): string;
  receiptHtml(r: ReceiptData): string;
  receiptTotals(r: Pick<ReceiptData, 'payments' | 'orderTotalCents'>): { paid: number; open: number; settled: boolean };
  receiptNo(n: number): string;
  receiptFileName(r: Pick<ReceiptData, 'number' | 'customer'>): string;
  clientQuotePage(q: QuoteData, o: { expiresAt: string; pdfUrl: string }): string;
  clientReceiptPage(r: ReceiptData, o: { expiresAt: string; pdfUrl: string }): string;
  clientExpiredPage(kind: 'o' | 'r' | 'c'): string;
  clientNotFoundPage(): string;
  paymentRule(totalCents: number): { condition: '50' | '100'; depositCents: number; restCents: number; label: string; short: string };
  FULL_UPFRONT_BELOW_CENTS: number;
  FOLLOW_STEPS: readonly { step: number; days: number; label: string; hint: string }[];
  LOSS_REASONS: readonly string[];
  followMessage(step: number, c: { type: string; name: string }, number: number, totalCents: number): string;
  METHODS: string[]; VALID_DAYS: number[]; LINK_DAYS: number; SHOP_PHONE: string;
}

// Mesmo caminho relativo a partir de src/lib (testes) e de dist/lib (instalado). URL (e não caminho) funciona no Windows.
const file = new URL('../../generated/docs.mjs', import.meta.url).href;
export const docs: Docs = await import(file).catch(() => {
  throw new Error('Pacote de documentos não encontrado. Rode "npm run docs:build" na pasta server.');
});
