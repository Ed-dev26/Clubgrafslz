import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createReadStream, createWriteStream, openSync, readSync, closeSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

// Formato do arquivo .cgbk: "CGBK1" + sal(16) + iv(12) + dados criptografados + tag(16). AES-256-GCM.
const MAGIC = Buffer.from('CGBK1');
const key = (password: string, salt: Buffer) => scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

export async function encryptFile(src: string, dest: string, password: string) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(password, salt), iv);
  const out = createWriteStream(dest);
  out.write(Buffer.concat([MAGIC, salt, iv]));
  await pipeline(createReadStream(src), cipher, out, { end: false });
  await new Promise<void>((res, rej) => out.end(cipher.getAuthTag(), (e?: Error | null) => (e ? rej(e) : res())));
}

export async function decryptFile(src: string, dest: string, password: string) {
  const size = statSync(src).size;
  const fd = openSync(src, 'r');
  const head = Buffer.alloc(33), tag = Buffer.alloc(16);
  readSync(fd, head, 0, 33, 0);
  readSync(fd, tag, 0, 16, size - 16);
  closeSync(fd);
  if (!head.subarray(0, 5).equals(MAGIC)) throw new Error('Arquivo não é um backup do CRM ClubGraf.');
  const decipher = createDecipheriv('aes-256-gcm', key(password, head.subarray(5, 21)), head.subarray(21, 33));
  decipher.setAuthTag(tag);
  try {
    await pipeline(createReadStream(src, { start: 33, end: size - 17 }), decipher, createWriteStream(dest));
  } catch {
    throw new Error('Não foi possível abrir o backup: senha errada ou arquivo danificado.');
  }
}

export const passthrough = () => new Transform({ transform: (c, _e, cb) => cb(null, c) });
