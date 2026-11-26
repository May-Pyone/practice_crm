import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';

const navigation = [
  { label: 'Dashboard', to: '/', icon: '⌂' },
  { label: 'Leads', to: '/leads', icon: '◎' },
  { label: 'Pipeline', to: '/opportunities', icon: '▤' },
  { label: 'Contacts', to: '/contacts', icon: '♙' },
  { label: 'Activities', to: '/activities', icon: '✓' },
  { label: 'Reports', to: '/reports', icon: '▥' },
  { label: 'Settings', to: '/settings', icon: '⚙' }
];

export function AppLayout() {
  const { sidebarOpen, toggleSidebar } = useUiStore();
  const { session, logout } = useAuthStore();
  const { pathname } = useLocation();
  const settingsNavigation = navigation[navigation.length - 1];
  const availableNavigation = session?.user.role === 'ADMIN'
    ? [...navigation.slice(0, -1), { label: 'Staff', to: '/staff', icon: '♟' }, settingsNavigation]
    : navigation;
  const pageTitle = pathname.startsWith('/leads/') ? 'Lead details'
    : pathname.startsWith('/opportunities/') ? 'Opportunity details'
      : pathname.startsWith('/contacts/') ? 'Contact details'
        : pathname.startsWith('/companies/') ? 'Company details'
          : availableNavigation.find((item) => item.to === pathname)?.label ?? 'Local CRM';

  return (
    <div className={sidebarOpen ? 'app-shell' : 'app-shell sidebar-collapsed'}>
      <aside className="sidebar">
        <div className="sidebar-brand-row"><div className="brand">Local CRM</div><button className="sidebar-toggle" type="button" onClick={toggleSidebar} aria-label={sidebarOpen ? 'Collapse navigation' : 'Expand navigation'} title={sidebarOpen ? 'Collapse navigation' : 'Expand navigation'}>{sidebarOpen ? '‹' : '›'}</button></div>
        <nav>
          {availableNavigation.map(({ label, to, icon }) => (
            <NavLink key={to} to={to} end={to === '/'} title={!sidebarOpen ? label : undefined}>
              <span className="nav-icon" aria-hidden="true">{icon}</span><span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <main>
        <header className="topbar">
          <span className="workspace">{pageTitle}</span>
          <div className="account"><span>{session?.user.name}</span><button type="button" className="link-button" onClick={logout}>Sign out</button></div>
        </header>
        <section className="page-content"><Outlet /></section>
      </main>
    </div>
  );
}
