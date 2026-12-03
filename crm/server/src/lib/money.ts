/** Converte "1.234,56" ou 1234.56 para centavos inteiros (123456). */
export function toCents(value: string | number): number {
  if (typeof value === 'number') return Math.round(value * 100);
  const clean = value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(clean);
  if (!Number.isFinite(n)) throw new Error('Valor inválido');
  return Math.round(n * 100);
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
