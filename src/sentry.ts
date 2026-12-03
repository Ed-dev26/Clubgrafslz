// Monitoramento de erros com o Sentry (sentry.io).
// - Só liga se existir o DSN (variável EXPO_PUBLIC_SENTRY_DSN no build). Sem DSN, nada é enviado e o app funciona igual.
// - LGPD: não envia dados pessoais (sem IP, sem usuário, sem textos digitados) e apaga e-mail, telefone e CPF das mensagens.
import type React from 'react';
import * as Sentry from '@sentry/react-native';

const dsn = (process.env.EXPO_PUBLIC_SENTRY_DSN ?? '').trim();
export const sentryAtivo = dsn.startsWith('https://');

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

function semQuery(url?: string) {
  return url ? url.split('?')[0] : url;
}

if (sentryAtivo) {
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    environment: __DEV__ ? 'desenvolvimento' : 'producao',
    tracesSampleRate: 0, // só erros (economiza a cota grátis)
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeBreadcrumb(b) {
      if (b.category === 'console') return null; // logs podem ter dados digitados
      if (b.data?.url) b.data.url = semQuery(b.data.url);
      b.message = limparTexto(b.message);
      return b;
    },
    beforeSend(event) {
      delete event.user;
      if (event.request) {
        delete event.request.cookies;
        delete event.request.headers;
        delete event.request.data;
        event.request.url = semQuery(event.request.url);
        delete event.request.query_string;
      }
      event.message = limparTexto(event.message);
      event.exception?.values?.forEach((v) => (v.value = limparTexto(v.value)));
      return event;
    },
  });
}

export function registrarErro(erro: unknown) {
  if (sentryAtivo) Sentry.captureException(erro);
}

export function envolverApp<T extends React.ComponentType<any>>(App: T): T {
  return sentryAtivo ? (Sentry.wrap(App) as T) : App;
}
