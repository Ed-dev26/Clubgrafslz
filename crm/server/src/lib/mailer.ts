/**
 * E-mail pelo Gmail da gráfica (senha de app). O cliente recebe o link e o PDF anexado.
 * Sem Gmail configurado ou sem internet, quem chamou deixa o envio na fila.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env.js';

export const mailReady = () => !!(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);

let transport: Transporter | null = null;
/** Para os testes trocarem o envio real por um falso. */
export function setTransport(t: Transporter | null) { transport = t; }

function get(): Transporter {
  transport ??= nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
  return transport;
}

export interface Mail { to: string; subject: string; text: string; html: string; attachment?: { filename: string; content: Buffer } }

/** Devolve true se o Gmail aceitou. Erro de rede ou de senha = false (fica na fila). */
export async function sendMail(m: Mail): Promise<boolean> {
  if (!mailReady()) return false;
  try {
    await get().sendMail({
      from: { name: 'ClubGraf', address: env.GMAIL_USER }, to: m.to, subject: m.subject, text: m.text, html: m.html,
      attachments: m.attachment ? [{ filename: m.attachment.filename, content: m.attachment.content, contentType: 'application/pdf' }] : [],
    });
    return true;
  } catch {
    return false;
  }
}
