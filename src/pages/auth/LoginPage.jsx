import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

const SLIDES = [
  '/images/slideshow/header2.png',
  '/images/slideshow/header9.jpg',
  '/images/slideshow/header10.png',
];

export default function LoginPage() {
  const { login, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [slideIdx, setSlideIdx] = useState(0);
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setSlideIdx(i => (i + 1) % SLIDES.length), 3000);
    return () => clearInterval(t);
  }, []);

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    const trimmedEmail = resetEmail.trim();
    if (!trimmedEmail) return;
    setResetLoading(true);
    setResetStatus('');
    try {
      await resetPassword(trimmedEmail);
      setResetStatus('success');
    } catch (err) {
      setResetStatus('error');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(form.email.trim(), form.password);
      const userRole = res?.profile?.role || 'client';
      if (userRole === 'admin') {
        navigate('/admin');
      } else if (userRole === 'nutritionist') {
        navigate('/nutritionist');
      } else {
        const from = location.state?.from?.pathname || '/';
        navigate(from);
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickLogin(email, password) {
    setForm({ email, password });
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password);
      const userRole = res?.profile?.role || (email.toLowerCase().includes('admin') ? 'admin' : email.toLowerCase().includes('nutritionist') ? 'nutritionist' : 'client');
      if (userRole === 'admin') {
        navigate('/admin');
      } else if (userRole === 'nutritionist') {
        navigate('/nutritionist');
      } else {
        const from = location.state?.from?.pathname || '/';
        navigate(from);
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="bb-hero-section" aria-label="Login">
      <div className="bb-slide-bg" aria-hidden="true">
        {SLIDES.map((src, i) => (
          <img key={src} src={src} alt="" className={i === slideIdx ? 'bb-slide-active' : ''} />
        ))}
      </div>
      <div className="bb-hero-overlay" aria-hidden="true" />
      <div className="bb-hero-content">
        <span className="bb-hero-eyebrow">Personalised Nutrition &amp; Meal Planning</span>
        <h1 className="bb-hero-title">Welcome to FitBite</h1>
        <p className="bb-hero-subtitle">Sign in to track your meals and reach your health goals.</p>

        <div className="bb-profile-card" style={{ maxWidth: 420 }}>
          <div className="bb-profile-card-header">Sign In</div>

          {error && <div className="bb-auth-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="bb-auth-field">
              <label htmlFor="login-email" className="bb-auth-label">Email</label>
              <input
                id="login-email" name="email" type="email" autoComplete="email" required
                className="bb-auth-input" placeholder="you@example.com"
                value={form.email} onChange={handleChange}
              />
            </div>
            <div className="bb-auth-field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="login-password" className="bb-auth-label">Password</label>
                <button
                  type="button"
                  onClick={() => { setResetEmail(form.email); setResetStatus(''); setShowForgotModal(true); }}
                  style={{ background: 'none', border: 'none', color: 'var(--color-primary, #059669)', fontSize: '0.8rem', cursor: 'pointer', padding: 0 }}
                >
                  Forgot password?
                </button>
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="bb-auth-input"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  style={{ paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '0.75rem',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#6B7280',
                  }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button type="submit" id="login-submit-btn" className="bb-auth-submit" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
          <p className="bb-auth-switch" style={{ marginTop: '0.9rem' }}>
            Don't have an account? <Link to="/register">Create one</Link>
          </p>
        </div>

        {/* Forgot Password Modal */}
        {showForgotModal && (
          <div className="modal-overlay" onClick={() => setShowForgotModal(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
              <div className="modal-header">
                <span className="modal-title">Reset Your Password</span>
                <button className="btn btn-ghost btn-icon" onClick={() => setShowForgotModal(false)} aria-label="Close">
                  &times;
                </button>
              </div>
              <div className="modal-body">
                {resetStatus === 'success' ? (
                  <div style={{ color: '#059669', background: '#ECFDF5', padding: '1rem', borderRadius: 8, fontSize: '0.9rem' }}>
                    Password reset instructions have been sent to <strong>{resetEmail}</strong>. Please check your inbox!
                  </div>
                ) : (
                  <form onSubmit={handleResetPassword}>
                    <p style={{ fontSize: '0.88rem', color: '#4B5563', marginBottom: '1rem' }}>
                      Enter your account email and we'll send you instructions to reset your password.
                    </p>
                    <div className="form-group">
                      <label className="form-label" htmlFor="reset-email-input">Email Address</label>
                      <input
                        id="reset-email-input"
                        type="email"
                        required
                        className="form-input"
                        placeholder="you@example.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                    </div>
                    {resetStatus === 'error' && (
                      <div style={{ color: '#DC2626', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                        Failed to send reset email. Please ensure the email is correct.
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setShowForgotModal(false)}>Cancel</button>
                      <button type="submit" className="btn btn-primary" disabled={resetLoading}>
                        {resetLoading ? 'Sending…' : 'Send Reset Link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function friendlyError(code) {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
