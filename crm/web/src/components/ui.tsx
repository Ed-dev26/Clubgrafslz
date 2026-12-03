import { useEffect, useRef, type ReactNode } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export function Badge({ tone = 'neutral', children, dot }: { tone?: 'good' | 'warn' | 'bad' | 'info' | 'neutral'; children: ReactNode; dot?: boolean }) {
  return <span className={`badge ${tone}`}>{dot && <span className="dot" />}{children}</span>;
}

export function Stat({ label, value, hint, icon, color }: { label: string; value: ReactNode; hint?: ReactNode; icon: ReactNode; color: string }) {
  return (
    <div className="card stat">
      <div className="top">
        <span>{label}</span>
        <span className="ico" style={{ background: color + '1F', color }}>{icon}</span>
      </div>
      <div className="value num">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function Loading() {
  return <div className="empty"><Loader2 className="spin" size={22} /> <div>Carregando...</div></div>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert error" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      <AlertTriangle size={18} /> <span style={{ flex: 1 }}>{message}</span>
      {onRetry && <button className="btn sm" onClick={onRetry}>Tentar de novo</button>}
    </div>
  );
}

const openModals: (() => void)[] = [];

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Tecla Esc fecha; o foco entra na janela e volta para onde estava ao fechar (teclado e leitor de tela).
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    // Com uma janela em cima da outra, o Esc fecha só a de cima.
    const me = () => close.current();
    openModals.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && openModals[openModals.length - 1] === me) me(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(me), 1);
      if (back && document.contains(back)) back.focus();
    };
  }, []);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="top-actions">{children}</div>
    </div>
  );
}
