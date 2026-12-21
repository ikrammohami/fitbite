import { Lock, LogIn, UserPlus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

/**
 * Modern, responsive message banner displayed to unauthenticated visitors
 * on pages requiring login (e.g. Recommendations & Meal Planner).
 *
 * @param {string} [title] - Optional custom title
 * @param {string} [message] - Specific message to display
 * @param {string} [featureName] - Name of the feature (e.g. 'personalized recommendations', 'meal planner')
 */
export default function LoginPromptBanner({
  title = 'Login Required',
  message = 'If you want to use this, please log in first.',
  featureName,
}) {
  const location = useLocation();

  return (
    <div
      className="login-prompt-banner"
      role="alert"
      style={{
        background: 'linear-gradient(135deg, #F0FDF4 0%, #FEFCE8 100%)',
        border: '1.5px solid #86EFAC',
        borderRadius: '14px',
        padding: '1.25rem 1.5rem',
        marginBottom: '2rem',
        boxShadow: '0 4px 16px rgba(45, 106, 79, 0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1.25rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative accent bar on left */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: '5px',
          background: 'linear-gradient(to bottom, #2D6A4F, #52B788)',
        }}
      />

      {/* Left content: Icon + Text */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 320px' }}>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: '#2D6A4F',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 2px 8px rgba(45, 106, 79, 0.25)',
          }}
        >
          <Lock size={22} />
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
            <span
              style={{
                fontFamily: 'var(--bb-font, var(--font-family))',
                fontSize: '1.05rem',
                fontWeight: 700,
                color: '#1B4332',
              }}
            >
              {title}
            </span>
            {featureName && (
              <span
                style={{
                  background: '#DCFCE7',
                  color: '#166534',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '0.15rem 0.55rem',
                  borderRadius: '999px',
                  border: '1px solid #BBF7D0',
                }}
              >
                {featureName}
              </span>
            )}
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.92rem',
              color: '#374151',
              lineHeight: 1.45,
              fontWeight: 500,
            }}
          >
            {message}
          </p>
        </div>
      </div>

      {/* Right actions: Login & Register buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <Link
          to="/login"
          state={{ from: location }}
          id="banner-login-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: '#2D6A4F',
            color: '#FFFFFF',
            textDecoration: 'none',
            fontWeight: 600,
            fontSize: '0.9rem',
            padding: '0.6rem 1.2rem',
            borderRadius: '8px',
            transition: 'background 0.2s ease, transform 0.15s ease',
            boxShadow: '0 2px 6px rgba(45, 106, 79, 0.2)',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#1B4332'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#2D6A4F'; }}
        >
          <LogIn size={16} />
          <span>Log In</span>
        </Link>

        <Link
          to="/register"
          state={{ from: location }}
          id="banner-register-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: '#FFFFFF',
            color: '#2D6A4F',
            border: '1.5px solid #2D6A4F',
            textDecoration: 'none',
            fontWeight: 600,
            fontSize: '0.9rem',
            padding: '0.55rem 1.1rem',
            borderRadius: '8px',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#F0FDF4'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
        >
          <UserPlus size={16} />
          <span>Register</span>
        </Link>
      </div>
    </div>
  );
}
