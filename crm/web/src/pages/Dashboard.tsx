import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, ArrowDownRight, ArrowUpRight, CalendarClock, CheckCircle2, ClipboardList, Lock, PiggyBank, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, brlShort, date, dateTime, METHOD_LABEL, monthLabel, STATUS_LABEL } from '../lib/format';
import { Badge, ErrorBox, Loading, PageHead, Stat } from '../components/ui';
import { OriginsCard, RepurchaseCard } from './ClientBack';

interface Dash {
  ordersByStatus: Record<string, number>;
  lateOrders: number;
  ordersMonth: number;
  revenue?: number;
  expenses?: number;
  prevRevenue?: number;
  receivable?: number;
  payable?: number;
  balance?: number;
  months?: { month: string; revenue: number; expenses: number }[];
  byMethod?: { method: string; amountCents: number }[];
  topCustomers?: { name: string; totalCents: number; orders: number }[];
  upcoming?: { id: string; kind: string; description: string; amountCents: number; dueDate: string }[];
  backup?: { at: string; ok: boolean } | null;
}

const STAGES = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO'];

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; dataKey: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const r = payload.find((p) => p.dataKey === 'revenue')?.value ?? 0;
  const d = payload.find((p) => p.dataKey === 'expenses')?.value ?? 0;
  return (
    <div className="tooltip">
      <b>{label}</b>
      <div><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--series-revenue)', marginRight: 6 }} />Receitas <span className="num">{brl(r)}</span></div>
      <div><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--series-expense)', marginRight: 6 }} />Despesas <span className="num">{brl(d)}</span></div>
      <div style={{ marginTop: 4, fontWeight: 600 }}>Resultado <span className="num">{brl(r - d)}</span></div>
    </div>
  );
}

export function Dashboard() {
  const { me, can } = useAuth();
  const { data, error, loading, reload } = useApi<Dash>('/api/dashboard');
  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;

  const fin = data.revenue !== undefined;
  const openOrders = STAGES.reduce((s, k) => s + (data.ordersByStatus[k] ?? 0), 0);
  const growth = fin && data.prevRevenue ? ((data.revenue! - data.prevRevenue) / data.prevRevenue) * 100 : null;
  const maxStage = Math.max(1, ...STAGES.map((k) => data.ordersByStatus[k] ?? 0));
  const months = (data.months ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }));
  const methodTotal = (data.byMethod ?? []).reduce((s, m) => s + m.amountCents, 0) || 1;
  const backupAge = data.backup ? (Date.now() - new Date(data.backup.at).getTime()) / 3600000 : null;

  return (
    <>
      <PageHead title={`Olá, ${me?.name.split(' ')[0]}`} subtitle={`Resumo da gráfica · ${today}`}>
        {data.backup !== undefined && fin && (
          backupAge !== null && backupAge < 30 && data.backup?.ok ? (
            <Badge tone="good"><CheckCircle2 size={14} /> Backup ok · {dateTime(data.backup!.at)}</Badge>
          ) : null
        )}
      </PageHead>

      {fin && data.backup !== undefined && !(backupAge !== null && backupAge < 30 && data.backup?.ok) && (
        <div className="alert error backup-alert" role="alert">
          <AlertCircle size={20} />
          <div>
            <b>{backupAge === null ? 'Nenhum backup foi feito ainda.' : `O último backup foi há ${Math.max(1, Math.floor(backupAge / 24))} dia(s).`}</b>{' '}
            Se o PC servidor der defeito, os dados desde então podem ser perdidos. Confira se o HD externo está ligado e se o PC servidor fica ligado às 22h.
          </div>
        </div>
      )}

      {fin ? (
        <div className="grid g-hero" style={{ marginBottom: 18 }}>
          <div className="card hero">
            <div className="label">Faturamento do mês</div>
            <div className="big num">{brl(data.revenue!)}</div>
            <div className="meta">
              {growth !== null && (
                <span className={`pill ${growth >= 0 ? 'up' : 'down'}`}>
                  {growth >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  {Math.abs(growth).toFixed(1).replace('.', ',')}%
                </span>
              )}
              <span>vs. mesmo período do mês passado ({brlShort(data.prevRevenue!)})</span>
            </div>
          </div>
          <Stat label="Resultado do mês" value={<span style={data.balance! < 0 ? { color: 'var(--danger)' } : undefined}>{brl(data.balance!)}</span>}
            icon={data.balance! < 0 ? <TrendingDown size={19} /> : <PiggyBank size={19} />} color={data.balance! < 0 ? '#F04438' : '#12B76A'}
            hint={`Receitas ${brlShort(data.revenue!)} − despesas ${brlShort(data.expenses!)}`} />
          <Stat label="Pedidos em aberto" value={openOrders} icon={<ClipboardList size={19} />} color="#1F4BFF"
            hint={data.lateOrders ? <span style={{ color: 'var(--danger)' }}>{data.lateOrders} com prazo vencido</span> : 'Nenhum com prazo vencido'} />
        </div>
      ) : (
        <div className="grid g-3" style={{ marginBottom: 18 }}>
          <Stat label="Pedidos em aberto" value={openOrders} icon={<ClipboardList size={19} />} color="#1F4BFF" hint={`${data.ordersMonth} pedidos neste mês`} />
          <Stat label="Prazo vencido" value={data.lateOrders} icon={<CalendarClock size={19} />} color="#F04438" />
          <Stat label="Prontos para entregar" value={data.ordersByStatus.PRONTO ?? 0} icon={<CheckCircle2 size={19} />} color="#12B76A" />
        </div>
      )}

      {fin && (
        <div className="grid g-4" style={{ marginBottom: 18 }}>
          <Stat label="A receber" value={brl(data.receivable!)} icon={<TrendingUp size={19} />} color="#00B8F0" hint="Restantes de pedidos e outras receitas" />
          <Stat label="A pagar" value={brl(data.payable!)} icon={<TrendingDown size={19} />} color="#EC1C8C" hint="Contas pendentes" />
          <Stat label="Despesas do mês" value={brl(data.expenses!)} icon={<ArrowDownRight size={19} />} color="#F79009" />
          <Stat label="Ticket médio" value={brl(data.ordersMonth ? Math.round(data.revenue! / data.ordersMonth) : 0)} icon={<Receipt size={19} />} color="#7A5AF8" hint={`${data.ordersMonth} pedidos neste mês`} />
        </div>
      )}

      <div className="grid g-main" style={{ marginBottom: 18 }}>
        {fin ? (
          <div className="card">
            <div className="card-head">
              <div><h3>Receitas e despesas</h3><small>Últimos 6 meses, valores pagos</small></div>
              <div className="legend"><span><i style={{ background: 'var(--series-revenue)' }} />Receitas</span><span><i style={{ background: 'var(--series-expense)' }} />Despesas</span></div>
            </div>
            {months.every((m) => !m.revenue && !m.expenses) ? (
              <div className="empty" style={{ height: 280, display: 'grid', placeContent: 'center' }}>Ainda não há receitas nem despesas pagas.<br />O gráfico aparece assim que o primeiro pagamento for registrado.</div>
            ) : (
            <div style={{ height: 280 }}>
              <ResponsiveContainer>
                <AreaChart data={months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--series-revenue)" stopOpacity={0.28} /><stop offset="100%" stopColor="var(--series-revenue)" stopOpacity={0} /></linearGradient>
                    <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--series-expense)" stopOpacity={0.16} /><stop offset="100%" stopColor="var(--series-expense)" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--grid)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: 'var(--muted)', fontSize: 12 }} tickFormatter={(v: number) => (v >= 100000 ? `${(v / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : brl(v))} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--muted)', strokeDasharray: '4 4' }} />
                  <Area type="monotone" dataKey="revenue" stroke="var(--series-revenue)" strokeWidth={2} fill="url(#gRev)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)' }} />
                  <Area type="monotone" dataKey="expenses" stroke="var(--series-expense)" strokeWidth={2} fill="url(#gExp)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            )}
          </div>
        ) : null}
        <div className="card" style={fin ? undefined : { gridColumn: '1 / -1' }}>
          <div className="card-head"><div><h3>Pedidos por etapa</h3><small>Em andamento agora</small></div></div>
          {STAGES.map((k) => (
            <div className="bar-row" key={k} title={`${STATUS_LABEL[k]}: ${data.ordersByStatus[k] ?? 0} pedidos`}>
              <span className="lbl">{STATUS_LABEL[k]}</span>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${((data.ordersByStatus[k] ?? 0) / maxStage) * 100}%` }} /></div>
              <span className="val num">{data.ordersByStatus[k] ?? 0}</span>
            </div>
          ))}
          {fin && (
            <>
              <div className="card-head" style={{ marginTop: 18 }}><div><h3>Recebido por forma</h3><small>Neste mês</small></div></div>
              {!(data.byMethod ?? []).length && <div className="muted" style={{ fontSize: 13.5, padding: '6px 0' }}>Nenhum pagamento recebido neste mês.</div>}
              {(data.byMethod ?? []).sort((a, b) => b.amountCents - a.amountCents).map((m) => (
                <div className="bar-row" key={m.method} title={`${METHOD_LABEL[m.method]}: ${brl(m.amountCents)}`}>
                  <span className="lbl">{METHOD_LABEL[m.method] ?? m.method}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(m.amountCents / methodTotal) * 100}%`, background: 'var(--cyan)' }} /></div>
                  <span className="val num">{Math.round((m.amountCents / methodTotal) * 100)}%</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {can('clientes:ver') && (
        <div className="grid g-2" style={{ marginBottom: 18, alignItems: 'start' }}>
          <RepurchaseCard />
          <OriginsCard />
        </div>
      )}

      {fin && (
        <div className="grid g-2">
          <div className="card">
            <div className="card-head"><div><h3>Melhores clientes</h3><small>Últimos 6 meses</small></div></div>
            {!data.topCustomers?.length && <div className="empty">Ainda sem clientes com pedidos pagos.</div>}
            {(data.topCustomers ?? []).map((c, i) => (
              <div className="list-row" key={c.name}>
                <span className="rank">{i + 1}</span>
                <div className="grow"><div className="cell-main">{c.name}</div><div className="cell-sub">{c.orders} pedidos</div></div>
                <b className="num">{brl(c.totalCents)}</b>
              </div>
            ))}
          </div>
          <div className="card">
            <div className="card-head"><div><h3>Próximos vencimentos</h3><small>Contas a receber e a pagar</small></div></div>
            {(data.upcoming ?? []).map((u) => {
              const late = new Date(u.dueDate) < new Date(new Date().toDateString());
              return (
                <div className="list-row" key={u.id}>
                  <span className="rank" style={u.kind === 'RECEITA' ? { background: 'rgba(0,184,240,.14)', color: '#0089b5' } : { background: 'rgba(236,28,140,.12)', color: '#c3126f' }}>
                    {u.kind === 'RECEITA' ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                  </span>
                  <div className="grow"><div className="cell-main">{u.description}</div><div className="cell-sub">{u.kind === 'RECEITA' ? 'Receber' : 'Pagar'} até {date(u.dueDate)}</div></div>
                  {late && <Badge tone="bad">Vencido</Badge>}
                  <b className="num">{brl(u.amountCents)}</b>
                </div>
              );
            })}
            {!data.upcoming?.length && <div className="empty">Nada pendente.</div>}
          </div>
        </div>
      )}
      {!fin && (
        <div className="alert info" style={{ marginTop: 18 }}><Lock size={14} style={{ verticalAlign: -2 }} /> Valores financeiros aparecem só para os perfis Financeiro e Administrador.</div>
      )}
    </>
  );
}
