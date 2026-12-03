/**
 * Pacote de documentos usado pelo servidor (gerado por `npm run docs:build` em server/generated/docs.mjs).
 * É o MESMO código da tela: orçamento e recibo saem iguais na prévia, no PDF e no link do cliente.
 */
export { buildQuote, defaultSettings, docForQuote, quoteKey, LINK_DAYS, METHODS, VALID_DAYS, PIX_KEY, SHOP_ADDRESS } from '../lib/quote/build';
export { quoteHtml, quoteTotals, quoteFileName, DEFAULT_NOTES } from '../lib/quote/html';
export { receiptHtml, receiptTotals, receiptNo, receiptFileName } from '../lib/receipt/html';
export { workOrderHtml, confirmationHtml, deliveryHtml, lgpdHtml, workOrderFileName, confirmationFileName, deliveryFileName, lgpdFileName } from '../lib/orderdocs/html';
export { clientQuotePage, clientReceiptPage, clientConfirmPage, clientExpiredPage, clientNotFoundPage, SHOP_PHONE } from './clientPage';
export { paymentRule, FULL_UPFRONT_BELOW_CENTS } from '../lib/payment';
export { FOLLOW_STEPS, LOSS_REASONS, followMessage } from '../lib/sales';
