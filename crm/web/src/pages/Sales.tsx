/** Pacote Vendas: funil de orçamentos, cobrança de resposta pelo WhatsApp e motivo de perda. */
import { useState } from 'react';
import { BellRing, CheckCircle2, MessageCircle, MessagesSquare, Percent, Send, ThumbsDown, TrendingDown, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { brl, date } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead, Stat } from '../components/ui';
import { FOLLOW_STEPS, LOSS_REASONS, STAGES, type LossReason } from '../lib/sales';
import { paymentRule } from '../lib/payment';
import { QuoteView } from './QuoteView';

type Stage = (typeof STAGES)[number]['id'];
interface OpenCard {
  id: string; number: number; customer: string; totalCents: number; stage: Stage; sentAt: string | null; days: number | null;
  validUntil: string | null; expired: boolean; follows: { step: number; at: string; by: string }[]; dueStep: number | null;
  allFollowsDone: boolean; hasPhone: boolean; message: string | null; payment: string;
}
interface Closed { id: string; number: number | null; customer: string; totalCents: number; at: string; payment?: string; reason?: LossReason; note?: string | null; example?: boolean }
interface Board {
  open: OpenCard[]; approved: Closed[]; lost: Closed[]; reasons: { reason: LossReason; count: number; cents: number }[];
  totals: { waitingCents: number; waitingCount: number; approvedCents: number; approvedCount: number; lostCents: number; lostCount: number; rate: number | null; dueCount: number; discountCents?: number; discountCount?: number };
}

const stepLabel = (s: number) => FOLLOW_STEPS.find((f) => f.step === s)?.label ?? '';
const ago = (d: number | null) => (d === null ? '' : d === 0 ? 'enviado hoje' : d === 1 ? 'enviado ontem' : `enviado há ${d} dias`);
const PER_COL = 40;
/** Aprovados e perdidos: mostra os mais recentes; o total da coluna conta todos. */
const PER_CLOSED = 10;

export function Sales() {
  const { data, error, loading, reload } = useApi<Board>('/api/sales');
  const [tab, setTab] = useState<Stage>('AGUARDANDO');
  const [follow, setFollow] = useState<OpenCard | null>(null);
  const [lost, setLost] = useState<OpenCard | null>(null);
  const [approve, setApprove] = useState<OpenCard | null>(null);
  const [quote, setQuote] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function talking(c: OpenCard) {
    setErr(null);
    try { const r = await api<{ text: string }>(`/api/sales/${c.id}/talking`, { method: 'POST' }); setNotice(r.text); reload(); } catch (e) { setErr((e as Error).message); }
  }
  const done = (text: string) => { setNotice(text); setErr(null); reload(); };

  const cols: Record<Stage, (OpenCard | Closed)[]> = {
    A_ENVIAR: data?.open.filter((c) => c.stage === 'A_ENVIAR') ?? [],
    AGUARDANDO: (data?.open.filter((c) => c.stage === 'AGUARDANDO') ?? []).sort((a, b) => (b.dueStep ? 1 : 0) - (a.dueStep ? 1 : 0) || (b.days ?? 0) - (a.days ?? 0)),
    CONVERSA: data?.open.filter((c) => c.stage === 'CONVERSA') ?? [],
    APROVADO: data?.approved ?? [],
    PERDIDO: data?.lost ?? [],
  };
  const due = data?.open.filter((c) => c.dueStep) ?? [];
  const maxReason = Math.max(1, ...(data?.reasons ?? []).map((r) => r.count));

  return (
    <>
      <PageHead title="Vendas" subtitle="Do orçamento enviado até virar pedido. Aprovados e perdidos dos últimos 30 dias." />
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 12 }}>{notice}</div>}
      {err && <div className="alert error" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && (loading && !data ? <Loading /> : data && (
        <>
          <div className="grid g-4" style={{ marginBottom: 18 }}>
            <Stat label="Esperando resposta" value={brl(data.totals.waitingCents)} icon={<Wallet size={19} />} color="#F79009" hint={`${data.totals.waitingCount} ${data.totals.waitingCount === 1 ? 'orçamento enviado' : 'orçamentos enviados'}`} />
            <Stat label="Cobrar hoje" value={data.totals.dueCount} icon={<BellRing size={19} />} color="#1F4BFF" hint="Sem resposta há 2, 5 ou 10 dias" />
            <Stat label="Taxa de fechamento" value={data.totals.rate === null ? '—' : `${Math.round(data.totals.rate * 100)}%`} icon={<Percent size={19} />} color="#12B76A" hint={`${data.totals.approvedCount} aprovados e ${data.totals.lostCount} perdidos`} />
            <Stat label="Perdido em 30 dias" value={brl(data.totals.lostCents)} icon={<TrendingDown size={19} />} color="#F04438" hint="Veja o motivo abaixo" />
          </div>

          {data.totals.discountCents !== undefined && <p className="cell-sub" data-testid="descontos-30" style={{ margin: '-6px 0 14px' }}>
            Descontos dados em 30 dias: <b>{brl(data.totals.discountCents)}</b> em {data.totals.discountCount ?? 0} {data.totals.discountCount === 1 ? 'pedido' : 'pedidos'}. O padrão é 5% quando o cliente pede; acima disso, só o gerente.
          </p>}
          <section className="card" style={{ marginBottom: 18 }} aria-labelledby="cobrar-t">
            <div className="sales-head">
              <h3 id="cobrar-t" style={{ margin: 0 }}>Cobrar hoje</h3>
              <span className="cell-sub">O CRM lembra de cobrar com 2, 5 e 10 dias sem resposta. Depois da última, marque como perdido.</span>
            </div>
            {!due.length ? <div className="cell-sub" style={{ padding: '12px 0' }}>Ninguém para cobrar hoje.</div> : (
              <div className="due-list">
                {due.map((c) => (
                  <div className="due-row" key={c.id} data-testid={`cobrar-${c.number}`}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div><b>{c.customer}</b> <span className="cell-sub">· #{c.number}</span></div>
                      <div className="cell-sub">{brl(c.totalCents)} · {ago(c.days)}{c.expired ? ' · validade vencida' : ''}</div>
                    </div>
                    <Badge tone={c.dueStep === 3 ? 'bad' : 'warn'}>{stepLabel(c.dueStep!)}</Badge>
                    <div className="due-actions">
                      <button className="btn sm primary" onClick={() => setFollow(c)}><MessageCircle size={15} /> Cobrar no WhatsApp</button>
                      <button className="btn sm" onClick={() => talking(c)}><MessagesSquare size={15} /> Respondeu</button>
                      <button className="btn sm" onClick={() => setLost(c)}><ThumbsDown size={15} /> Perdido</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="stage-tabs" role="tablist" aria-label="Etapa do funil">
            {STAGES.map((st) => (
              <button key={st.id} role="tab" aria-selected={tab === st.id} className={tab === st.id ? 'on' : ''} onClick={() => setTab(st.id)}>
                {st.label} <span>{cols[st.id].length}</span>
              </button>
            ))}
          </div>
          <div className="kanban funnel">
            {STAGES.map((st) => {
              const list = cols[st.id];
              const sum = list.reduce((t, c) => t + c.totalCents, 0);
              return (
                <section className={`kcol${tab === st.id ? ' mobile-on' : ''}`} key={st.id} aria-label={st.label}>
                  <div className="kcol-head">
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: st.color }} />{st.label}</span>
                    <span className="badge">{list.length}</span>
                  </div>
                  <div className="funnel-sum num" data-testid={`soma-${st.id}`}>{brl(sum)}</div>
                  {list.slice(0, st.id === 'APROVADO' || st.id === 'PERDIDO' ? PER_CLOSED : PER_COL).map((c) => 'stage' in c ? (
                    <article className={`kcard${c.dueStep ? ' due' : ''}`} key={c.id}>
                      <div className="n">#{c.number} · {brl(c.totalCents)}</div>
                      <div className="c">{c.customer}</div>
                      <div className="items">
                        {c.stage === 'A_ENVIAR' ? 'Ainda não enviado' : ago(c.days)}
                        {c.follows.length > 0 && ` · ${c.follows.length} de 3 cobranças`}
                      </div>
                      {c.expired && <Badge tone="bad">Validade vencida</Badge>}
                      {c.dueStep && <Badge tone="warn">{stepLabel(c.dueStep)}</Badge>}
                      {c.stage !== 'A_ENVIAR' && c.allFollowsDone && !c.dueStep && c.stage === 'AGUARDANDO' && <Badge tone="bad">Sem resposta após 3 cobranças</Badge>}
                      <div className="card-actions">
                        {c.stage === 'A_ENVIAR' && <button className="btn sm" onClick={() => setQuote(c.id)}><Send size={14} /> Enviar orçamento</button>}
                        {c.stage === 'AGUARDANDO' && <button className="btn sm" onClick={() => talking(c)} aria-label={`Cliente do orçamento ${c.number} respondeu`}>Respondeu</button>}
                        {c.stage !== 'A_ENVIAR' && <button className="btn sm primary" onClick={() => setApprove(c)} aria-label={`Aprovar orçamento ${c.number}`}><CheckCircle2 size={14} /> Aprovar</button>}
                        <button className="btn sm" onClick={() => setLost(c)} aria-label={`Orçamento ${c.number} perdido`}>Perdido</button>
                      </div>
                    </article>
                  ) : (
                    <article className="kcard" key={c.id}>
                      <div className="n">{c.number ? `#${c.number} · ` : ''}{brl(c.totalCents)}</div>
                      <div className="c">{c.customer}</div>
                      <div className="items">{st.id === 'APROVADO' ? `Aprovado em ${date(c.at)} · ${c.payment}` : `Perdido em ${date(c.at)}`}</div>
                      {c.reason && <Badge tone="bad">{c.reason}</Badge>}
                      {c.note && <div className="cell-sub" style={{ marginTop: 6 }}>{c.note}</div>}
                      {c.example && <div className="cell-sub" style={{ marginTop: 6 }}>Exemplo do protótipo</div>}
                    </article>
                  ))}
                  {(() => { const lim = st.id === 'APROVADO' || st.id === 'PERDIDO' ? PER_CLOSED : PER_COL; return list.length > lim ? <div className="cell-sub" style={{ textAlign: 'center' }}>+ {list.length - lim} {lim === PER_CLOSED ? 'mais antigos (somados no total)' : 'outros'}</div> : null; })()}
                  {!list.length && <div className="cell-sub" style={{ textAlign: 'center', padding: 20 }}>{st.help}</div>}
                </section>
              );
            })}
          </div>

          <section className="card" style={{ marginTop: 18 }} aria-labelledby="perda-t">
            <h3 id="perda-t" style={{ marginTop: 0 }}>Por que perdemos</h3>
            {!data.reasons.length ? <div className="cell-sub">Nenhum orçamento perdido nos últimos 30 dias.</div> : data.reasons.map((r) => (
              <div className="bar-row loss-row" key={r.reason}>
                <span className="lbl" title={r.reason}>{r.reason}</span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${(r.count / maxReason) * 100}%`, background: '#F04438' }} /></div>
                <span className="val num">{r.count} · {brl(r.cents)}</span>
              </div>
            ))}
          </section>
        </>
      ))}
      {follow && <FollowModal card={follow} onClose={() => setFollow(null)} onDone={(t) => { done(t); }} />}
      {lost && <LostModal card={lost} onClose={() => setLost(null)} onDone={(t) => { setLost(null); done(t); }} />}
      {approve && <ApproveModal card={approve} onClose={() => setApprove(null)} onDone={(t) => { setApprove(null); done(t); }} />}
      {quote && <QuoteView orderId={quote} onClose={() => { setQuote(null); reload(); }} />}
    </>
  );
}

function FollowModal({ card, onClose, onDone }: { card: OpenCard; onClose: () => void; onDone: (t: string) => void }) {
  const [text, setText] = useState(card.message ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wa, setWa] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ waUrl: string; text: string }>(`/api/sales/${card.id}/follow`, { method: 'POST', body: { step: card.dueStep, message: text } });
      setWa(r.waUrl); onDone(r.text);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`${stepLabel(card.dueStep!)}: orçamento #${card.number}`} onClose={onClose}>
      <div className="form">
        <div className="cell-sub">{card.customer} · {brl(card.totalCents)} · {ago(card.days)}</div>
        {!wa ? (
          <>
            <div className="field">
              <label htmlFor="cobranca-msg">Mensagem</label>
              <textarea id="cobranca-msg" className="input" rows={5} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
              <small className="cell-sub">Pode mudar o texto. O CRM registra a cobrança e abre o WhatsApp com a mensagem pronta.</small>
            </div>
            {!card.hasPhone && <div className="alert warn">O cliente não tem WhatsApp no cadastro. Cadastre o número em Clientes.</div>}
            {err && <div className="alert error" role="alert">{err}</div>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" onClick={onClose}>Voltar</button>
              <button className="btn primary" disabled={busy || !text.trim() || !card.hasPhone} onClick={go}><MessageCircle size={16} /> Registrar e abrir WhatsApp</button>
            </div>
          </>
        ) : (
          <>
            <div className="alert ok" role="status">Cobrança registrada. Toque abaixo para abrir a conversa e apertar Enviar.</div>
            <a className="btn primary" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Abrir conversa no WhatsApp</a>
            <button className="btn" onClick={onClose}>Concluir</button>
          </>
        )}
      </div>
    </Modal>
  );
}

function LostModal({ card, onClose, onDone }: { card: OpenCard; onClose: () => void; onDone: (t: string) => void }) {
  const [reason, setReason] = useState<LossReason | null>(card.allFollowsDone && card.stage === 'AGUARDANDO' ? 'Sem resposta' : null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try { const r = await api<{ text: string }>(`/api/sales/${card.id}/lost`, { method: 'POST', body: { reason, note } }); onDone(r.text); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Orçamento #${card.number} perdido`} onClose={onClose}>
      <div className="form">
        <div className="cell-sub">{card.customer} · {brl(card.totalCents)}</div>
        <fieldset className="reason-pick">
          <legend>Por que não fechou?</legend>
          {LOSS_REASONS.map((r) => (
            <button type="button" key={r} className={`chip-btn${reason === r ? ' on' : ''}`} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="perda-obs">Detalhe {reason === 'Outro' ? '' : '(opcional)'}</label>
          <input id="perda-obs" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: achou mais barato na concorrência" />
        </div>
        <div className="cell-sub">O pedido vai para Cancelado com o motivo. O motivo entra no gráfico "Por que perdemos".</div>
        {err && <div className="alert error" role="alert">{err}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={onClose}>Voltar</button>
          <button className="btn danger" disabled={busy || !reason || (reason === 'Outro' && !note.trim())} onClick={go}>Marcar como perdido</button>
        </div>
      </div>
    </Modal>
  );
}

function ApproveModal({ card, onClose, onDone }: { card: OpenCard; onClose: () => void; onDone: (t: string) => void }) {
  const rule = paymentRule(card.totalCents);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try { const r = await api<{ text: string }>(`/api/sales/${card.id}/approve`, { method: 'POST' }); onDone(r.text); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Aprovar orçamento #${card.number}`} onClose={onClose}>
      <div className="form">
        <div><b>{card.customer}</b> · {brl(card.totalCents)}</div>
        <div className="pay-rule" data-testid="regra-pagamento">
          <div className="cell-sub">Regra de pagamento da ClubGraf</div>
          <b>{rule.label}</b>
          {rule.condition === '50' ? (
            <div className="pay-split">
              <div><span className="cell-sub">Agora (encomenda)</span><b className="num">{brl(rule.depositCents)}</b></div>
              <div><span className="cell-sub">Na retirada</span><b className="num">{brl(rule.restCents)}</b></div>
            </div>
          ) : (
            <div className="pay-split"><div><span className="cell-sub">Agora (tudo adiantado)</span><b className="num">{brl(rule.depositCents)}</b></div></div>
          )}
        </div>
        <div className="cell-sub">O pedido vai para Arte. Só entra em Produção depois que o pagamento de agora estiver registrado no Financeiro.</div>
        {err && <div className="alert error" role="alert">{err}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={onClose}>Voltar</button>
          <button className="btn primary" disabled={busy} onClick={go}><CheckCircle2 size={16} /> Aprovar e mandar para Arte</button>
        </div>
      </div>
    </Modal>
  );
}
