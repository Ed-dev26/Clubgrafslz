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
import { Users } from './pages/Users';
import { Audit } from './pages/Audit';
import { SettingsPage } from './pages/Settings';
import type { ReactElement } from 'react';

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
      <Route element={<Layout />}>
        <Route index element={<ErrorBoundary><Dashboard /></ErrorBoundary>} />
        <Route path="clientes" element={<Guard perm="clientes:ver"><ErrorBoundary><Customers /></ErrorBoundary></Guard>} />
        <Route path="pedidos" element={<Guard perm="pedidos:ver"><ErrorBoundary><Orders /></ErrorBoundary></Guard>} />
        <Route path="financeiro" element={<Guard perm="financeiro:ver"><ErrorBoundary><Finance /></ErrorBoundary></Guard>} />
        <Route path="usuarios" element={<Guard perm="usuarios:gerenciar"><ErrorBoundary><Users /></ErrorBoundary></Guard>} />
        <Route path="auditoria" element={<Guard perm="auditoria:ver"><ErrorBoundary><Audit /></ErrorBoundary></Guard>} />
        <Route path="configuracoes" element={<Guard perm="sistema:backup"><ErrorBoundary><SettingsPage /></ErrorBoundary></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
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
