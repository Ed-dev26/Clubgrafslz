/** Backup e LGPD falsos do protótipo (fase 6). Ficam só nesta aba do navegador. */
import { ApiError } from '../lib/api';
import type { Scenario } from './config';
import { customersApi, mockCustomerList, mockCustomerStats } from './customers';

const H = 3600000;
const D = 24 * H;

export interface BackupRun {
  id: string; at: string; ok: boolean; manual: boolean; by: string | null; sizeBytes: number | null; seconds: number | null;
  copies: { pc: boolean; hd: boolean; nuvem: boolean }; error: string | null;
}
export interface LgpdRequest {
  id: string; protocolo: string; customerId: string | null; titular: string; tipo: string; canal: string; detalhes: string;
  abertoEm: string; prazo: string; status: 'ABERTO' | 'CONCLUIDO'; resposta: string | null; concluidoEm: string | null; por: string; concluidoPor: string | null; anonimizado: boolean;
}
interface OldCustomer { id: string; name: string; city: string; lastOrderAt: string; orders: number }
interface Store {
  scenario: string; runs: BackupRun[]; verify: { at: string; ok: boolean; file: string; counts: { clientes: number; pedidos: number; lancamentos: number; auditoria: number }; minutes: number } | null;
  requests: LgpdRequest[]; old: OldCustomer[]; encarregado: { nome: string; contato: string }; seq: number; oldDone: number;
}

/** Último horário das 22h que já passou, menos `days` dias. */
function at22(days: number) {
  const d = new Date();
  d.setHours(22, 0, 0, 0);
  if (d.getTime() > Date.now()) d.setTime(d.getTime() - D);
  return new Date(d.getTime() - days * D + Math.floor(Math.random() * 3) * 60000);
}

function seedRuns(scenario: Scenario): BackupRun[] {
  if (scenario === 'sem-dados') return [];
  const runs: BackupRun[] = [];
  const base = scenario === 'muitos-clientes' ? 182e6 : 48e6;
  for (let i = 0; i < 20; i++) {
    const run: BackupRun = {
      id: `b${i}`, at: at22(i).toISOString(), ok: true, manual: false, by: null, sizeBytes: Math.round(base - i * 0.35e6), seconds: 38 + (i % 5) * 3,
      copies: { pc: true, hd: true, nuvem: true }, error: null,
    };
    if (i === 6) run.copies.hd = false; // HD externo desligado nesse dia
    runs.push(run);
  }
  if (scenario === 'backup-atrasado') {
    // PC servidor desligado ontem às 22h (não há registro) e falta de espaço anteontem.
    runs.splice(0, 3, {
      id: 'bf', at: at22(1).toISOString(), ok: false, manual: false, by: null, sizeBytes: null, seconds: 12,
      copies: { pc: false, hd: false, nuvem: false }, error: 'Pouco espaço no disco do PC servidor (3,1 GB livres).',
    });
    runs[1]!.copies.hd = false;
  }
  return runs;
}

const OLD_NAMES = ['Bar do Zé', 'Mercadinho Bom Preço', 'Lanchonete Sabor Real', 'Ana Paula Ribeiro', 'Oficina Dois Irmãos', 'Bazar Estrela', 'Carlos Henrique Souza', 'Salão Bela Vista', 'Distribuidora Litoral', 'Marcos Vinícius Melo', 'Papelaria Central', 'Studio Foto Arte'];
const CITIES = ['São Luís', 'São José de Ribamar', 'Paço do Lumiar', 'Raposa'];

function load(scenario: Scenario): Store {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as Store; if (v.scenario === scenario) return v; }
  } catch { /* começa de novo */ }
  const empty = scenario === 'sem-dados';
  const customers = empty ? [] : mockCustomerList(scenario);
  const sunday = new Date(); sunday.setDate(sunday.getDate() - ((sunday.getDay() + 7) % 7 || 7)); sunday.setHours(23, 0, 0, 0);
  const mk = (n: number, c: { id: string; name: string } | undefined, tipo: string, canal: string, diasAtras: number, detalhes: string, done?: string): LgpdRequest => {
    const aberto = new Date(Date.now() - diasAtras * D);
    return {
      id: `r${n}`, protocolo: `LGPD-${aberto.getFullYear()}-${String(n).padStart(4, '0')}`, customerId: c?.id ?? null, titular: c?.name ?? 'Não é cliente',
      tipo, canal, detalhes, abertoEm: aberto.toISOString(), prazo: new Date(aberto.getTime() + 15 * D).toISOString(),
      status: done ? 'CONCLUIDO' : 'ABERTO', resposta: done ?? null, concluidoEm: done ? new Date(aberto.getTime() + 2 * D).toISOString() : null,
      por: 'Pedro Atendimento', concluidoPor: done ? 'Edvan' : null, anonimizado: false,
    };
  };
  return {
    scenario,
    runs: seedRuns(scenario),
    verify: empty ? null : {
      at: sunday.toISOString(), ok: true, file: `crm_${sunday.toISOString().slice(0, 10)}_2200.cgbk`, minutes: 3,
      counts: scenario === 'muitos-clientes' ? { clientes: 1250, pedidos: 320, lancamentos: 2140, auditoria: 18400 } : { clientes: 412, pedidos: 135, lancamentos: 980, auditoria: 6120 },
    },
    requests: empty ? [] : [
      mk(7, customers[3], 'EXCLUSAO', 'WHATSAPP', 13, 'Pediu para apagar o cadastro. Não quer mais receber mensagens.'),
      mk(6, customers[8], 'ACESSO', 'BALCAO', 4, 'Quer saber quais dados a gráfica tem dele.'),
      mk(5, customers[12], 'REVOGAR_CONSENTIMENTO', 'WHATSAPP', 20, 'Não quer mais receber promoções.', 'Consentimento retirado no cadastro. Cliente avisado pelo WhatsApp.'),
      ...(scenario === 'mes-fraco' ? [mk(8, customers[5], 'CORRECAO', 'EMAIL', 17, 'E-mail errado no cadastro.')] : []),
    ],
    old: empty ? [] : OLD_NAMES.map((name, i) => ({
      id: `o${i}`, name, city: CITIES[i % CITIES.length]!, orders: 1 + (i % 4),
      lastOrderAt: new Date(Date.now() - (5 * 365 + 20 + i * 47) * D).toISOString(),
    })),
    encarregado: { nome: 'Edvan', contato: 'privacidade@clubgraf.com.br' },
    seq: 9,
    oldDone: 0,
  };
}
const KEY = 'crm-mock-sistema';
function save(s: Store) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignora */ } }

const TIPOS = ['ACESSO', 'CORRECAO', 'EXCLUSAO', 'REVOGAR_CONSENTIMENTO', 'INFORMACAO'];
const CANAIS = ['WHATSAPP', 'BALCAO', 'EMAIL', 'TELEFONE'];
let running = false;

interface Body { tipo?: string; canal?: string; customerId?: string | null; titular?: string; detalhes?: string; resposta?: string; anonimizar?: boolean; ids?: string[]; nome?: string; contato?: string }

export async function systemApi(route: string, method: string, body: Body, scenario: Scenario, perms: string[], me: { name: string }) {
  const s = load(scenario);
  const need = (p: string) => { if (!perms.includes(p)) throw new ApiError(403, 'Seu perfil não tem acesso a esta função.'); };

  if (route === '/api/system/backup') {
    need('sistema:backup');
    if (method === 'POST') {
      if (running) throw new ApiError(409, 'Já tem um backup em andamento. Aguarde terminar.');
      running = true;
      try {
        await new Promise((r) => setTimeout(r, 2400));
        const last = s.runs.find((r) => r.ok);
        const run: BackupRun = {
          id: `b${Date.now()}`, at: new Date().toISOString(), ok: true, manual: true, by: me.name, sizeBytes: Math.round((last?.sizeBytes ?? 1.2e6) + 0.2e6), seconds: 41,
          // No cenário "backup atrasado" o HD externo continua desconectado: o backup sai, mas sem a cópia no HD.
          copies: { pc: true, hd: scenario !== 'backup-atrasado', nuvem: true }, error: null,
        };
        s.runs.unshift(run);
        save(s);
        return run;
      } finally { running = false; }
    }
    const last = s.runs[0] ?? null;
    const lastOk = s.runs.find((r) => r.ok) ?? null;
    const ageH = lastOk ? (Date.now() - new Date(lastOk.at).getTime()) / H : null;
    const status = !lastOk ? 'nunca' : last && !last.ok ? 'falhou' : ageH! > 30 ? 'atrasado' : 'ok';
    const next = new Date(); next.setHours(22, 0, 0, 0); if (next.getTime() < Date.now()) next.setTime(next.getTime() + D);
    const free = scenario === 'backup-atrasado' ? 3.1e9 : 182e9;
    return {
      status, last, lastOk, nextAt: next.toISOString(), history: s.runs.slice(0, 14), verify: s.verify,
      disk: { freeBytes: free, totalBytes: 465e9 }, keep: { daily: 30, monthly: 12 }, configured: { hd: true, nuvem: true },
    };
  }

  need('clientes:lgpd');
  if (route === '/api/lgpd/resumo') {
    const abertos = s.requests.filter((r) => r.status === 'ABERTO');
    const daysLeft = (r: LgpdRequest) => Math.ceil((new Date(r.prazo).getTime() - Date.now()) / D);
    return {
      ...mockCustomerStats(scenario),
      anonimizados: mockCustomerStats(scenario).anonimizados + s.oldDone,
      inativos: s.old.length,
      abertos: abertos.length,
      vencendo: abertos.filter((r) => daysLeft(r) >= 0 && daysLeft(r) <= 3).length,
      atrasados: abertos.filter((r) => daysLeft(r) < 0).length,
    };
  }
  if (route === '/api/lgpd/pedidos' && method === 'GET') {
    return [...s.requests].sort((a, b) => (a.status === b.status ? a.prazo.localeCompare(b.prazo) : a.status === 'ABERTO' ? -1 : 1));
  }
  if (route === '/api/lgpd/pedidos' && method === 'POST') {
    if (!TIPOS.includes(body.tipo ?? '')) throw new ApiError(400, 'Escolha o que o cliente pediu.');
    if (!CANAIS.includes(body.canal ?? '')) throw new ApiError(400, 'Escolha por onde o pedido chegou.');
    const titular = (body.titular ?? '').trim();
    if (!body.customerId && titular.length < 2) throw new ApiError(400, 'Escolha o cliente ou escreva o nome de quem pediu.');
    if ((body.detalhes ?? '').trim().length < 5) throw new ApiError(400, 'Conte em poucas palavras o que foi pedido.');
    const now = new Date();
    const r: LgpdRequest = {
      id: `r${Date.now()}`, protocolo: `LGPD-${now.getFullYear()}-${String(++s.seq).padStart(4, '0')}`, customerId: body.customerId ?? null, titular: titular || 'Cliente',
      tipo: body.tipo!, canal: body.canal!, detalhes: body.detalhes!.trim(), abertoEm: now.toISOString(), prazo: new Date(now.getTime() + 15 * D).toISOString(),
      status: 'ABERTO', resposta: null, concluidoEm: null, por: me.name, concluidoPor: null, anonimizado: false,
    };
    s.requests.unshift(r);
    save(s);
    return r;
  }
  const done = route.match(/^\/api\/lgpd\/pedidos\/([^/]+)\/concluir$/);
  if (done && method === 'POST') {
    const r = s.requests.find((x) => x.id === done[1]);
    if (!r) throw new ApiError(404, 'Pedido não encontrado.');
    if (r.status !== 'ABERTO') throw new ApiError(409, 'Este pedido já foi concluído. Atualize a tela.');
    const resposta = (body.resposta ?? '').trim();
    if (resposta.length < 10) throw new ApiError(400, 'Escreva o que foi feito e como o cliente foi avisado (mínimo 10 letras).');
    if (body.anonimizar && r.tipo === 'EXCLUSAO' && r.customerId) {
      try { customersApi(`/api/customers/${r.customerId}/anonymize`, 'POST', new URLSearchParams(), {}, scenario, perms); } catch (e) {
        if (!(e instanceof ApiError && e.status === 409)) throw e;
      }
      r.anonimizado = true;
    }
    Object.assign(r, { status: 'CONCLUIDO', resposta, concluidoEm: new Date().toISOString(), concluidoPor: me.name });
    save(s);
    return r;
  }
  if (route === '/api/lgpd/inativos' && method === 'GET') return s.old;
  if (route === '/api/lgpd/inativos/anonimizar' && method === 'POST') {
    const ids = new Set(body.ids ?? []);
    if (!ids.size) throw new ApiError(400, 'Escolha pelo menos um cliente.');
    const before = s.old.length;
    s.old = s.old.filter((c) => !ids.has(c.id));
    s.oldDone += before - s.old.length;
    save(s);
    return { anonimizados: before - s.old.length };
  }
  if (route === '/api/lgpd/encarregado') {
    if (method === 'PUT') {
      const nome = (body.nome ?? '').trim(); const contato = (body.contato ?? '').trim();
      if (nome.length < 2) throw new ApiError(400, 'Escreva o nome do responsável.');
      if (contato.length < 5) throw new ApiError(400, 'Escreva um e-mail ou WhatsApp para contato.');
      s.encarregado = { nome, contato };
      save(s);
    }
    return s.encarregado;
  }
  throw new ApiError(404, 'Esta parte ainda não existe no protótipo.');
}

/** Para a resposta LGPD: responsável pelos dados e o pedido "ver meus dados" aberto do cliente (se houver). */
export function lgpdInfo(scenario: Scenario, customerId: string) {
  const s = load(scenario);
  const open = s.requests.find((r) => r.customerId === customerId && r.status === 'ABERTO' && r.tipo === 'ACESSO') ?? null;
  return { encarregado: s.encarregado, request: open && { protocolo: open.protocolo, abertoEm: open.abertoEm, canal: open.canal } };
}
