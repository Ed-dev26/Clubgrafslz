/** Pacote "Cliente volta" no painel: lembrete de recompra e de onde vêm os clientes. */
import { useState } from 'react';
import { BellRing, MessageCircle, RotateCcw, ShieldOff, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, date } from '../lib/format';
import { Badge, ErrorBox, Loading } from '../components/ui';
import { NewOrder } from './Orders';

interface Row {
  key: string; interval: number; lastDate: string; nextDate: string; lateBy: number; times: number; lastQuantity: number; lastOrderNumber: number | null;
  customer: { id: string; name: string; hasPhone: boolean; consent: boolean };
  product: { id: string; name: string; priceCents: number | null };
  offeredAt: string | null;
}
const d = (ymd: string) => date(ymd + 'T12:00:00-03:00');
const every = (n: number) => (n < 60 ? `a cada ${n} dias` : `a cada ${Math.round(n / 30)} meses`);
const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();

function when(lateBy: number) {
  if (lateBy === 0) return <Badge tone="warn">Hoje</Badge>;
  if (lateBy > 0) return <Badge tone="bad">Passou {lateBy} {lateBy === 1 ? 'dia' : 'dias'}</Badge>;
  return <Badge tone="info">Em {-lateBy} {lateBy === -1 ? 'dia' : 'dias'}</Badge>;
}

export function RepurchaseCard() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useApi<{ total: number; rows: Row[] }>('/api/repurchase');
  const [all, setAll] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string; wa?: string } | null>(null);
  const [start, setStart] = useState<Row | null>(null);

  async function offer(r: Row) {
    setMsg(null);
    try {
      const x = await api<{ message: string; waUrl: string }>(`/api/repurchase/${encodeURIComponent(r.key)}/offer`, { method: 'POST' });
      setMsg({ tone: 'ok', text: `Mensagem pronta para ${r.customer.name}. O lembrete volta em 15 dias se ele não comprar.`, wa: x.waUrl });
      reload();
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
  }
  async function dismiss(r: Row) {
    setMsg(null);
    try {
      await api(`/api/repurchase/${encodeURIComponent(r.key)}/dismiss`, { method: 'POST' });
      setMsg({ tone: 'ok', text: `Não vamos mais lembrar de oferecer ${r.product.name} para ${r.customer.name}.` });
      reload();
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
  }

  const rows = data?.rows ?? [];
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <div className="card rp-card">
      <div className="card-head">
        <div><h3><BellRing size={17} style={{ verticalAlign: -3 }} /> Hora de oferecer de novo</h3><small>Clientes que costumam recomprar e já estão na época</small></div>
        {data && <span className="badge">{data.total}</span>}
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {msg && (
        <div className={`alert ${msg.tone}`} role={msg.tone === 'error' ? 'alert' : 'status'} style={{ marginBottom: 10 }}>
          {msg.text}
          {msg.wa && <div style={{ marginTop: 8 }}><a className="btn sm primary whats" href={msg.wa} target={inFrame ? undefined : '_blank'} rel="noreferrer"><MessageCircle size={14} /> Abrir WhatsApp com a mensagem</a></div>}
        </div>
      )}
      {data && !rows.length && <div className="empty">Nenhum cliente na época de recompra agora. O CRM aprende o ritmo de cada cliente a partir da 2ª compra do mesmo produto.</div>}
      {shown.map((r) => (
        <div className="rp-row" key={r.key}>
          <div className="rp-main">
            <div className="cell-main">{r.customer.name}</div>
            <div className="cell-sub">{r.lastQuantity.toLocaleString('pt-BR')}× {r.product.name}</div>
            <div className="cell-sub">Compra {every(r.interval)} ({r.times} vezes) · última em {d(r.lastDate)}</div>
            <div className="rp-tags">
              {when(r.lateBy)}
              {r.offeredAt && <Badge>Oferecido em {date(r.offeredAt)}</Badge>}
              {!r.customer.consent && <Badge tone="warn"><ShieldOff size={12} /> Sem autorização de promoções</Badge>}
              {r.product.priceCents === null && <Badge tone="warn">Produto sem preço</Badge>}
            </div>
          </div>
          <div className="rp-actions">
            {can('clientes:editar') && (
              <button className="btn sm primary whats" disabled={!r.customer.consent || !r.customer.hasPhone}
                title={!r.customer.consent ? 'O cliente não autorizou receber promoções (LGPD). Ofereça quando ele entrar em contato.' : !r.customer.hasPhone ? 'Cliente sem WhatsApp no cadastro.' : undefined}
                aria-label={`Oferecer pelo WhatsApp para ${r.customer.name}`} onClick={() => offer(r)}><MessageCircle size={14} /> Oferecer</button>
            )}
            {can('pedidos:editar') && (
              <button className="btn sm" disabled={r.product.priceCents === null} aria-label={`Criar pedido de recompra para ${r.customer.name}`} onClick={() => setStart(r)}><RotateCcw size={14} /> Criar pedido</button>
            )}
            {can('clientes:editar') && (
              <button className="icon-btn" title="Não oferecer mais este produto" aria-label={`Não oferecer mais para ${r.customer.name}`} onClick={() => dismiss(r)}><X size={16} /></button>
            )}
          </div>
        </div>
      ))}
      {rows.length > 5 && <button className="btn sm" style={{ marginTop: 10 }} onClick={() => setAll((v) => !v)}>{all ? 'Mostrar menos' : `Ver todos (${rows.length})`}</button>}
      {start && (
        <NewOrder
          initial={{ customer: start.customer, items: [{ productId: start.product.id, quantity: start.lastQuantity, name: start.product.name }], reason: `Recompra: ${start.customer.name} costuma levar ${start.product.name} ${every(start.interval)}.` }}
          onClose={() => setStart(null)}
          onSaved={(o) => { setStart(null); setMsg({ tone: 'ok', text: `Pedido #${o.number} criado como Orçamento. Ele está em Pedidos.` }); reload(); }}
        />
      )}
    </div>
  );
}

interface OriginRow { origin: string | null; customers: number; newLast90: number; spentCents?: number }
export function OriginsCard() {
  const { data, error, loading, reload } = useApi<{ total: number; rows: OriginRow[] }>('/api/customers/origens');
  const rows = data?.rows ?? [];
  const max = Math.max(1, ...rows.map((r) => r.customers));
  const money = rows.some((r) => r.spentCents !== undefined);
  const unknown = rows.find((r) => r.origin === null)?.customers ?? 0;
  return (
    <div className="card">
      <div className="card-head"><div><h3><Users size={17} style={{ verticalAlign: -3 }} /> De onde vêm os clientes</h3><small>Como conheceram a ClubGraf{money ? ' · total comprado' : ''}</small></div></div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && !rows.length && <div className="empty">Nenhum cliente cadastrado ainda.</div>}
      {rows.map((r) => (
        <div className="bar-row origin-row" key={r.origin ?? 'nao'} title={`${r.origin ?? 'Não informado'}: ${r.customers} clientes${r.newLast90 ? `, ${r.newLast90} novos em 90 dias` : ''}`}>
          <span className="lbl">{r.origin ?? 'Não informado'}</span>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(r.customers / max) * 100}%`, background: r.origin === null ? 'var(--muted)' : 'var(--magenta, #E0187F)' }} /></div>
          <span className="val num">{r.customers}</span>
          {money && <span className="val num origin-money">{brl(r.spentCents ?? 0)}</span>}
        </div>
      ))}
      {data && unknown > 0 && <p className="cell-sub" style={{ margin: '10px 0 0' }}>{unknown} {unknown === 1 ? 'cliente está' : 'clientes estão'} sem origem. Pergunte "como conheceu a gente?" no próximo atendimento e preencha em Clientes.</p>}
    </div>
  );
}
