/** Valor em reais por extenso, como vai no recibo: "mil duzentos e trinta e quatro reais e cinquenta centavos". */
const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

/** 0 a 999. */
function ate999(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100); const r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(C[c]!);
  if (r) parts.push(r < 20 ? U[r]! : D[Math.floor(r / 10)]! + (r % 10 ? ` e ${U[r % 10]}` : ''));
  return parts.join(' e ');
}

/** Inteiro até 999.999.999. */
function inteiro(n: number): string {
  if (n === 0) return 'zero';
  const groups: [number, string, string][] = [
    [Math.floor(n / 1_000_000), 'milhão', 'milhões'],
    [Math.floor(n / 1000) % 1000, 'mil', 'mil'],
    [n % 1000, '', ''],
  ];
  const parts: { text: string; value: number }[] = [];
  for (const [v, one, many] of groups) {
    if (!v) continue;
    if (one === 'mil') parts.push({ text: v === 1 ? 'mil' : `${ate999(v)} mil`, value: v });
    else if (one) parts.push({ text: `${ate999(v)} ${v === 1 ? one : many}`, value: v });
    else parts.push({ text: ate999(v), value: v });
  }
  // "e" antes do último grupo quando ele é menor que 100 ou centena exata (ex.: mil e cinquenta, mil e duzentos).
  return parts.map((p, i) => {
    if (i === 0) return p.text;
    const last = i === parts.length - 1;
    return (last && (p.value < 100 || p.value % 100 === 0) ? ' e ' : ' ') + p.text;
  }).join('');
}

export function reaisPorExtenso(cents: number): string {
  const c = Math.round(Math.abs(cents));
  const r = Math.floor(c / 100); const ct = c % 100;
  const de = r >= 1_000_000 && r % 1_000_000 === 0 ? ' de' : '';
  const reais = r ? `${inteiro(r)}${de} ${r === 1 ? 'real' : 'reais'}` : '';
  const cent = ct ? `${inteiro(ct)} ${ct === 1 ? 'centavo' : 'centavos'}` : '';
  if (!reais && !cent) return 'zero real';
  return [reais, cent].filter(Boolean).join(' e ');
}
