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
interface Docs {
  buildQuote(o: QuoteOrder, c: QuoteCustomer, s: QuoteSettings, version: number, dateIso: string): QuoteData;
  defaultSettings(o: { dueDate: string | null }): QuoteSettings;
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
  clientExpiredPage(kind: 'o' | 'r'): string;
  clientNotFoundPage(): string;
  METHODS: string[]; VALID_DAYS: number[]; LINK_DAYS: number; SHOP_PHONE: string;
}

// Mesmo caminho relativo a partir de src/lib (testes) e de dist/lib (instalado). URL (e não caminho) funciona no Windows.
const file = new URL('../../generated/docs.mjs', import.meta.url).href;
export const docs: Docs = await import(file).catch(() => {
  throw new Error('Pacote de documentos não encontrado. Rode "npm run docs:build" na pasta server.');
});
