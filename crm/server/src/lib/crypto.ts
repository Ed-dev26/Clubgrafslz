import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { env } from '../env.js';

const key = Buffer.from(env.DATA_KEY, 'base64');

/** Criptografa um texto com AES-256-GCM. Formato: v1.<iv>.<tag>.<dados> (base64url). */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join('.');
}

export function decrypt(payload: string): string {
  const [v, iv, tag, data] = payload.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Formato de dado criptografado inválido');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

/** Hash com chave (HMAC) para buscar/evitar duplicados sem guardar o número aberto. */
export function blindIndex(value: string): string {
  return createHmac('sha256', key).update('idx:' + value).digest('hex');
}

/** Índice de busca do telefone: só os 8 últimos dígitos (acha com ou sem DDD e com ou sem o 9 da frente). */
export function phoneTailIndex(digits: string): string | null {
  return digits.length >= 8 ? blindIndex('tel:' + digits.slice(-8)) : null;
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
