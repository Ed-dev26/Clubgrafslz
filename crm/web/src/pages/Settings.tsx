import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle, CheckCircle2, Cloud, Copy, DatabaseBackup, FileText, HardDrive, Inbox, Loader2, Monitor, RotateCcw, ShieldCheck, UserX, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { date, dateTime } from '../lib/format';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';

interface Run { id: string; at: string; ok: boolean; manual: boolean; by: string | null; sizeBytes: number | null; seconds: number | null; copies: { pc: boolean; hd: boolean; nuvem: boolean }; error: string | null }
interface Backup {
  status: 'ok' | 'atrasado' | 'falhou' | 'nunca'; last: Run | null; lastOk: Run | null; nextAt: string; history: Run[];
  verify: { at: string; ok: boolean; file: string; minutes: number; erro?: string; counts: { clientes: number; pedidos: number; lancamentos: number; auditoria: number } } | null;
  disk: { freeBytes: number; totalBytes: number } | null; keep: { daily: number; monthly: number }; configured?: { hd: boolean; nuvem: boolean };
}
interface Req {
  id: string; protocolo: string; customerId: string | null; titular: string; tipo: string; canal: string; detalhes: string; abertoEm: string; prazo: string;
  status: 'ABERTO' | 'CONCLUIDO'; resposta: string | null; concluidoEm: string | null; por: string; concluidoPor: string | null; anonimizado: boolean;
}
interface Resumo { clientes: number; comConsentimento: number; anonimizados: number; inativos: number; abertos: number; vencendo: number; atrasados: number }
interface Old { id: string; name: string; city: string; lastOrderAt: string; orders: number }

const TIPO: Record<string, { label: string; help: string }> = {
  ACESSO: { label: 'Ver os próprios dados', help: 'Em Clientes, abra o cadastro e use "Exportar dados". Entregue o arquivo ao cliente.' },
  CORRECAO: { label: 'Corrigir dados', help: 'Em Clientes, abra o cadastro e corrija. A mudança fica na auditoria.' },
  EXCLUSAO: { label: 'Apagar os dados', help: 'O cadastro é anonimizado. Pedidos e lançamentos ficam (exigência fiscal), mas sem nome nem contato.' },
  REVOGAR_CONSENTIMENTO: { label: 'Parar de receber ofertas', help: 'Ao concluir, o cliente sai da lista de ofertas na hora.' },
  INFORMACAO: { label: 'Saber como usamos os dados', help: 'Envie o aviso de privacidade (fim desta página) pelo canal que o cliente usou.' },
};
const CANAL: Record<string, string> = { WHATSAPP: 'WhatsApp', BALCAO: 'Balcão', EMAIL: 'E-mail', TELEFONE: 'Telefone' };
const mb = (b: number | null) => (b === null ? '-' : b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${(b / 1e6).toFixed(1).replace('.', ',')} MB`);
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
const ago = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3600000;
  if (h < 1) return 'agora há pouco';
  if (h < 24) return `há ${Math.floor(h)} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};

export function SettingsPage() {
  const [tab, setTab] = useState<'backup' | 'lgpd'>(() => (location.hash.includes('lgpd') ? 'lgpd' : 'backup'));
  return (
    <>
      <PageHead title="Backup e LGPD" subtitle="Cópias de segurança automáticas e os pedidos dos clientes sobre os dados deles." />
      <div className="tabs" role="group" aria-label="Assunto" style={{ marginBottom: 16 }}>
        <button aria-pressed={tab === 'backup'} className={tab === 'backup' ? 'on' : ''} onClick={() => setTab('backup')}>Backup</button>
        <button aria-pressed={tab === 'lgpd'} className={tab === 'lgpd' ? 'on' : ''} onClick={() => setTab('lgpd')}>LGPD</button>
      </div>
      {tab === 'backup' ? <BackupTab /> : <LgpdTab />}
    </>
  );
}

// ---------------------------------------------------------------- Backup

function BackupTab() {
  const { data, error, loading, reload } = useApi<Backup>('/api/system/backup');
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [restore, setRestore] = useState(false);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data) return null;
  const { status, lastOk, last } = data;
  const used = data.disk ? 1 - data.disk.freeBytes / data.disk.totalBytes : 0;
  const lowDisk = !!data.disk && data.disk.freeBytes < 10e9;
  const conf = data.configured ?? { hd: true, nuvem: true };
  const hdMissing = conf.hd && !!lastOk && !lastOk.copies.hd;

  // Cada mensagem só é montada para a situação atual (num sistema novo ainda não existe "último backup").
  const head = {
    ok: () => ({ tone: 'good', icon: <CheckCircle2 size={26} />, title: 'Backup em dia', text: `Último backup ${ago(lastOk!.at)}, às ${dateTime(lastOk!.at).split(', ')[1]}. Testado: abre certinho.` }),
    atrasado: () => ({ tone: 'bad', icon: <AlertCircle size={26} />, title: `Backup atrasado: o último foi ${ago(lastOk?.at ?? '')}`, text: 'O PC servidor pode ter ficado desligado às 22h. Faça um backup agora.' }),
    falhou: () => ({ tone: 'bad', icon: <AlertCircle size={26} />, title: 'O último backup falhou', text: last?.error ?? 'Veja o motivo no histórico abaixo.' }),
    nunca: () => ({ tone: 'bad', icon: <AlertCircle size={26} />, title: 'Nenhum backup foi feito ainda', text: 'Faça o primeiro agora. Depois, ele roda sozinho todo dia às 22h.' }),
  }[status]();

  return (
    <>
      {notice && <div className={`alert ${notice.ok ? 'ok' : 'error'}`} role={notice.ok ? 'status' : 'alert'} style={{ marginBottom: 14 }}>{notice.text}</div>}
      <div className={`card backup-head ${head.tone}`}>
        <div className="bh-icon">{head.icon}</div>
        <div className="grow">
          <h2>{head.title}</h2>
          <p>{head.text}</p>
          {status === 'falhou' && lastOk && <p className="cell-sub">Último backup bom: {dateTime(lastOk.at)}.</p>}
          <p className="cell-sub">Próximo automático: {dateTime(data.nextAt)}.</p>
        </div>
        <div className="bh-actions">
          <button className="btn primary" onClick={() => { setNotice(null); setRunning(true); }}><DatabaseBackup size={16} /> Fazer backup agora</button>
          <button className="btn" onClick={() => setRestore(true)}><RotateCcw size={16} /> Como restaurar</button>
        </div>
      </div>

      {(hdMissing || lowDisk) && (
        <div className="alert error" role="alert" style={{ marginTop: 14 }}>
          {hdMissing && <div><b>O HD externo não recebeu a última cópia.</b> Confira se ele está ligado no PC servidor. Sem ele, se o PC queimar, sobra só a cópia do Google Drive.</div>}
          {lowDisk && <div style={{ marginTop: hdMissing ? 6 : 0 }}><b>Pouco espaço no PC servidor ({mb(data.disk!.freeBytes)} livres).</b> Libere espaço ou o próximo backup pode falhar.</div>}
        </div>
      )}

      <div className="grid g-3 backup-where" style={{ margin: '14px 0' }}>
        <Where icon={<Monitor size={18} />} title="PC servidor" ok={!!lastOk?.copies.pc} text={`Guarda ${data.keep.daily} cópias diárias e ${data.keep.monthly} mensais.`} />
        <Where icon={<HardDrive size={18} />} title="HD externo" ok={!!lastOk?.copies.hd} text={!conf.hd ? 'Não configurado. Peça ao suporte para ligar a cópia no HD externo.' : lastOk?.copies.hd ? 'Recebeu a última cópia.' : 'Não recebeu a última cópia.'} />
        <Where icon={<Cloud size={18} />} title="Google Drive" ok={!!lastOk?.copies.nuvem} text={!conf.nuvem ? 'Não configurado. Sem ele, um incêndio ou roubo leva todas as cópias.' : lastOk?.copies.nuvem ? 'Cópia fora da gráfica (incêndio, roubo).' : 'Não recebeu a última cópia.'} />
      </div>

      <div className="grid g-2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-head"><h3>Teste de restauração</h3>{data.verify?.ok ? <Badge tone="good">Passou</Badge> : data.verify ? <Badge tone="bad">Falhou</Badge> : <Badge>Ainda não feito</Badge>}</div>
          {data.verify ? (
            <p style={{ margin: 0 }}>
              {data.verify.ok ? <>Toda semana o sistema abre um backup num banco separado e confere se está tudo lá. No último teste ({dateTime(data.verify.at)}), voltaram{' '}
              <b className="num">{data.verify.counts.clientes.toLocaleString('pt-BR')}</b> clientes, <b className="num">{data.verify.counts.pedidos.toLocaleString('pt-BR')}</b> pedidos e{' '}
              <b className="num">{data.verify.counts.lancamentos.toLocaleString('pt-BR')}</b> lançamentos, em {data.verify.minutes} min.</> : <>Teste de {dateTime(data.verify.at)}, arquivo {data.verify.file}.</>}
            </p>
          ) : null}
          {data.verify && !data.verify.ok && <p className="field-error" style={{ margin: '8px 0 0' }}>O backup testado não abriu: {data.verify.erro ?? 'motivo desconhecido'}. Faça um backup agora e chame o suporte.</p>}
          {!data.verify && <p className="muted" style={{ margin: 0 }}>O primeiro teste acontece no domingo depois do primeiro backup.</p>}
        </div>
        <div className="card">
          <div className="card-head"><h3>Espaço no PC servidor</h3><span className="num">{data.disk ? `${mb(data.disk.freeBytes)} livres` : 'Não consegui medir'}</span></div>
          <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)} aria-label="Espaço usado no disco">
            <span style={{ width: `${Math.round(used * 100)}%` }} className={lowDisk ? 'bad' : ''} />
          </div>
          <p className="cell-sub" style={{ marginBottom: 0 }}>{lastOk ? `Cada backup ocupa cerca de ${mb(lastOk.sizeBytes)}. ` : ''}Os antigos são apagados sozinhos.</p>
        </div>
      </div>

      <div className="card" style={{ padding: 8 }}>
        <div className="card-head" style={{ padding: '8px 8px 0' }}><h3>Últimos backups</h3></div>
        {!data.history.length ? <div className="empty">Nenhum backup ainda.</div> : (
          <div className="table-wrap">
            <table className="table backup-table">
              <thead><tr><th>Quando</th><th>Resultado</th><th>Tamanho</th><th>Cópias</th></tr></thead>
              <tbody>
                {withGaps(data.history).map((r) => r.gap ? (
                  <tr key={r.id} className="gap-row">
                    <td className="num col-when">{date(r.at)}, 22:00</td>
                    <td className="col-res"><Badge tone="warn">Não aconteceu</Badge><div className="cell-sub wrap">O PC servidor devia estar desligado às 22h.</div></td>
                    <td className="num col-size">-</td>
                    <td className="col-copies" />
                  </tr>
                ) : (
                  <tr key={r.id}>
                    <td className="num col-when">{dateTime(r.at)}{r.manual && <div className="cell-sub">Feito à mão{r.by ? ` por ${r.by}` : ''}</div>}</td>
                    <td className="col-res">{r.ok ? <Badge tone="good">Ok</Badge> : <><Badge tone="bad">Falhou</Badge><div className="cell-sub wrap">{r.error}</div></>}</td>
                    <td className="num col-size">{mb(r.sizeBytes)}</td>
                    <td className="col-copies">
                      <span className="copies">
                        <CopyMark ok={r.copies.pc} label="PC servidor" icon={<Monitor size={14} />} />
                        <CopyMark ok={r.copies.hd} label="HD externo" icon={<HardDrive size={14} />} />
                        <CopyMark ok={r.copies.nuvem} label="Google Drive" icon={<Cloud size={14} />} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {running && <RunBackup onClose={() => setRunning(false)} onDone={(r) => {
        setRunning(false);
        setNotice({ ok: true, text: r.copies.hd ? `Backup feito: ${mb(r.sizeBytes)}, testado e copiado para o HD externo e o Google Drive.` : `Backup feito e testado (${mb(r.sizeBytes)}), mas o HD externo não recebeu a cópia. Confira se ele está ligado.` });
        reload();
      }} />}
      {restore && <RestoreGuide onClose={() => setRestore(false)} />}
    </>
  );
}

/** Dias em que o backup automático das 22h nem começou (PC desligado): aparecem no histórico para ninguém achar que está tudo certo. */
function withGaps(history: Run[]): (Run & { gap?: boolean })[] {
  const out: (Run & { gap?: boolean })[] = [];
  const day = (iso: string) => new Date(iso).toLocaleDateString('sv-SE');
  const auto = (r: Run) => !r.manual;
  const sorted = history.filter(auto);
  // Começa pela última noite que já passou.
  const c = new Date(); c.setHours(22, 0, 0, 0); if (c.getTime() > Date.now()) c.setDate(c.getDate() - 1);
  const oldest = sorted.length ? day(sorted[sorted.length - 1]!.at) : day(c.toISOString());
  const have = new Set(sorted.map((r) => day(r.at)));
  const gaps: Run[] = [];
  for (let d = new Date(c); day(d.toISOString()) > oldest; d.setDate(d.getDate() - 1)) {
    const k = day(d.toISOString());
    if (!have.has(k)) gaps.push({ id: `gap-${k}`, at: new Date(d).toISOString(), ok: false, manual: false, by: null, sizeBytes: null, seconds: null, copies: { pc: false, hd: false, nuvem: false }, error: null });
  }
  out.push(...history, ...gaps.map((g) => ({ ...g, gap: true })));
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

function Where({ icon, title, ok, text }: { icon: ReactNode; title: string; ok: boolean; text: string }) {
  return (
    <div className={`card where ${ok ? '' : 'bad'}`}>
      <div className="where-top">{icon}<b>{title}</b>{ok ? <CheckCircle2 size={16} className="yes" aria-label="ok" /> : <AlertCircle size={16} className="no-bad" aria-label="faltando" />}</div>
      <p className="cell-sub" style={{ margin: 0 }}>{text}</p>
    </div>
  );
}
const CopyMark = ({ ok, label, icon }: { ok: boolean; label: string; icon: ReactNode }) => (
  <span className={`copy-mark ${ok ? 'ok' : 'miss'}`} title={`${label}: ${ok ? 'copiado' : 'não copiado'}`} aria-label={`${label}: ${ok ? 'copiado' : 'não copiado'}`}>{icon}</span>
);

const STEPS = ['Copiando o banco de dados', 'Trancando com senha (criptografia)', 'Testando se o backup abre', 'Copiando para o HD externo e o Google Drive'];

function RunBackup({ onClose, onDone }: { onClose: () => void; onDone: (r: Run) => void }) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true); setError(null); setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 650);
    try { onDone(await api<Run>('/api/system/backup', { method: 'POST' })); } catch (e) { setError((e as Error).message); setBusy(false); } finally { clearInterval(t); }
  }
  return (
    <Modal title="Fazer backup agora" onClose={busy ? () => {} : onClose}>
      <div className="form">
        {!busy && !error && <p style={{ margin: 0 }}>Leva menos de um minuto. Dá para continuar usando o CRM normalmente enquanto isso.</p>}
        {(busy || error) && (
          <ol className="steps" aria-live="polite">
            {STEPS.map((s, i) => (
              <li key={s} className={error ? (i === step ? 'bad' : i < step ? 'done' : '') : i < step ? 'done' : i === step ? 'now' : ''}>
                {i < step ? <CheckCircle2 size={16} /> : i === step && !error ? <Loader2 size={16} className="spin" /> : i === step ? <X size={16} /> : <span className="dot" />}
                {s}
              </li>
            ))}
          </ol>
        )}
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          {!busy && <button className="btn" onClick={onClose}>Voltar</button>}
          <button className="btn primary" onClick={start} disabled={busy}>{busy ? 'Fazendo backup...' : error ? 'Tentar de novo' : 'Começar'}</button>
        </div>
      </div>
    </Modal>
  );
}

function RestoreGuide({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Como restaurar um backup" onClose={onClose}>
      <div className="form">
        <div className="alert error" role="note">Restaurar <b>troca todos os dados atuais</b> pelos do backup. Só faça se perder dados (PC queimou, banco estragou). Na dúvida, chame o suporte.</div>
        <p style={{ margin: 0 }}>Por segurança, isso é feito <b>no próprio PC servidor</b>, por um administrador, e não pela tela do CRM:</p>
        <ol className="guide">
          <li>No PC servidor, abra a pasta <b>C:\ClubGrafCRM</b>.</li>
          <li>Clique com o botão direito em <b>Restaurar backup</b> e escolha <b>Executar como administrador</b>.</li>
          <li>Escolha o número do backup do dia (o nome tem a data, ex.: <span className="mono">crm_2026-11-29_220000.cgbk</span>) e digite <b>RESTAURAR</b> para confirmar.</li>
          <li>Se o backup veio de outro PC, digite a senha do backup (está no arquivo .env guardado no pendrive na instalação).</li>
          <li>Antes de trocar, o sistema faz sozinho um backup de como está agora. Se algo der errado, dá para voltar.</li>
          <li>Quando aparecer "Restauração concluída", abra o CRM de novo nos outros PCs.</li>
        </ol>
        <p className="cell-sub" style={{ margin: 0 }}>Se o PC servidor queimou: instale o CRM num PC novo e restaure o arquivo do HD externo ou do Google Drive.</p>
        <div className="actions"><button className="btn primary" onClick={onClose}>Entendi</button></div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- LGPD

function LgpdTab() {
  const resumo = useApi<Resumo>('/api/lgpd/resumo');
  const reqs = useApi<Req[]>('/api/lgpd/pedidos');
  const old = useApi<Old[]>('/api/lgpd/inativos');
  const [newReq, setNewReq] = useState(false);
  const [closing, setClosing] = useState<Req | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const reloadAll = () => { resumo.reload(); reqs.reload(); old.reload(); };
  const r = resumo.data;
  const open = reqs.data?.filter((x) => x.status === 'ABERTO') ?? [];
  const done = reqs.data?.filter((x) => x.status === 'CONCLUIDO') ?? [];
  const err = resumo.error ?? reqs.error ?? old.error;

  if (err) return <ErrorBox message={err} onRetry={reloadAll} />;
  return (
    <>
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 14 }}>{notice}</div>}
      {r && (
        <div className="user-stats lgpd-stats">
          <span><b>{r.clientes.toLocaleString('pt-BR')}</b> clientes</span>
          <span><b>{r.comConsentimento.toLocaleString('pt-BR')}</b> aceitam ofertas</span>
          <span><b>{r.anonimizados.toLocaleString('pt-BR')}</b> anonimizados</span>
          <span className={r.atrasados ? 'bad' : r.vencendo ? 'warn' : ''}><b>{r.abertos}</b> {r.abertos === 1 ? 'pedido aberto' : 'pedidos abertos'}{r.atrasados ? ` (${r.atrasados} fora do prazo)` : r.vencendo ? ` (${r.vencendo} vencendo)` : ''}</span>
        </div>
      )}

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <div><h3>Pedidos dos clientes</h3><p className="cell-sub" style={{ margin: '2px 0 0' }}>Quando um cliente pedir para ver, corrigir ou apagar os dados dele. A lei dá até 15 dias para responder.</p></div>
          <button className="btn primary sm" onClick={() => { setNotice(null); setNewReq(true); }}><Inbox size={15} /> Registrar pedido</button>
        </div>
        {reqs.loading && !reqs.data ? <Loading /> : !open.length ? <div className="empty">Nenhum pedido aberto. 👍</div> : (
          <div className="req-list">{open.map((x) => <ReqCard key={x.id} r={x} onClose={() => { setNotice(null); setClosing(x); }} />)}</div>
        )}
        {done.length > 0 && (
          <>
            <button className="link-btn" style={{ marginTop: 10 }} onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>{showDone ? 'Esconder concluídos' : `Ver concluídos (${done.length})`}</button>
            {showDone && <div className="req-list" style={{ marginTop: 8 }}>{done.map((x) => <ReqCard key={x.id} r={x} />)}</div>}
          </>
        )}
      </div>

      <OldCustomers list={old.data} onDone={(n) => { setNotice(`${n} ${n === 1 ? 'cliente anonimizado' : 'clientes anonimizados'}. Pedidos e lançamentos continuam, sem nome nem contato.`); reloadAll(); }} />

      <div className="grid g-2" style={{ marginTop: 14 }}>
        <Encarregado />
        <div className="card">
          <div className="card-head"><h3>Proteções ativas</h3><ShieldCheck size={18} color="var(--success)" /></div>
          {[
            'Senhas guardadas com Argon2id (nunca em texto)',
            'CPF/CNPJ e telefone trancados com criptografia (AES-256)',
            'Produção não vê dados pessoais nem valores',
            'Toda consulta aos dados completos fica na auditoria',
            'Cliente anonimizado nunca volta a aparecer, nem na auditoria',
            'Backup trancado com senha',
          ].map((t) => <div className="list-row" key={t}><CheckCircle2 size={16} color="var(--success)" /><span className="grow">{t}</span></div>)}
        </div>
      </div>

      {newReq && <NewRequest onClose={() => setNewReq(false)} onSaved={(p) => { setNewReq(false); setNotice(`Pedido ${p} registrado. Prazo: 15 dias.`); reloadAll(); }} />}
      {closing && <CloseRequest r={closing} onClose={() => setClosing(null)} onSaved={(msg) => { setClosing(null); setNotice(msg); reloadAll(); }} />}
    </>
  );
}

function ReqCard({ r, onClose }: { r: Req; onClose?: () => void }) {
  const left = daysLeft(r.prazo);
  const due = r.status === 'CONCLUIDO' ? <Badge tone="good">Concluído {date(r.concluidoEm)}</Badge>
    : left < 0 ? <Badge tone="bad" dot>Fora do prazo há {-left} {-left === 1 ? 'dia' : 'dias'}</Badge>
    : left === 0 ? <Badge tone="bad" dot>Vence hoje</Badge>
    : left <= 3 ? <Badge tone="warn" dot>Faltam {left} {left === 1 ? 'dia' : 'dias'}</Badge>
    : <Badge>Faltam {left} dias</Badge>;
  return (
    <div className={`req ${r.status === 'CONCLUIDO' ? 'done' : ''}`}>
      <div className="req-top">
        <b>{TIPO[r.tipo]?.label ?? r.tipo}</b>
        {due}
      </div>
      <div className="req-who">{r.titular} <span className="cell-sub">· {CANAL[r.canal]} · {date(r.abertoEm)} · {r.protocolo}</span></div>
      <p className="req-text">{r.detalhes}</p>
      {r.resposta && <p className="req-text cell-sub"><b>Resposta:</b> {r.resposta}{r.anonimizado ? ' (cadastro anonimizado)' : ''} · {r.concluidoPor}</p>}
      {onClose && (
        <div className="req-actions">
          <span className="cell-sub">{TIPO[r.tipo]?.help}</span>
          <button className="btn sm primary" onClick={onClose}><CheckCircle2 size={14} /> Concluir</button>
        </div>
      )}
    </div>
  );
}

function NewRequest({ onClose, onSaved }: { onClose: () => void; onSaved: (protocolo: string) => void }) {
  const customers = useApi<{ rows: { id: string; name: string }[] }>('/api/customers?lista=1');
  const [f, setF] = useState({ tipo: '', canal: 'WHATSAPP', detalhes: '' });
  const [cq, setCq] = useState('');
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [notCustomer, setNotCustomer] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const matches = useMemo(() => (cq.trim().length < 2 || customer ? [] : (customers.data?.rows ?? []).filter((c) => norm(c.name).includes(norm(cq.trim()))).slice(0, 6)), [cq, customer, customers.data]);
  const problems: Record<string, string> = {};
  if (!customer && !(notCustomer && cq.trim().length >= 2)) problems.titular = notCustomer ? 'Escreva o nome de quem pediu.' : 'Escolha o cliente na lista (ou marque que não é cliente).';
  if (!f.tipo) problems.tipo = 'Escolha o que o cliente pediu.';
  if (f.detalhes.trim().length < 5) problems.detalhes = 'Conte em poucas palavras o que foi pedido.';
  const show = (k: string) => (touched ? problems[k] : undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    const first = Object.keys(problems)[0];
    if (first) { document.getElementById(`lgpd-${first}`)?.focus(); return; }
    setBusy(true); setError(null);
    try {
      const r = await api<Req>('/api/lgpd/pedidos', { method: 'POST', body: { ...f, customerId: customer?.id ?? null, titular: customer?.name ?? cq.trim() } });
      onSaved(r.protocolo);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <Modal title="Registrar pedido do cliente" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="lgpd-titular">Quem pediu</label>
          {customer ? (
            <div className="chosen"><b>{customer.name}</b><button type="button" className="icon-btn" onClick={() => { setCustomer(null); setCq(''); }} aria-label="Trocar cliente"><X size={16} /></button></div>
          ) : (
            <>
              <input id="lgpd-titular" className="input" placeholder={notCustomer ? 'Nome de quem pediu' : 'Digite o nome do cliente'} value={cq} onChange={(e) => setCq(e.target.value)} autoComplete="off" aria-invalid={!!show('titular')} />
              {!notCustomer && matches.length > 0 && (
                <div className="pick-list" role="listbox" aria-label="Clientes encontrados">
                  {matches.map((c) => <button type="button" role="option" aria-selected={false} key={c.id} onClick={() => setCustomer(c)}>{c.name}</button>)}
                </div>
              )}
              <label className="check"><input type="checkbox" checked={notCustomer} onChange={(e) => setNotCustomer(e.target.checked)} /> Não é cliente cadastrado</label>
            </>
          )}
          {show('titular') && <small className="field-error">{show('titular')}</small>}
        </div>
        <div className="field">
          <label htmlFor="lgpd-tipo">O que pediu</label>
          <select id="lgpd-tipo" className="input" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })} aria-invalid={!!show('tipo')}>
            <option value="">Escolha...</option>
            {Object.entries(TIPO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {show('tipo') ? <small className="field-error">{show('tipo')}</small> : f.tipo && <small className="cell-sub">{TIPO[f.tipo]!.help}</small>}
        </div>
        <div className="field">
          <label htmlFor="lgpd-canal">Por onde chegou</label>
          <select id="lgpd-canal" className="input" value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}>
            {Object.entries(CANAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="lgpd-detalhes">Detalhes</label>
          <textarea id="lgpd-detalhes" className="input" rows={3} maxLength={500} value={f.detalhes} onChange={(e) => setF({ ...f, detalhes: e.target.value })} aria-invalid={!!show('detalhes')} placeholder="Ex.: pediu pelo WhatsApp para apagar o cadastro." />
          {show('detalhes') && <small className="field-error">{show('detalhes')}</small>}
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : 'Registrar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CloseRequest({ r, onClose, onSaved }: { r: Req; onClose: () => void; onSaved: (msg: string) => void }) {
  const canAnon = r.tipo === 'EXCLUSAO' && !!r.customerId;
  const [resposta, setResposta] = useState('');
  const [anonimizar, setAnonimizar] = useState(canAnon);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bad = resposta.trim().length < 10;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (bad) { document.getElementById('lgpd-resposta')?.focus(); return; }
    setBusy(true); setError(null);
    try {
      await api(`/api/lgpd/pedidos/${r.id}/concluir`, { method: 'POST', body: { resposta: resposta.trim(), anonimizar: canAnon && anonimizar } });
      onSaved(canAnon && anonimizar ? `Pedido ${r.protocolo} concluído e cadastro de ${r.titular} anonimizado.` : `Pedido ${r.protocolo} concluído.`);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <Modal title="Concluir pedido" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <p style={{ margin: 0 }}><b>{TIPO[r.tipo]?.label}</b> · {r.titular}<br /><span className="cell-sub">{r.detalhes}</span></p>
        {canAnon && (
          <label className="check anon-check">
            <input type="checkbox" checked={anonimizar} onChange={(e) => setAnonimizar(e.target.checked)} />
            <span><b>Anonimizar o cadastro agora</b><br /><span className="cell-sub">Nome, CPF, telefone, e-mail e cidade são apagados para sempre. Pedidos e lançamentos ficam, sem dados pessoais (exigência fiscal).</span></span>
          </label>
        )}
        <div className="field">
          <label htmlFor="lgpd-resposta">O que foi feito e como o cliente foi avisado</label>
          <textarea id="lgpd-resposta" className="input" rows={3} maxLength={500} value={resposta} onChange={(e) => setResposta(e.target.value)} aria-invalid={touched && bad} placeholder="Ex.: cadastro anonimizado, cliente avisado pelo WhatsApp em 02/12." />
          {touched && bad && <small className="field-error">Escreva o que foi feito (mínimo 10 letras).</small>}
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Voltar</button>
          <button className={`btn primary ${canAnon && anonimizar ? 'danger' : ''}`} disabled={busy}>{busy ? 'Salvando...' : canAnon && anonimizar ? 'Anonimizar e concluir' : 'Concluir'}</button>
        </div>
      </form>
    </Modal>
  );
}

function OldCustomers({ list, onDone }: { list: Old[] | null; onDone: (n: number) => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setSel((s) => new Set([...s].filter((id) => list?.some((c) => c.id === id)))); }, [list]);
  if (!list) return null;
  const all = list.length > 0 && sel.size === list.length;
  async function go() {
    setBusy(true); setError(null);
    try {
      const r = await api<{ anonimizados: number }>('/api/lgpd/inativos/anonimizar', { method: 'POST', body: { ids: [...sel] } });
      setConfirm(false); setSel(new Set()); setBusy(false); onDone(r.anonimizados);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <div className="card" style={{ padding: 8 }}>
      <div className="card-head" style={{ padding: '8px 8px 0' }}>
        <div><h3>Clientes sem pedido há mais de 5 anos</h3><p className="cell-sub" style={{ margin: '2px 0 0' }}>Depois de 5 anos (prazo fiscal), não há motivo para guardar nome e contato. Anonimize para cumprir a LGPD.</p></div>
        {list.length > 0 && <button className="btn sm danger" disabled={!sel.size} onClick={() => setConfirm(true)}><UserX size={14} /> Anonimizar {sel.size ? `(${sel.size})` : ''}</button>}
      </div>
      {!list.length ? <div className="empty">Nenhum cliente parado há mais de 5 anos.</div> : (
        <div className="table-wrap">
          <table className="table old-table">
            <thead><tr>
              <th style={{ width: 40 }}><input type="checkbox" aria-label="Escolher todos" checked={all} onChange={() => setSel(all ? new Set() : new Set(list.map((c) => c.id)))} /></th>
              <th>Cliente</th><th>Cidade</th><th>Último pedido</th><th className="right">Pedidos</th>
            </tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td><input type="checkbox" aria-label={`Escolher ${c.name}`} checked={sel.has(c.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} /></td>
                  <td className="col-name">{c.name}</td>
                  <td className="col-city muted">{c.city}</td>
                  <td className="num col-last">{date(c.lastOrderAt)}</td>
                  <td className="num right col-n">{c.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {confirm && (
        <Modal title="Anonimizar clientes" onClose={() => setConfirm(false)}>
          <div className="form">
            <p style={{ margin: 0 }}>Os dados pessoais de <b>{sel.size} {sel.size === 1 ? 'cliente' : 'clientes'}</b> serão apagados para sempre (nome, CPF, telefone, e-mail e cidade). <b>Não dá para desfazer.</b></p>
            <p className="cell-sub" style={{ margin: 0 }}>Pedidos e lançamentos continuam nos relatórios, com o nome "Cliente anonimizado".</p>
            {error && <div className="alert error" role="alert">{error}</div>}
            <div className="actions">
              <button className="btn" onClick={() => setConfirm(false)}>Voltar</button>
              <button className="btn primary danger" onClick={go} disabled={busy}>{busy ? 'Aguarde...' : 'Anonimizar para sempre'}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Encarregado() {
  const { data, reload } = useApi<{ nome: string; contato: string }>('/api/lgpd/encarregado');
  const [f, setF] = useState<{ nome: string; contato: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (data) setF(data); }, [data]);
  const contato = data?.contato || '(contato)';
  const aviso = `Aviso de privacidade da ClubGraf: usamos seu nome, telefone e, quando precisa, CPF/CNPJ só para fazer seu pedido, emitir recibo e falar com você sobre ele. Promoções só se você autorizar. Seus dados ficam guardados com segurança e não são vendidos nem passados para ninguém. Orçamentos e recibos enviados por link ficam 30 dias num armazenamento seguro na internet (com o CPF mascarado) e depois são apagados. Para ver, corrigir ou apagar seus dados, fale com ${data?.nome ?? 'a gráfica'}: ${contato}.`;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    setMsg(null);
    try { await api('/api/lgpd/encarregado', { method: 'PUT', body: f }); setMsg({ ok: true, text: 'Salvo.' }); reload(); } catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
  }
  async function copy() { try { await navigator.clipboard.writeText(aviso); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } }
  return (
    <div className="card">
      <div className="card-head"><h3>Responsável pelos dados</h3><FileText size={18} /></div>
      {f && (
        <form className="form" onSubmit={save} noValidate style={{ gap: 10 }}>
          <div className="field"><label htmlFor="enc-nome">Nome (encarregado)</label><input id="enc-nome" className="input" value={f.nome} maxLength={100} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
          <div className="field"><label htmlFor="enc-contato">E-mail ou WhatsApp para o cliente falar</label><input id="enc-contato" className="input" value={f.contato} maxLength={120} onChange={(e) => setF({ ...f, contato: e.target.value })} /></div>
          {msg && <div className={`alert ${msg.ok ? 'ok' : 'error'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
          <button className="btn sm" style={{ justifySelf: 'start' }}>Salvar</button>
        </form>
      )}
      <div className="aviso">
        <div className="cell-sub" style={{ marginBottom: 4 }}>Aviso para mandar ao cliente ou deixar no balcão:</div>
        <p>{aviso}</p>
        <button className="btn sm" onClick={copy}><Copy size={14} /> {copied ? 'Copiado' : 'Copiar aviso'}</button>
      </div>
    </div>
  );
}
