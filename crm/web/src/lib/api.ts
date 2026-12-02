export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public details?: unknown) {
    super(message);
  }
}

/** Chamada à API do CRM. Envia o cabeçalho anti-CSRF e transforma erros em mensagens claras. */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  // Protótipo: responde com dados falsos, sem servidor (some da versão de produção).
  if (import.meta.env.VITE_MOCK === '1') {
    const { mockApi } = await import('../mock/api');
    try {
      return await mockApi<T>(path, opts);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event('crm:logout'));
      throw e;
    }
  }
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? 'GET',
      credentials: 'same-origin',
      headers: { 'x-crm': '1', ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor do CRM. Verifique se o PC servidor está ligado e na rede.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event('crm:logout'));
    const msg = data.codigo ? `${data.erro} ${data.codigo}` : data.erro ?? 'Erro inesperado.';
    throw new ApiError(res.status, msg, data.codigo, data.detalhes);
  }
  return data as T;
}

/** Baixa um arquivo do CRM (ex.: planilha) e salva na pasta Downloads. */
export async function downloadFile(path: string, fallbackName: string) {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', headers: { 'x-crm': '1' } });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor do CRM. Verifique se o PC servidor está ligado e na rede.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) window.dispatchEvent(new Event('crm:logout'));
    throw new ApiError(res.status, data.erro ?? 'Não foi possível gerar o arquivo.');
  }
  const name = res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return name;
}

/** Baixa um PDF do servidor (orçamento, recibo) e abre no visualizador do navegador, onde dá para imprimir ou salvar. */
export async function openPdf(path: string, body?: unknown): Promise<void> {
  // Abre a aba antes (no clique), senão o navegador bloqueia a janela nova.
  const tab = window.open('', '_blank');
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin',
      headers: { 'x-crm': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    tab?.close();
    throw new ApiError(0, 'Sem conexão com o servidor do CRM. Verifique se o PC servidor está ligado e na rede.');
  }
  if (!res.ok) {
    tab?.close();
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.erro ?? 'Não consegui gerar o PDF.');
  }
  const url = URL.createObjectURL(await res.blob());
  if (tab) tab.location.href = url; else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
