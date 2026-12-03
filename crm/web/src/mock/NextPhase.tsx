import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Construction } from 'lucide-react';
import { CURRENT_PHASE, ROUTE_PHASE } from './config';

const NAMES: Record<number, string> = { 2: 'Clientes', 3: 'Pedidos', 4: 'Financeiro', 5: 'Usuários e auditoria', 6: 'Backup e LGPD' };

/** No protótipo, telas de fases futuras mostram um aviso em vez da tela. */
export function NextPhase({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const phase = ROUTE_PHASE[pathname] ?? 1;
  if (phase <= CURRENT_PHASE) return <>{children}</>;
  return (
    <div className="empty card" style={{ maxWidth: 520, margin: '60px auto' }}>
      <Construction size={36} color="var(--warning)" />
      <h2 style={{ margin: '12px 0 6px' }}>Fase {phase}: {NAMES[phase]}</h2>
      <p>Esta tela entra no protótipo da fase {phase}, depois que você aprovar a fase {CURRENT_PHASE}.</p>
    </div>
  );
}
