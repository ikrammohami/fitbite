import { ChefHat, LogIn, LogOut, LayoutDashboard, UserPlus, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Navbar() {
  const { currentUser, userProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  async function handleLogout() {
    navigate('/', { replace: true });
    await logout();
  }

  return (
    <header className="landing-header">
      <div className="landing-container landing-navbar">
        {/* Brand Logo */}
        <Link to="/" className="landing-brand">
          <div className="landing-brand-icon">
            <ChefHat size={22} color="#1B4332" />
          </div>
          <span className="landing-brand-text">FitBite</span>
        </Link>

        {/* Mobile menu toggle button */}
        <button
          className="mobile-toggle-btn"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        {/* Desktop Nav Links */}
        <nav className={`landing-nav-links ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <a href="/#" className="nav-item-link" onClick={() => setMobileMenuOpen(false)}>Home</a>
          <a href="/#how-it-works" className="nav-item-link" onClick={() => setMobileMenuOpen(false)}>How It Works</a>
          <a href="/#menu" className="nav-item-link" onClick={() => setMobileMenuOpen(false)}>Menu</a>
          <a href="/#about" className="nav-item-link" onClick={() => setMobileMenuOpen(false)}>About Us</a>

          <div className="landing-nav-actions">
            {currentUser ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link
                  to="/dashboard"
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <LayoutDashboard size={15} />
                  <span>My Dashboard</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLogout}
                  title="Log out"
                  style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.2)' }}
                >
                  <LogOut size={14} style={{ marginRight: 4 }} />
                  Logout
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Link
                  to="/login"
                  className="btn btn-ghost btn-sm"
                  style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.25)', textDecoration: 'none' }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <LogIn size={14} style={{ marginRight: 4 }} />
                  Login
                </Link>
                <Link
                  to="/register"
                  className="btn btn-accent btn-sm"
                  style={{ textDecoration: 'none', background: 'var(--color-accent)', color: '#1B4332', fontWeight: 600 }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <UserPlus size={14} style={{ marginRight: 4 }} />
                  Register
                </Link>
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
