import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, ClipboardList, LogOut, Menu, Moon, Package, X, ScrollText, Settings, Sun, Target, Users, UserCog, Wallet } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { CURRENT_PHASE, IS_MOCK, ROUTE_PHASE } from '../mock/config';

const phaseTag = (to: string) => {
  const ph = ROUTE_PHASE[to] ?? 1;
  return IS_MOCK && ph > CURRENT_PHASE ? <span className="phase-tag">Fase {ph}</span> : null;
};

const NAV = [
  { to: '/', label: 'Dashboard', icon: BarChart3, perm: 'dashboard:ver' },
  { to: '/clientes', label: 'Clientes', icon: Users, perm: 'clientes:ver' },
  { to: '/vendas', label: 'Vendas', icon: Target, perm: 'pedidos:editar' },
  { to: '/pedidos', label: 'Pedidos', icon: ClipboardList, perm: 'pedidos:ver' },
  { to: '/produtos', label: 'Produtos', icon: Package, perm: 'produtos:ver' },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet, perm: 'financeiro:ver' },
];
const ADMIN_NAV = [
  { to: '/usuarios', label: 'Usuários', icon: UserCog, perm: 'usuarios:gerenciar' },
  { to: '/auditoria', label: 'Auditoria', icon: ScrollText, perm: 'auditoria:ver' },
  { to: '/configuracoes', label: 'Backup e LGPD', icon: Settings, perm: 'sistema:backup' },
];

export function Layout() {
  const { me, logout, can } = useAuth();
  const { theme, toggle } = useTheme();
  const admin = ADMIN_NAV.filter((n) => can(n.perm));
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname]);
  const initials = (me?.name ?? '').split(' ').filter((p) => /^[A-Za-zÀ-ÿ]/.test(p)).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className={`shell${menuOpen ? ' menu-open' : ''}`}>
      {/* Barra de cima: só aparece em telas pequenas (celular, tablet, janela estreita). */}
      <header className="mobile-bar">
        <img src={`${import.meta.env.BASE_URL}logo-clubgraf.png`} className="brand-logo" alt="" />
        <b>ClubGraf</b>
        <button className="icon-btn" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-controls="menu-lateral" title={menuOpen ? 'Fechar menu' : 'Abrir menu'}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>
      {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden />}
      <aside className="sidebar" id="menu-lateral">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}logo-clubgraf.png`} className="brand-logo" alt="Logo ClubGraf" />
          <div>
            <b>ClubGraf</b>
            <small>CRM da gráfica</small>
          </div>
        </div>
        <div className="cmyk" aria-hidden><i style={{ background: '#00B8F0' }} /><i style={{ background: '#EC1C8C' }} /><i style={{ background: '#FFE100' }} /><i style={{ background: '#fff' }} /></div>
        {NAV.filter((n) => can(n.perm)).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <n.icon size={19} /> {n.label}{phaseTag(n.to)}
          </NavLink>
        ))}
        {admin.length > 0 && <div className="nav-section">Administração</div>}
        {admin.map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <n.icon size={19} /> {n.label}{phaseTag(n.to)}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          <div className="avatar">{initials}</div>
          <div className="who">
            <b>{me?.name}</b>
            <small>{me?.roleLabel}</small>
          </div>
          <button className="icon-btn" onClick={toggle} title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}>
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button className="icon-btn" onClick={logout} title="Sair"><LogOut size={17} /></button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
