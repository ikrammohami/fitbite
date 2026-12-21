import { useState } from 'react';
import {
  Apple,
  BarChart2,
  BookOpen,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Menu,
  X,
  Home,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const CLIENT_NAV = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/health-profile', icon: ClipboardList, label: 'Health Profile' },
  { to: '/food-database', icon: Apple, label: 'Food Database' },
  { to: '/recommendations', icon: Sparkles, label: 'Recommendations' },
  { to: '/meal-plan', icon: Utensils, label: 'Meal Planner' },
  { to: '/dietary-log', icon: BookOpen, label: 'Dietary Log' },
];

const NUTRITIONIST_NAV = [
  { to: '/nutritionist', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/foods', icon: Apple, label: 'Food Database' },
  { to: '/nutritionist?tab=requests', icon: ClipboardList, label: 'Meal Plan Requests' },
];

const ADMIN_NAV = [
  { to: '/admin', icon: Users, label: 'User Management' },
  { to: '/admin/reports', icon: BarChart2, label: 'Reports & Analytics' },
];

function navForRole(role) {
  if (role === 'nutritionist') return NUTRITIONIST_NAV;
  if (role === 'admin') return ADMIN_NAV;
  return CLIENT_NAV;
}

export default function Sidebar() {
  const { userProfile, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('fitbite_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fitbite_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }
  const role = userProfile?.role || 'client';
  const navItems = navForRole(role);

  const initials = (userProfile?.name || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  async function handleLogout(e) {
    e?.stopPropagation?.();
    navigate('/', { replace: true });
    await logout();
  }

  return (
    <>
      {/* Mobile Header Bar */}
      <div className="mobile-sidebar-bar">
        <button
          type="button"
          className="mobile-sidebar-toggle"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#1B4332' }}>
          <ChefHat size={18} color="#1B4332" />
          <span>FitBite</span>
        </div>
      </div>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`sidebar${mobileOpen ? ' open' : ''}${collapsed ? ' collapsed' : ''}`}>
      {/* Logo & Collapse Button */}
      <div className="sidebar-logo">
        <div className="sidebar-logo-brand" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0 }}>
          <div className="sidebar-logo-icon">
            <ChefHat size={18} color="#1B4332" />
          </div>
          <span className="sidebar-logo-text">FitBite</span>
        </div>
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={toggleCollapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
        <button
          type="button"
          className="sidebar-mobile-close-btn"
          onClick={() => setMobileOpen(false)}
          title="Close menu"
          aria-label="Close navigation menu"
        >
          <X size={16} />
        </button>
      </div>

      {/* Nav */}
      <nav className="sidebar-nav">
        <span className="sidebar-section-label">Menu</span>
        {navItems.map(({ to, icon: Icon, label }) => {
          const [targetPath, targetSearch] = to.split('?');
          const isItemActive = targetSearch
            ? location.pathname === targetPath && location.search === `?${targetSearch}`
            : location.pathname === targetPath && (!location.search || location.search === '?tab=overview');
          return (
          <NavLink
            key={to}
            to={to}
            title={collapsed ? label : undefined}
            className={() => `nav-link${isItemActive ? ' active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            <Icon size={16} className="nav-link-icon" />
            <span className="nav-link-label">{label}</span>
          </NavLink>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="sidebar-footer">
        <div className="user-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'default' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', overflow: 'hidden' }}>
            <div className="avatar">{initials}</div>
            <div className="user-card-info" style={{ overflow: 'hidden' }}>
              <div className="user-card-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {userProfile?.name || 'User'}
              </div>
              <div className="user-card-role" style={{ textTransform: 'capitalize' }}>{role}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={handleLogout}
            title="Log out"
            style={{ padding: '0.25rem', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', minWidth: 'auto', background: 'none', border: 'none' }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
    </>
  );
}
