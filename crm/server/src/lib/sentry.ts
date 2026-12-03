// Monitoramento de erros com o Sentry (sentry.io).
// - Desligado se SENTRY_DSN estiver vazio no .env (o CRM funciona igual, nada sai do PC).
// - O CRM roda na rede local: os avisos só chegam ao Sentry se o PC servidor tiver internet.
// - LGPD: nunca envia usuário, IP, cookies, corpo das requisições nem dados de clientes.
import * as Sentry from '@sentry/node';
import type { ErrorEvent, Breadcrumb } from '@sentry/node';
import { env } from '../env.js';

const PADROES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]'],
  [/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, '[telefone]'],
  [/postgres(ql)?:\/\/[^\s'"]+/gi, '[banco]'],
];

export function limparTexto(texto?: string): string | undefined {
  if (!texto) return texto;
  return PADROES.reduce((t, [re, troca]) => t.replace(re, troca), texto);
}

/** Mensagens do Prisma trazem os dados da consulta (nomes, telefones...). Fica só a primeira linha útil. */
function primeiraLinha(texto?: string) {
  if (!texto) return texto;
  const linha = texto.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return limparTexto(linha.slice(0, 300));
}

const semQuery = (u?: string) => (u ? u.split('?')[0] : u);

export function limparEvento<T extends ErrorEvent>(ev: T): T {
  delete ev.user;
  delete ev.server_name; // nome do PC
  if (ev.request) {
    ev.request = { method: ev.request.method, url: semQuery(ev.request.url) };
  }
  if (ev.contexts) {
    delete ev.contexts.device;
    delete ev.contexts.culture;
  }
  delete ev.extra;
  ev.message = limparTexto(ev.message);
  ev.exception?.values?.forEach((v) => {
    v.value = primeiraLinha(v.value);
    v.stacktrace?.frames?.forEach((f) => {
      delete f.vars;
      delete f.pre_context;
      delete f.context_line;
      delete f.post_context;
    });
  });
  if (ev.breadcrumbs) ev.breadcrumbs = ev.breadcrumbs.map(limparMigalha).filter((b): b is Breadcrumb => !!b);
  return ev;
}

function limparMigalha(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null;
  if (b.data?.url) b.data.url = semQuery(String(b.data.url));
  b.message = limparTexto(b.message);
  return b;
}

export const sentryAtivo = /^https:\/\//.test(env.SENTRY_DSN);

export function iniciarSentry() {
  if (!sentryAtivo) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV === 'production' ? 'producao' : env.NODE_ENV,
    // LGPD: nada de usuário, cookies, cabeçalhos, corpo, parâmetros de URL, dados do banco ou variáveis.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    includeLocalVariables: false,
    tracesSampleRate: 0, // só erros (economiza a cota grátis)
    beforeBreadcrumb: limparMigalha,
    beforeSend: limparEvento,
  });
}

export function registrarErro(err: unknown, codigo?: string) {
  if (!sentryAtivo) return;
  Sentry.withScope((scope) => {
    if (codigo) scope.setTag('codigo', codigo);
    Sentry.captureException(err);
  });
}

export async function encerrarSentry() {
  if (sentryAtivo) await Sentry.close(2000);
}
