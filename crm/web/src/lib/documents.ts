const digits = (v: string) => v.replace(/\D/g, '');

export function isValidCPF(value: string): boolean {
  const c = digits(value);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    const d = ((sum * 10) % 11) % 10;
    if (d !== Number(c[len])) return false;
  }
  return true;
}

export function isValidCNPJ(value: string): boolean {
  const c = digits(value);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = w.reduce((s, wi, i) => s + Number(c[i]) * wi, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

export const onlyDigits = digits;

/** Máscara enquanto digita: 000.000.000-00 ou 00.000.000/0000-00. */
export function maskDocument(v: string, type: 'PF' | 'PJ') {
  const d = digits(v).slice(0, type === 'PF' ? 11 : 14);
  if (type === 'PF') return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  return d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

/** Máscara de telefone: (98) 98888-7777 ou (98) 3222-1111. */
export function maskPhone(v: string) {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Problema do documento digitado (ou null se está ok / vazio). */
export function documentProblem(v: string, type: 'PF' | 'PJ') {
  const d = digits(v);
  if (!d) return null;
  if (type === 'PF') return d.length < 11 ? 'CPF incompleto.' : isValidCPF(d) ? null : 'CPF inválido. Confira os números.';
  return d.length < 14 ? 'CNPJ incompleto.' : isValidCNPJ(d) ? null : 'CNPJ inválido. Confira os números.';
}

export function phoneProblem(v: string) {
  const d = digits(v);
  if (!d) return null;
  return d.length === 10 || d.length === 11 ? null : 'Telefone incompleto. Use DDD + número.';
}
