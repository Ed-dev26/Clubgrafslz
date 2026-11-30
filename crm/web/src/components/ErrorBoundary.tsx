import { Component, type ReactNode } from 'react';
import { registrarErro } from '../lib/sentry';

/** Se uma tela quebrar, mostra uma mensagem em vez de deixar o sistema em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[CRM] erro de tela', error);
    registrarErro(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-screen">
        <div className="card">
          <h2>Ops, esta tela teve um problema</h2>
          <p className="muted">Seus dados estão salvos no servidor. Tente abrir a tela de novo. Se continuar, envie a mensagem abaixo ao suporte.</p>
          <p className="mono alert error">{this.state.error.message}</p>
          <button className="btn primary" onClick={() => { this.setState({ error: null }); window.location.assign('/'); }}>
            Voltar ao início
          </button>
        </div>
      </div>
    );
  }
}
