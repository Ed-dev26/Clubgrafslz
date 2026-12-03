import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { IS_MOCK } from './mock/config';
import { MockBar } from './mock/MockBar';
import { NextPhase } from './mock/NextPhase';
import { AuthProvider, useAuth } from './lib/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { ChangePassword, Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Customers } from './pages/Customers';
import { Orders } from './pages/Orders';
import { Finance } from './pages/Finance';
import { Products } from './pages/Products';
import { Sales } from './pages/Sales';
import { Users } from './pages/Users';
import { Audit } from './pages/Audit';
import { SettingsPage } from './pages/Settings';
import { useEffect, useState, type ReactElement } from 'react';
import { ClientQuote } from './mock/ClientQuote';
import { ClientReceipt } from './mock/ClientReceipt';
import { ClientConfirm } from './mock/ClientConfirm';

// O protótipo usa # no endereço para funcionar como arquivo único.
const Router = IS_MOCK ? HashRouter : BrowserRouter;

function Guard({ perm, children }: { perm: string; children: ReactElement }) {
  const { can } = useAuth();
  if (!can(perm)) return <Navigate to="/" replace />;
  return IS_MOCK ? <NextPhase>{children}</NextPhase> : children;
}

function Routed() {
  const { me, loading } = useAuth();
  if (loading) return <Loading />;
  if (!me) return <Login />;
  if (me.mustChangePassword) return <ChangePassword forced />;
  return (
    <Routes>
      {/* Link do cliente (protótipo): não deixa o "*" abaixo trocar o endereço antes da página do cliente abrir. */}
      {IS_MOCK && <Route path="o/*" element={<Loading />} />}
      {IS_MOCK && <Route path="r/*" element={<Loading />} />}
      {IS_MOCK && <Route path="c/*" element={<Loading />} />}
      <Route element={<Layout />}>
        <Route index element={<ErrorBoundary><Dashboard /></ErrorBoundary>} />
        <Route path="clientes" element={<Guard perm="clientes:ver"><ErrorBoundary><Customers /></ErrorBoundary></Guard>} />
        <Route path="pedidos" element={<Guard perm="pedidos:ver"><ErrorBoundary><Orders /></ErrorBoundary></Guard>} />
        <Route path="vendas" element={<Guard perm="pedidos:editar"><ErrorBoundary><Sales /></ErrorBoundary></Guard>} />
        <Route path="produtos" element={<Guard perm="produtos:ver"><ErrorBoundary><Products /></ErrorBoundary></Guard>} />
        <Route path="financeiro" element={<Guard perm="financeiro:ver"><ErrorBoundary><Finance /></ErrorBoundary></Guard>} />
        <Route path="usuarios" element={<Guard perm="usuarios:gerenciar"><ErrorBoundary><Users /></ErrorBoundary></Guard>} />
        <Route path="auditoria" element={<Guard perm="auditoria:ver"><ErrorBoundary><Audit /></ErrorBoundary></Guard>} />
        <Route path="configuracoes" element={<Guard perm="sistema:backup"><ErrorBoundary><SettingsPage /></ErrorBoundary></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

/** Protótipo: #/o/<código> (orçamento) e #/r/<código> (recibo) são as páginas que o cliente abre pelo link (no sistema real ficam na nuvem). */
function useClientToken() {
  const read = () => {
    if (!IS_MOCK) return null;
    const m = /^#\/([orc])\/([\w-]{6,64})$/.exec(window.location.hash);
    return m ? { kind: m[1] as 'o' | 'r' | 'c', token: m[2]! } : null;
  };
  const [t, setT] = useState(read);
  useEffect(() => { const f = () => setT(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return t;
}

export default function App() {
  const clientToken = useClientToken();
  if (IS_MOCK && clientToken) {
    return <ErrorBoundary>{clientToken.kind === 'r' ? <ClientReceipt token={clientToken.token} /> : clientToken.kind === 'c' ? <ClientConfirm token={clientToken.token} /> : <ClientQuote token={clientToken.token} />}</ErrorBoundary>;
  }
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          {IS_MOCK && <MockBar />}
          <Routed />
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}
