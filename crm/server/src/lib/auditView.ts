/**
 * Transforma os registros da auditoria em texto que qualquer pessoa da gráfica entende:
 * "Em quê" (nome do cliente, número do pedido...) e "o que mudou" (antes e depois).
 * Campos sensíveis (senhas, CPF/CNPJ e telefone completos, hashes) nunca aparecem.
 */
import type { AuditLog, Prisma } from '@prisma/client';
import { prisma } from './db.js';
import { LABEL as STAGE } from './orderFlow.js';
import { ROLE_LABEL } from './permissions.js';

export const SECURITY_ACTIONS = ['login_falhou', 'usuario_bloqueado', 'senha_redefinida', 'usuario_desbloqueado', 'sessoes_encerradas'];

/** Filtro por assunto (as abas da tela). */
export function groupWhere(grupo: string): Prisma.AuditLogWhereInput {
  switch (grupo) {
    case 'seguranca': return { action: { in: SECURITY_ACTIONS } };
    case 'acessos': return { entity: 'user' };
    case 'clientes': return { entity: 'customer' };
    case 'pedidos': return { entity: 'order' };
    case 'financeiro': return { entity: 'financial_entry' };
    case 'sistema': return { entity: 'system' };
    default: return {};
  }
}

const SYSTEM_LABEL: Record<string, string> = {
  backup_ok: 'Backup', backup_falhou: 'Backup', backup_testado: 'Teste de restauração', backup_teste_falhou: 'Teste de restauração',
  lgpd_encarregado_alterado: 'Responsável pelos dados', dados_exemplo_criados: 'Dados de exemplo', planilha_exportada: 'Planilha do mês',
};

type Json = Record<string, unknown>;
const obj = (v: Prisma.JsonValue | null): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);

/** Busca de uma vez os nomes de tudo o que aparece na página (sem uma consulta por linha). */
export async function labelsFor(rows: Pick<AuditLog, 'entity' | 'entityId' | 'action' | 'after'>[]) {
  const ids = (entity: string) => [...new Set(rows.filter((r) => r.entity === entity && r.entityId).map((r) => r.entityId!))];
  const [users, customers, orders, entries] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids('user') } }, select: { id: true, name: true } }),
    prisma.customer.findMany({ where: { id: { in: ids('customer') } }, select: { id: true, name: true, anonymizedAt: true } }),
    prisma.order.findMany({ where: { id: { in: ids('order') } }, select: { id: true, number: true } }),
    prisma.financialEntry.findMany({ where: { id: { in: ids('financial_entry') } }, select: { id: true, description: true } }),
  ]);
  const name = new Map<string, string>([
    ...users.map((u) => [u.id, u.name] as const),
    // Cliente anonimizado aparece com o nome novo (sem dado pessoal), nunca com o antigo.
    ...customers.map((c) => [c.id, c.name] as const),
    ...orders.map((o) => [o.id, `Pedido #${o.number}`] as const),
    ...entries.map((e) => [e.id, e.description] as const),
  ]);
  const anonymized = new Set(customers.filter((c) => c.anonymizedAt).map((c) => c.id));
  const label = (r: Pick<AuditLog, 'entity' | 'entityId' | 'action' | 'after'>) => {
    if (r.entityId && name.has(r.entityId)) return name.get(r.entityId)!;
    const after = obj(r.after);
    if (r.action === 'login_falhou' && typeof after?.email === 'string') return after.email;
    if (typeof after?.protocolo === 'string') return `Pedido LGPD ${after.protocolo}`;
    if (r.action === 'planilha_exportada' && typeof after?.mes === 'string') return `Planilha de ${after.mes.split('-').reverse().join('/')}`;
    if (SYSTEM_LABEL[r.action]) return SYSTEM_LABEL[r.action]!;
    return r.entityId ? 'Registro removido' : '-';
  };
  return { label, anonymized };
}

/** Ids de clientes, pedidos, lançamentos e usuários cujo nome bate com a busca. */
export async function searchIds(q: string) {
  const like = { contains: q, mode: 'insensitive' as const };
  // Aceita "1012", "#1012" e "pedido 1012".
  const m = q.match(/^(?:pedido\s*)?(?:n[ºo°]?\s*)?#?\s*(\d{1,9})$/i);
  const num = m ? Number(m[1]) : null;
  const customers = await prisma.customer.findMany({ where: { name: like }, select: { id: true }, take: 500 });
  const customerIds = customers.map((c) => c.id);
  const [users, orders, entries] = await Promise.all([
    prisma.user.findMany({ where: { OR: [{ name: like }, { email: like }] }, select: { id: true } }),
    // Buscar pelo cliente também mostra o que aconteceu com os pedidos dele.
    num || customerIds.length
      ? prisma.order.findMany({ where: { OR: [...(num ? [{ number: num }] : []), { customerId: { in: customerIds } }] }, select: { id: true }, take: 2000 })
      : Promise.resolve([]),
    prisma.financialEntry.findMany({ where: { description: like }, select: { id: true }, take: 500 }),
  ]);
  return [...users, ...customers, ...orders, ...entries].map((x) => x.id);
}

// ---------- "O que mudou" ----------

const money = (v: unknown) => (typeof v === 'number' ? `R$ ${(v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null);
const date = (v: unknown) => {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
};
const yesNo = (v: unknown) => (v === true ? 'Sim' : v === false ? 'Não' : null);
const map = (m: Record<string, string>) => (v: unknown) => (typeof v === 'string' ? m[v] ?? v : null);
const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const last4 = (v: unknown) => (typeof v === 'string' && v ? `final ${v}` : null);

const METHOD: Record<string, string> = { PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência' };
const ENTRY_STATUS: Record<string, string> = { PENDENTE: 'Pendente', PAGO: 'Pago', ESTORNADO: 'Cancelado' };
const LEGAL: Record<string, string> = { CONTRATO: 'Contrato (pedido)', OBRIGACAO_LEGAL: 'Obrigação legal', CONSENTIMENTO: 'Consentimento', LEGITIMO_INTERESSE: 'Legítimo interesse' };

type Field = [label: string, fmt: (v: unknown) => string | null];
/** Só estes campos aparecem. Qualquer outro (ids, datas internas, hashes, criptografados) fica de fora. */
const FIELDS: Record<string, Record<string, Field>> = {
  user: {
    name: ['Nome', text], email: ['E-mail', text], role: ['Perfil', map(ROLE_LABEL)],
    active: ['Situação', (v) => (v === true ? 'Ativo' : v === false ? 'Desativado' : null)],
    sessions: ['Computadores conectados', text],
  },
  customer: {
    name: ['Nome', text], type: ['Tipo', map({ PF: 'Pessoa física', PJ: 'Empresa' })], documentLast4: ['CPF/CNPJ', last4],
    phoneLast4: ['WhatsApp', last4], email: ['E-mail', text], city: ['Cidade', text], legalBasis: ['Motivo de guardar os dados', map(LEGAL)],
    marketingConsent: ['Aceita receber ofertas', yesNo],
    protocolo: ['Protocolo', text], tipo: ['Pedido', map({ ACESSO: 'Ver os próprios dados', CORRECAO: 'Corrigir dados', EXCLUSAO: 'Apagar os dados', REVOGAR_CONSENTIMENTO: 'Parar de receber ofertas', INFORMACAO: 'Saber como usamos os dados' })],
    canal: ['Por onde chegou', map({ WHATSAPP: 'WhatsApp', BALCAO: 'Balcão', EMAIL: 'E-mail', TELEFONE: 'Telefone' })],
    status: ['Situação', map({ ABERTO: 'Aberto', CONCLUIDO: 'Concluído' })], anonimizado: ['Cadastro anonimizado', yesNo],
    motivo: ['Motivo', text], registrosLimpos: ['Registros antigos limpos', text],
  },
  system: {
    arquivo: ['Arquivo', text], manual: ['Feito à mão', yesNo], hd: ['Cópia no HD externo', yesNo], nuvem: ['Cópia no Google Drive', yesNo],
    clientes: ['Clientes no backup', text], pedidos: ['Pedidos no backup', text], erro: ['Erro', text],
    nome: ['Responsável', text], contato: ['Contato', text],
  },
  order: {
    status: ['Etapa', map(STAGE)], motivo: ['Motivo', text], subtotalCents: ['Subtotal', money], discountCents: ['Desconto', money],
    discountReason: ['Motivo do desconto', text], totalCents: ['Total', money], dueDate: ['Entrega', date], notes: ['Observações', text],
    items: ['Itens', (v) => (Array.isArray(v) ? `${v.length} ${v.length === 1 ? 'item' : 'itens'}` : null)],
  },
  financial_entry: {
    kind: ['Tipo', map({ RECEITA: 'Receita', DESPESA: 'Despesa' })], description: ['Descrição', text], category: ['Categoria', text],
    amountCents: ['Valor', money], status: ['Situação', map(ENTRY_STATUS)], method: ['Forma', map(METHOD)], dueDate: ['Vencimento', date],
    paidAt: ['Pago em', date], reversalNote: ['Motivo', text], mes: ['Mês', text], linhas: ['Linhas na planilha', text],
  },
};
// Dados pessoais de um cliente que pediu exclusão (LGPD) não voltam a aparecer, nem no histórico.
const PERSONAL = new Set(['name', 'email', 'city', 'documentLast4', 'phoneLast4']);

export interface Change { field: string; label: string; before: string | null; after: string | null }

export function changesOf(r: Pick<AuditLog, 'entity' | 'action' | 'before' | 'after'>, anonymized: boolean): Change[] {
  const before = obj(r.before) ?? {};
  let after = obj(r.after) ?? {};
  // Estorno: "depois" é o lançamento contrário; o que importa é o motivo e o valor devolvido.
  if (r.action === 'lancamento_estornado') after = { ...before, status: 'ESTORNADO', reversalNote: after.reversalNote };
  if (r.action === 'login_falhou') return typeof after.email === 'string' ? [{ field: 'email', label: 'E-mail digitado', before: null, after: after.email }] : [];
  const fields = FIELDS[r.entity] ?? {};
  const out: Change[] = [];
  for (const [field, [label, fmt]] of Object.entries(fields)) {
    if (!(field in before) && !(field in after)) continue;
    let b = field in before ? fmt(before[field]) : null;
    let a = field in after ? fmt(after[field]) : null;
    if (b === a) continue;
    if (anonymized && PERSONAL.has(field)) { b = b && 'Removido (LGPD)'; a = a && 'Removido (LGPD)'; if (b === a) continue; }
    out.push({ field, label, before: b, after: a });
  }
  return out;
}
