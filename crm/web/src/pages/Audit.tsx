import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApi } from '../lib/useApi';
import { ACTION_LABEL, dateTime } from '../lib/format';
import { Badge, ErrorBox, Loading, PageHead } from '../components/ui';

interface Row { id: string; at: string; userName: string | null; action: string; entity: string; entityId: string | null; ip: string | null }
const ENTITIES = [['', 'Tudo'], ['user', 'Acessos e usuários'], ['customer', 'Clientes'], ['order', 'Pedidos'], ['financial_entry', 'Financeiro']];

export function Audit() {
  const [entidade, setEntidade] = useState('');
  const { data, error, loading, reload } = useApi<{ total: number; rows: Row[] }>(`/api/audit?entidade=${entidade}`);
  const tone = (a: string) => (a.includes('falhou') || a.includes('bloqueado') ? 'bad' : a.startsWith('lgpd') || a.includes('estorn') || a.includes('cancel') ? 'warn' : 'neutral');
  return (
    <>
      <PageHead title="Auditoria" subtitle="Tudo o que acontece no sistema fica registrado. Ninguém consegue editar nem apagar este histórico.">
        <Badge tone="good"><ShieldCheck size={14} /> Registro protegido</Badge>
      </PageHead>
      <div className="tabs" style={{ marginBottom: 14 }}>
        {ENTITIES.map(([v, l]) => <button key={v} className={entidade === v ? 'on' : ''} onClick={() => setEntidade(v!)}>{l}</button>)}
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="card" style={{ padding: 8 }}>
        {loading && !data ? <Loading /> : (
          <table className="table">
            <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Registro</th><th>Computador (IP)</th></tr></thead>
            <tbody>
              {data?.rows.map((r) => (
                <tr key={r.id}>
                  <td className="num">{dateTime(r.at)}</td>
                  <td>{r.userName ?? <span className="muted">Não identificado</span>}</td>
                  <td><Badge tone={tone(r.action)}>{ACTION_LABEL[r.action] ?? r.action}</Badge></td>
                  <td className="mono muted">{r.entity}{r.entityId ? ` · ${r.entityId.slice(0, 8)}` : ''}</td>
                  <td className="mono muted">{r.ip ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
