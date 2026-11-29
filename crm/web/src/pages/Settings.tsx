import { CheckCircle2, AlertCircle, HardDrive, Cloud, ShieldCheck, FileText } from 'lucide-react';
import { useApi } from '../lib/useApi';
import { dateTime } from '../lib/format';
import { Badge, ErrorBox, PageHead } from '../components/ui';

interface B { last: { at: string; ok: boolean; file?: string; sizeBytes?: number; copied?: boolean; error?: string } | null; verify: { at: string; ok: boolean } | null }

export function SettingsPage() {
  const { data, error, reload } = useApi<B>('/api/system/backup');
  const last = data?.last;
  const age = last ? (Date.now() - new Date(last.at).getTime()) / 3600000 : null;
  const ok = !!last?.ok && age !== null && age < 30;
  return (
    <>
      <PageHead title="Backup e LGPD" subtitle="Cópias de segurança automáticas e os cuidados com dados dos clientes." />
      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="grid g-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="card-head"><h3>Último backup</h3>{ok ? <Badge tone="good"><CheckCircle2 size={14} /> Em dia</Badge> : <Badge tone="bad"><AlertCircle size={14} /> Atenção</Badge>}</div>
          <div className="stat"><div className="value num">{last ? dateTime(last.at) : 'Nunca'}</div>
            <div className="hint">{last?.file ?? ''} {last?.sizeBytes ? `· ${(last.sizeBytes / 1e6).toFixed(1).replace('.', ',')} MB` : ''}</div></div>
          <div className="list-row"><HardDrive size={18} /><span className="grow">Cópia no PC servidor e no HD externo</span><Badge tone="good">Criptografado</Badge></div>
          <div className="list-row"><Cloud size={18} /><span className="grow">Cópia na pasta do Google Drive</span><Badge tone="info">Diário às 22h</Badge></div>
          <p className="cell-sub">Guardamos 30 cópias diárias e 12 mensais. Para restaurar, siga o guia "Restaurar backup" (pasta crm/docs).</p>
        </div>
        <div className="card">
          <div className="card-head"><h3>Proteções ativas</h3><ShieldCheck size={18} color="var(--success)" /></div>
          {[
            'Senhas guardadas com Argon2id (nunca em texto)',
            'Bloqueio de 15 min após 5 senhas erradas',
            'Sessão expira após 30 min parado ou 8 h',
            'CPF/CNPJ e telefone criptografados (AES-256)',
            'Lançamentos financeiros não podem ser apagados',
            'Auditoria imutável, protegida no banco',
          ].map((t) => <div className="list-row" key={t}><CheckCircle2 size={16} color="var(--success)" /><span className="grow">{t}</span></div>)}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><h3>LGPD na prática</h3><FileText size={18} /></div>
        <div className="grid g-3">
          <div><b>Coletar só o necessário</b><p className="cell-sub">Nome, contato e documento para o pedido e o recibo. Nada além disso.</p></div>
          <div><b>Pedido do cliente</b><p className="cell-sub">Em Clientes, abra o cadastro e use "Exportar dados" ou "Anonimizar". Fica registrado na auditoria.</p></div>
          <div><b>Promoções só com autorização</b><p className="cell-sub">Marque o consentimento no cadastro. Sem ele, não envie marketing pelo WhatsApp.</p></div>
        </div>
      </div>
    </>
  );
}
