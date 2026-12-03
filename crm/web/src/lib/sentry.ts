// Monitoramento de erros das telas do CRM (Sentry).
// O DSN vem do servidor (SENTRY_DSN_WEB no .env). Vazio = desligado.
// As telas não acessam a internet: o erro vai para o servidor do CRM (/api/monitoramento/envio), que repassa ao sentry.io.
// LGPD: nada de usuário, IP, cookies, cabeçalhos, textos digitados ou dados de clientes.
import * as Sentry from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';

const PADROES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]'],
  [/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, '[telefone]'],
];

export function limparTexto(texto?: string): string | undefined {
  if (!texto) return texto;
  return PADROES.reduce((t, [re, troca]) => t.replace(re, troca), texto);
}

const semQuery = (u?: string) => (u ? u.split('?')[0].split('#')[0] : u);

function limparMigalha(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null;
  if (b.data) for (const k of ['url', 'from', 'to']) if (b.data[k]) b.data[k] = semQuery(String(b.data[k]));
  b.message = limparTexto(b.message);
  return b;
}

function limparEvento(ev: ErrorEvent): ErrorEvent {
  delete ev.user;
  if (ev.request) ev.request = { url: semQuery(ev.request.url) };
  delete ev.extra;
  ev.message = limparTexto(ev.message);
  ev.exception?.values?.forEach((v) => (v.value = limparTexto(v.value)));
  return ev;
}

let ativo = false;

export async function iniciarSentry() {
  if (import.meta.env.VITE_MOCK === '1') return; // protótipo com dados falsos: sem monitoramento
  try {
    const r = await fetch('/api/monitoramento', { credentials: 'same-origin' });
    const { dsn } = (await r.json()) as { dsn?: string };
    if (!dsn || !dsn.startsWith('https://')) return;
    Sentry.init({
      dsn,
      tunnel: '/api/monitoramento/envio',
      transportOptions: { headers: { 'x-crm': '1' } },
      environment: 'producao',
      tracesSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
      },
      beforeBreadcrumb: limparMigalha,
      beforeSend: limparEvento,
    });
    ativo = true;
  } catch {
    // Servidor sem a rota ou fora do ar: segue sem monitoramento.
  }
}

export function registrarErro(erro: unknown) {
  if (ativo) Sentry.captureException(erro);
}
