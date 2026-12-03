/**
 * Calculadora por m² (Pacote Preço certo). Regra da gráfica (03/12/2026): lona e adesivo são cobrados
 * por metro quadrado, com valor mínimo de R$ 39 por item.
 */
export const MIN_M2_CENTS = 39_00;
export const MAX_SIDE_CM = 5_000; // 50 m: maior que qualquer lona ou adesivo da gráfica
export const isM2 = (unit: string | null | undefined) => unit === 'M²';

/** "1,20" ou "1.2" ou "120 cm"? Aqui só metros com vírgula ou ponto. Devolve centímetros inteiros ou null. */
export function parseMeters(v: string): number | null {
  const t = v.trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const cm = Math.round(Number(t) * 100);
  return cm >= 1 && cm <= MAX_SIDE_CM ? cm : null;
}
export const metersLabel = (cm: number) => (cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const areaLabel = (m2: number) => m2.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface AreaCalc {
  areaEach: number; areaTotal: number; rawCents: number; minApplied: boolean;
  /** Preço por peça que vai para o pedido (o total da linha nunca fica abaixo do mínimo). */
  unitPriceCents: number; lineCents: number; costCents: number | null; marginPct: number | null;
}

export function calcArea(widthCm: number, heightCm: number, qty: number, pricePerM2Cents: number, costPerM2Cents: number | null = null): AreaCalc {
  const areaEach = (widthCm * heightCm) / 10_000;
  const areaTotal = areaEach * qty;
  // Preço de cada peça (área × preço do m²); a linha é peça × quantidade, como nos outros produtos.
  const eachCents = Math.round(areaEach * pricePerM2Cents);
  const rawCents = eachCents * qty;
  const minApplied = rawCents < MIN_M2_CENTS;
  // Abaixo do mínimo, a linha passa a valer R$ 39 (dividido pelas peças, arredondado para cima).
  const unitPriceCents = minApplied ? Math.ceil(MIN_M2_CENTS / qty) : eachCents;
  const lineCents = unitPriceCents * qty;
  const costCents = costPerM2Cents === null ? null : Math.round(areaTotal * costPerM2Cents);
  const marginPct = costCents === null || !lineCents ? null : Math.round(((lineCents - costCents) / lineCents) * 100);
  return { areaEach, areaTotal, rawCents, minApplied, unitPriceCents, lineCents, costCents, marginPct };
}

/** Nome do item no pedido, orçamento e recibo: mostra a medida. */
export const itemNameWithSize = (name: string, widthCm: number, heightCm: number) => `${name} (${metersLabel(widthCm)} × ${metersLabel(heightCm)} m)`;

/** Desconto: 5% é o que a gráfica costuma dar quando o cliente pede. Acima disso, só o gerente. */
export const STD_DISCOUNT_PCT = 5;
export const discountFor = (subtotalCents: number) => Math.round((subtotalCents * STD_DISCOUNT_PCT) / 100);
export const discountLimit = (subtotalCents: number) => Math.round((subtotalCents * STD_DISCOUNT_PCT) / 100);
