import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import NotificationBell from './NotificationBell';
import useTelegramLinkWatcher from '../hooks/useTelegramLinkWatcher';

/**
 * BiteBalance Top Navbar
 * Shared between Dashboard and About Us pages.
 */
export default function BBNavbar({ onLogout: customLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    function onScroll() {
      if (window.innerWidth > 768 || mobileOpen) {
        setNavHidden(false);
        lastY = window.scrollY;
        return;
      }
      const currentY = window.scrollY;
      if (currentY > lastY && currentY > 60) {
        setNavHidden(true);
      } else if (currentY < lastY || currentY <= 60) {
        setNavHidden(false);
      }
      lastY = currentY;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mobileOpen]);
  const [foodDropdownOpen, setFoodDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const closeTimerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, userProfile, logout } = useAuth();

  // Clients: pick up a Telegram link confirmed in the bot, on any page that shows this navbar.
  useTelegramLinkWatcher({
    uid: currentUser?.uid,
    enabled: Boolean(currentUser) && (userProfile?.role || 'client') === 'client',
    name: userProfile?.name,
  });

  function handleDropdownEnter() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setFoodDropdownOpen(true);
  }

  function handleDropdownLeave() {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setFoodDropdownOpen(false);
    }, 280);
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setFoodDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  async function handleLogout() {
    navigate('/', { replace: true });
    if (customLogout) {
      await customLogout();
    } else {
      await logout();
    }
  }

  const isHomeActive = location.pathname === '/' || location.pathname === '/dashboard';

  return (
    <nav className={`bb-navbar${navHidden ? ' nav-hidden' : ''}`} role="navigation" aria-label="Main navigation">
      <div className="bb-navbar-inner">
        {/* Mobile toggle (top-left before logo) */}
        <button
          id="bb-nav-toggle"
          className="bb-navbar-toggle"
          aria-label="Toggle navigation"
          onClick={() => setMobileOpen(v => !v)}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        {/* Brand */}
        <Link to="/" className="bb-navbar-brand">
          <img src="/images/bb-logo.png" alt="FitBite logo" />
        </Link>

        {/* Nav links */}
        <ul className={`bb-navbar-links${mobileOpen ? ' mobile-open' : ''}`}>
          <li>
            <Link
              to="/"
              className={`bb-nav-link${isHomeActive ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              Home
            </Link>
          </li>
          <li>
            <a
              href="/#bb-about"
              className="bb-nav-link"
              onClick={() => setMobileOpen(false)}
            >
              About Us
            </a>
          </li>
          {/* Grouped: Foods & Recommendations Dropdown */}
          <li
            ref={dropdownRef}
            className="bb-nav-dropdown-wrapper"
            onMouseEnter={() => { if (!mobileOpen) handleDropdownEnter(); }}
            onMouseLeave={() => { if (!mobileOpen) handleDropdownLeave(); }}
          >
            <button
              type="button"
              className={`bb-nav-link bb-nav-dropdown-trigger${location.pathname === '/food-database' || location.pathname === '/recommendations' ? ' active' : ''}`}
              onClick={() => setFoodDropdownOpen((v) => !v)}
              aria-expanded={foodDropdownOpen}
              style={{
                fontFamily: 'var(--bb-font)',
                fontSize: '1rem',
                fontWeight: 600,
                lineHeight: 1.25,
              }}
            >
              <span>Foods &amp; Recommendations</span>
              <ChevronDown
                size={12}
                style={{
                  transition: 'transform 0.2s',
                  transform: foodDropdownOpen ? 'rotate(180deg)' : 'none',
                }}
              />
            </button>

            {foodDropdownOpen && (
              <div className="bb-nav-dropdown-menu">
                <Link
                  to="/food-database"
                  className={`bb-dropdown-item${location.pathname === '/food-database' ? ' active' : ''}`}
                  onClick={() => {
                    setFoodDropdownOpen(false);
                    setMobileOpen(false);
                  }}
                >
                  <div>
                    <div className="bb-dropdown-item-title">Food Database</div>
                    <div className="bb-dropdown-item-desc">Browse calorie targets &amp; ingredients</div>
                  </div>
                </Link>
                <Link
                  to="/recommendations"
                  className={`bb-dropdown-item${location.pathname === '/recommendations' ? ' active' : ''}`}
                  onClick={() => {
                    setFoodDropdownOpen(false);
                    setMobileOpen(false);
                  }}
                >
                  <div>
                    <div className="bb-dropdown-item-title">Recommendations</div>
                    <div className="bb-dropdown-item-desc">Personalized diet tailored to your health</div>
                  </div>
                </Link>
              </div>
            )}
          </li>
          <li>
            <Link
              to="/meal-plan"
              className={`bb-nav-link${location.pathname === '/meal-plan' ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              Meal Planner
            </Link>
          </li>
          <li>
            <Link
              to="/dietary-log"
              className={`bb-nav-link${location.pathname === '/dietary-log' ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              Food Log
            </Link>
          </li>
          <li>
            <Link
              to="/health-profile"
              className={`bb-nav-link${location.pathname === '/health-profile' ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              Profile
            </Link>
          </li>
        </ul>

        {/* Right actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
          {currentUser ? (
            <>
              {userProfile?.role === 'nutritionist' && (
                <Link to="/nutritionist" className="bb-nav-link" style={{ fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}>
                  Nutritionist View
                </Link>
              )}
              {userProfile?.role === 'admin' && (
                <Link to="/admin" className="bb-nav-link" style={{ fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}>
                  Admin View
                </Link>
              )}
              <NotificationBell />
              <button id="bb-logout-btn" className="bb-logout-btn" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Link
                to="/login"
                id="bb-login-btn"
                style={{
                  background: '#556B2F',
                  color: '#fff',
                  textDecoration: 'none',
                  padding: '0.35rem 0.85rem',
                  borderRadius: '4px',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                }}
              >
                Login
              </Link>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
