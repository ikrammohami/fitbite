import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import useTelegramLinkWatcher from '../../hooks/useTelegramLinkWatcher';

const SLIDES = [
  '/images/slideshow/header2.png',
  '/images/slideshow/header9.jpg',
  '/images/slideshow/header10.png',
];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [slideIdx, setSlideIdx] = useState(0);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [registeredUid, setRegisteredUid] = useState('');
  const [telegramLinked, setTelegramLinked] = useState(false);

  // After sign-up, watch for the user tapping Start in the bot and save the link automatically.
  useTelegramLinkWatcher({
    uid: registeredUid,
    enabled: Boolean(registeredUid),
    name: form.name.trim(),
    onLinked: () => setTelegramLinked(true),
  });

  useEffect(() => {
    const t = setInterval(() => setSlideIdx(i => (i + 1) % SLIDES.length), 3000);
    return () => clearInterval(t);
  }, []);

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Please enter your full name.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters.');
    setLoading(true);
    try {
      const res = await register(form.name.trim(), form.email.trim(), form.password, 'client');
      try {
        const adminNotifs = JSON.parse(localStorage.getItem('fitbite_notifications_admin') || '[]');
        adminNotifs.unshift({
          id: `new_user_${Date.now()}`,
          title: 'New Account Registered',
          message: `${form.name.trim()} (client) just registered a new account.`,
          type: 'admin_user',
          read: false,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem('fitbite_notifications_admin', JSON.stringify(adminNotifs.slice(0, 30)));
      } catch {}
      const uid = res?.uid || res?.user?.uid || JSON.parse(localStorage.getItem('fitbite_mock_user') || 'null')?.uid;
      if (uid) {
        setRegisteredUid(uid);
      } else {
        // Never build a Telegram link with an unknown account ID; the Dashboard offers it later.
        navigate('/health-profile?onboarding=true', { replace: true });
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="bb-hero-section" aria-label="Register">
      <div className="bb-slide-bg" aria-hidden="true">
        {SLIDES.map((src, i) => (
          <img key={src} src={src} alt="" className={i === slideIdx ? 'bb-slide-active' : ''} />
        ))}
      </div>
      <div className="bb-hero-overlay" aria-hidden="true" />
      <div className="bb-hero-content">
        <span className="bb-hero-eyebrow">Personalised Nutrition &amp; Meal Planning</span>
        <h1 className="bb-hero-title">Join FitBite</h1>
        <p className="bb-hero-subtitle">Create an account and start your health journey today.</p>

        <div className="bb-profile-card" style={{ maxWidth: 420 }}>
          <div className="bb-profile-card-header">{registeredUid ? 'Connect Telegram' : 'Create Account'}</div>

          {registeredUid ? (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.15rem', color: '#A7F3D0', fontWeight: 700 }}>
                Account Created!
              </h2>
              <p style={{ fontSize: '0.9rem', color: 'rgba(255, 255, 255, 0.92)', marginBottom: '1.25rem', lineHeight: 1.55 }}>
                Connect your Telegram account now to receive daily meal plans, meal-time check-ins, and AI food logging.
              </p>
              {telegramLinked ? (
                <div
                  role="status"
                  style={{ padding: '0.7rem 1rem', borderRadius: '10px', background: 'rgba(22, 163, 74, 0.25)', border: '1px solid rgba(167, 243, 208, 0.5)', color: '#ECFDF5', fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.75rem' }}
                >
                  ✓ Telegram connected successfully
                </div>
              ) : (
                <>
                  <a
                    href={`https://t.me/FitBiteMealReminderBot?start=${registeredUid}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-full"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.6rem', color: '#FFFFFF' }}
                  >
                    Connect to Telegram Bot
                  </a>
                  <p style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.85)', margin: '0 0 0.85rem' }}>
                    Tap <b style={{ color: '#FFFFFF' }}>Start</b> in Telegram, then come back here. It links automatically.
                  </p>
                </>
              )}
              <button
                type="button"
                className="btn btn-full"
                style={{
                  background: 'rgba(255, 255, 255, 0.14)',
                  border: '1px solid rgba(255, 255, 255, 0.38)',
                  color: '#FFFFFF',
                  fontWeight: 600,
                }}
                onClick={() => navigate('/health-profile?onboarding=true', { replace: true })}
              >
                Continue to Health Profile →
              </button>
            </div>
          ) : (
            <>
          {error && <div className="bb-auth-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="bb-auth-field">
              <label htmlFor="reg-name" className="bb-auth-label">Full Name</label>
              <input id="reg-name" name="name" type="text" required autoComplete="name"
                className="bb-auth-input" placeholder="Ahmad bin Abdullah"
                value={form.name} onChange={handleChange} />
            </div>

            <div className="bb-auth-field">
              <label htmlFor="reg-email" className="bb-auth-label">Email</label>
              <input id="reg-email" name="email" type="email" required autoComplete="email"
                className="bb-auth-input" placeholder="you@example.com"
                value={form.email} onChange={handleChange} />
            </div>

            <div className="bb-auth-field">
              <label htmlFor="reg-password" className="bb-auth-label">Password</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="bb-auth-input"
                  placeholder="Min. 6 characters"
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

            <div className="bb-auth-field">
              <label htmlFor="reg-confirm" className="bb-auth-label">Confirm Password</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="reg-confirm"
                  name="confirm"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  className="bb-auth-input"
                  placeholder="Repeat password"
                  value={form.confirm}
                  onChange={handleChange}
                  style={{ paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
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
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  title={showConfirm ? 'Hide password' : 'Show password'}
                >
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" id="register-submit-btn" className="bb-auth-submit" disabled={loading}>
              {loading ? 'Creating account' : 'Create Account'}
            </button>
          </form>
            </>
          )}

          <p className="bb-auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </section>
  );
}

function friendlyError(code) {
  switch (code) {
    case 'auth/email-already-in-use': return 'An account with this email already exists.';
    case 'auth/invalid-email': return 'Invalid email address.';
    case 'auth/weak-password': return 'Password is too weak.';
    default: return 'Registration failed. Please try again.';
  }
}
