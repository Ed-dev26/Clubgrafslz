import { hash, verify, Algorithm } from '@node-rs/argon2';

// Parâmetros Argon2id recomendados pela OWASP (m=19 MiB, t=2, p=1).
const OPTIONS = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (plain: string) => hash(plain, OPTIONS);

export async function verifyPassword(stored: string, plain: string): Promise<boolean> {
  try {
    return await verify(stored, plain);
  } catch {
    return false;
  }
}

const COMMON = new Set([
  '1234567890', '12345678910', 'qwertyuiop', 'senha12345', 'senha123456', 'password123',
  'clubgraf123', 'clubgraf2026', 'grafica123', 'grafica2026', 'abcdefghij', 'admin12345',
]);

/** Retorna a lista de problemas da senha (vazia = senha aceita). */
export function passwordProblems(pw: string, email?: string): string[] {
  const p: string[] = [];
  if (pw.length < 10) p.push('Use pelo menos 10 caracteres.');
  if (pw.length > 128) p.push('Use no máximo 128 caracteres.');
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) p.push('Misture letras e números.');
  if (COMMON.has(pw.toLowerCase())) p.push('Essa senha é muito comum.');
  if (/^(.)\1+$/.test(pw)) p.push('Não repita o mesmo caractere.');
  if (email && pw.toLowerCase().includes(email.split('@')[0]!.toLowerCase())) p.push('Não use seu e-mail na senha.');
  return p;
}
