import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { BookOpen, Apple, Calendar, TrendingUp, PlusCircle, CheckCircle, Database } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { getBMICategory } from '../../utils/recommendationEngine';
import { getWeeklyAdherenceScore, getTodayMYT } from '../../utils/mealSchedule';
import { TELEGRAM_LINKED_EVENT } from '../../utils/telegramLink';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { formatShortDate, getWeekBoundsMYT, isWeeklyReassessmentDue } from '../../utils/weeklyMealPlanService';
import WeeklyReassessmentModal from '../../components/WeeklyReassessmentModal';
import BBNavbar from '../../components/BBNavbar';

/* Slideshow images (served from /public/images/) */
const SLIDES = [
  '/images/slideshow/header2.png',
  '/images/slideshow/header9.jpg',
  '/images/slideshow/header10.png',
];

function today() {
  return getTodayMYT();
}

function bmiClass(category) {
  const map = {
    Underweight: 'bb-bmi-underweight',
    Normal: 'bb-bmi-normal',
    Overweight: 'bb-bmi-overweight',
    Obese: 'bb-bmi-obese',
  };
  return map[category] || '';
}



/** Full-screen hero section with crossfade slideshow */
function BBHero({ userProfile, healthProfile, todayLogs, totalCalories, totalProtein, totalFoodsCount, currentUser }) {
  const [slideIdx, setSlideIdx] = useState(0);

  // Auto-advance slides every 3 seconds
  useEffect(() => {
    const t = setInterval(() => setSlideIdx(i => (i + 1) % SLIDES.length), 3000);
    return () => clearInterval(t);
  }, []);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  const firstName = userProfile?.name?.split(' ')[0] || userProfile?.username || (currentUser ? 'there' : null);
  const calorieTarget = healthProfile?.dailyCalorieTarget || 2000;
  const calorieProgress = Math.min(100, Math.round((totalCalories / calorieTarget) * 100));

  const bmi = healthProfile?.bmi ?? null;
  const bmiCat = bmi ? getBMICategory(bmi) : null;

  const calcBMI = healthProfile
    ? (() => {
      const { weight, height } = healthProfile;
      if (weight && height) return (weight / ((height / 100) ** 2)).toFixed(1);
      return null;
    })()
    : null;

  const displayBMI = bmi ?? calcBMI;
  const displayBMICat = bmiCat ?? (displayBMI ? getBMICategory(parseFloat(displayBMI)) : null);

  return (
    <section className="bb-hero-section" id="section_1" aria-label="Dashboard hero">
      {/* Slideshow backgrounds */}
      <div className="bb-slide-bg" aria-hidden="true">
        {SLIDES.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            className={i === slideIdx ? 'bb-slide-active' : ''}
          />
        ))}
      </div>

      {/* Overlay */}
      <div className="bb-hero-overlay" aria-hidden="true" />

      {/* Content */}
      <div className="bb-hero-content">
        <span className="bb-hero-eyebrow">Personalized Nutrition & Meal Planning</span>
        <h1 className="bb-hero-title">
          {currentUser ? `${greeting}, ${firstName}!` : 'Welcome to FitBite!'}
        </h1>
        <p className="bb-hero-subtitle">
          Track your meals, receive verified recommendations, and achieve your health goals.
        </p>

        {/* Profile alert */}
        {currentUser && !healthProfile && (
          <div className="bb-alert-strip" role="alert">
            <TrendingUp size={16} aria-hidden="true" />
            <span>
              You haven&apos;t set up your health profile yet.{' '}
              <Link to="/health-profile">Set it up now →</Link>
            </span>
          </div>
        )}
        {!currentUser && (
          <div className="bb-alert-strip" role="alert">
            <TrendingUp size={16} aria-hidden="true" />
            <span>
              Sign in or create an account for personalized nutrition goals and daily tracking.{' '}
              <Link to="/register">Get started →</Link>
            </span>
          </div>
        )}

        {/* Profile summary card */}
        <div className="bb-profile-card" id="dashboard">
          <div className="bb-profile-card-header">{currentUser ? 'Profile Summary' : 'Health Overview'}</div>

          <div className="bb-profile-row">
            <span className="bb-profile-label">Weight</span>
            <span className="bb-profile-value">{healthProfile?.weight ? `${healthProfile.weight} kg` : (currentUser ? 'N/A' : 'Set your goal')}</span>
          </div>
          <div className="bb-profile-row">
            <span className="bb-profile-label">Height</span>
            <span className="bb-profile-value">{healthProfile?.height ? `${healthProfile.height} cm` : (currentUser ? 'N/A' : 'Personalized')}</span>
          </div>
          <div className="bb-profile-row">
            <span className="bb-profile-label">Gender</span>
            <span className="bb-profile-value" style={{ textTransform: 'capitalize' }}>
              {healthProfile?.gender ?? (currentUser ? 'N/A' : 'Custom')}
            </span>
          </div>
          <div className="bb-profile-row">
            <span className="bb-profile-label">BMI</span>
            <span className="bb-profile-value">
              {displayBMI
                ? (
                  <>
                    {displayBMI}{' '}
                    {displayBMICat && (
                      <span className={`bb-bmi-badge ${bmiClass(displayBMICat)}`}>
                        {displayBMICat}
                      </span>
                    )}
                  </>
                )
                : (currentUser ? 'N/A' : 'Auto-calculated')}
            </span>
          </div>

          <Link to={currentUser ? "/health-profile" : "/register"} className="bb-profile-edit-btn" id="bb-edit-profile-btn">
            {currentUser ? 'Edit Profile' : 'Start Your Profile'}
          </Link>
        </div>

        {/* Nutrition stat pills */}
        <div className="bb-stats-strip" aria-label="Today's nutrition stats">
          <div className="bb-stat-pill">
            <div className="bb-stat-pill-label">{currentUser ? 'Calories Today' : 'Daily Target'}</div>
            <div className="bb-stat-pill-value">
              {currentUser ? Math.round(totalCalories) : 2000}
              <span className="bb-stat-pill-unit">kcal</span>
            </div>
            {currentUser && (
              <div className="bb-calorie-bar-track">
                <div className="bb-calorie-bar-fill" style={{ width: `${calorieProgress}%` }} />
              </div>
            )}
          </div>
          <div className="bb-stat-pill">
            <div className="bb-stat-pill-label">{currentUser ? 'Protein' : 'Protein Target'}</div>
            <div className="bb-stat-pill-value">
              {currentUser ? totalProtein.toFixed(1) : '60'}
              <span className="bb-stat-pill-unit">g</span>
            </div>
          </div>
          <div className="bb-stat-pill">
            <div className="bb-stat-pill-label">{currentUser ? 'Meals Logged' : 'Meal Planner'}</div>
            <div className="bb-stat-pill-value">
              {currentUser ? (() => {
                try {
                  const plan = JSON.parse(localStorage.getItem(`fitbite_autoPlan_${currentUser.uid}`) || 'null');
                  const dayName = new Date(`${getTodayMYT()}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
                  const dayPlan = plan?.days?.find((d) => d.day === dayName);
                  if (dayPlan?.meals) {
                    const slots = ['breakfast', 'lunch', 'dinner', 'snack'];
                    const loggedSlots = slots.filter((s) => todayLogs.some((l) => l.mealType?.toLowerCase() === s)).length;
                    return `${loggedSlots}/4 planned`;
                  }
                } catch {}
                return todayLogs.length;
              })() : '3 meals/day'}
            </div>
          </div>
          <div className="bb-stat-pill">
            <div className="bb-stat-pill-label">Food Database</div>
            <div className="bb-stat-pill-value" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
              <Database size={15} style={{ color: '#059669' }} />
              <span>{totalFoodsCount || 23}</span>
              <span className="bb-stat-pill-unit" style={{ fontSize: '0.8rem', color: '#6B7280' }}>verified</span>
            </div>
          </div>
          <div className="bb-stat-pill">
            <div className="bb-stat-pill-label">Smart Advisory</div>
            <div className="bb-stat-pill-value" style={{ fontSize: '0.9rem' }}>Active</div>
          </div>
        </div>

        {/* Phase 2: clear primary/secondary/tertiary button hierarchy */}
        <div className="bb-quick-actions" aria-label="Quick actions">
          {/* PRIMARY — most important action */}
          <Link to="/dietary-log" className="bb-action-btn-primary" id="bb-log-meal-btn">
            <BookOpen size={16} aria-hidden="true" />
            Log a Meal
          </Link>
          {/* SECONDARY */}
          <Link to="/recommendations" className="bb-action-btn-secondary" id="bb-recommendations-btn">
            <Apple size={15} aria-hidden="true" />
            Recommendations
          </Link>
          {/* SECONDARY */}
          <Link to="/meal-plan" className="bb-action-btn-secondary" id="bb-meal-plan-btn">
            <Calendar size={15} aria-hidden="true" />
            Meal Planner
          </Link>
        </div>
      </div>
    </section>
  );
}

/** About section */
function BBAbout() {
  return (
    <section className="bb-about-section" id="bb-about" aria-labelledby="bb-about-title">
      <div className="bb-about-inner">
        {/* Text */}
        <div>
          <span className="bb-section-eyebrow">About Us</span>
          <h2 className="bb-about-title" id="bb-about-title">
            <span>Introducing </span>FitBite
          </h2>
          <p className="bb-about-subtitle">
            Our mission is to provide a personalized meal planning experience.
          </p>
          <h4 style={{ fontFamily: 'var(--bb-font)', fontWeight: 700, fontSize: '1rem', marginBottom: '0.5rem', color: '#000' }}>
            What we offer
          </h4>
          <ul className="bb-about-list">
            <li>Custom meal recommendations tailored to your BMI and dietary preferences.</li>
            <li>A rich collection of recipes to explore and enjoy.</li>
            <li>An intuitive interface for tracking your progress and managing your preferences.</li>
          </ul>
        </div>

        {/* Small image */}
        <img
          src="/images/about1.png"
          alt="Healthy meal preparation"
          className="bb-about-img-small"
          loading="lazy"
        />

        {/* Large image */}
        <img
          src="/images/about2.png"
          alt="Balanced nutrition"
          className="bb-about-img-large"
          loading="lazy"
        />
      </div>
    </section>
  );
}

/** Today's meals table section */
function BBMealsSection({ todayLogs, currentUser }) {
  if (!currentUser) return null; // don't show to guests

  if (todayLogs.length === 0) {
    return (
      <section className="bb-meals-section" aria-labelledby="bb-meals-title">
        <div className="bb-meals-card">
          <div className="bb-meals-header">
            <h2 className="bb-meals-title" id="bb-meals-title">Today's Meals</h2>
          </div>
          {/* Phase 3: empty state with CTA to nudge first log */}
          <div className="empty-state" style={{ padding: '2rem 0' }}>
            <BookOpen size={36} className="empty-state-icon" />
            <div className="empty-state-title">No meals logged yet today</div>
            <div className="empty-state-text">Start tracking to see your nutrition summary here.</div>
            <Link to="/dietary-log" className="empty-state-cta" id="bb-first-meal-cta">
              <PlusCircle size={14} aria-hidden="true" /> Log your first meal
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bb-meals-section" aria-labelledby="bb-meals-title">
      <div className="bb-meals-card">
        <div className="bb-meals-header">
          <h2 className="bb-meals-title" id="bb-meals-title">Today&apos;s Meals</h2>
          <Link to="/dietary-log" className="bb-view-all-link" id="bb-view-all-link">
            View all →
          </Link>
        </div>
        <table className="bb-meals-table" aria-label="Today's meal log">
          <thead>
            <tr>
              <th>Food</th>
              <th>Meal Type</th>
              <th>Calories</th>
              <th>Protein</th>
            </tr>
          </thead>
          <tbody>
            {todayLogs.map((log, i) => (
              <tr key={i}>
                <td style={{ fontWeight: 600 }}>{log.foodName}</td>
                <td>
                  <span className="bb-meal-type-badge">{log.mealType}</span>
                </td>
                <td>{log.calories} kcal</td>
                <td>{log.protein}g</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Main exported component */
export default function ClientDashboard() {
  const { userProfile, currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [healthProfile, setHealthProfile] = useState(null);
  useEffect(() => {
    function onLinked(e) {
      const chatId = e?.detail?.chatId;
      if (chatId) setHealthProfile((prev) => ({ ...(prev || {}), telegramChatId: chatId }));
    }
    window.addEventListener(TELEGRAM_LINKED_EVENT, onLinked);
    return () => window.removeEventListener(TELEGRAM_LINKED_EVENT, onLinked);
  }, []);
  const [todayLogs, setTodayLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [adherence, setAdherence] = useState(null);
  const [totalFoodsCount, setTotalFoodsCount] = useState(23);
  const [reassessOpen, setReassessOpen] = useState(false);

  // Re-run whenever the user navigates back to this page
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        setRefreshTick(t => t + 1);
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      // ── Synchronize and count food catalog items ─────────────────────
      try {
        const unifiedFoods = syncAndGetFoodCatalog();
        if (active) setTotalFoodsCount(unifiedFoods.length);
      } catch (e) {
        if (active) setTotalFoodsCount(23);
      }

      // ── 1. Instant render from localStorage ──────────────────────────────
      const userKey = currentUser?.uid || 'guest';

      const cached = localStorage.getItem(`fitbite_healthProfile_${currentUser?.uid}`);
      if (cached) {
        try { if (active) setHealthProfile(JSON.parse(cached)); } catch (_) { }
      }

      // Load today's logs from localStorage immediately so the dashboard
      // updates right after the user saves a log in DietaryLogPage
      const localLogs = JSON.parse(
        localStorage.getItem(`fitbite_logs_${userKey}_${today()}`) || '[]'
      );
      if (active && localLogs.length > 0) setTodayLogs(localLogs);

      // ── 2. Try Firestore for the freshest data ────────────────────────────
      try {
        const fetchPromise = Promise.all([
          getDoc(doc(db, 'healthProfiles', currentUser.uid)),
          getDocs(query(
            collection(db, 'dietaryLogs'),
            where('clientId', '==', currentUser.uid),
            where('date', '==', today()),
          )),
        ]);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 1200)
        );
        const [profileSnap, logsSnap] = await Promise.race([fetchPromise, timeoutPromise]);
        if (active) {
          if (profileSnap?.exists()) {
            const data = profileSnap.data();
            setHealthProfile(data);
            localStorage.setItem(`fitbite_healthProfile_${currentUser.uid}`, JSON.stringify(data));
          }
          // Firestore logs take priority only if they exist; otherwise keep localStorage logs
          if (logsSnap?.docs?.length > 0) {
            setTodayLogs(logsSnap.docs.map(d => d.data()));
          } else if (localLogs.length > 0) {
            setTodayLogs(localLogs);
          }
        }
      } catch (err) {
        console.warn('Firestore fetch skipped, using localStorage:', err.message);
        // localStorage logs already set above — nothing more to do
      } finally {
        if (active) setLoading(false);
      }
    }

    if (currentUser?.uid) load();
    else setLoading(false);

    return () => { active = false; };
  }, [currentUser, refreshTick]);

  // Load adherence score (read-only, no async needed)
  useEffect(() => {
    if (currentUser?.uid) {
      setAdherence(getWeeklyAdherenceScore(currentUser.uid));
    }
  }, [currentUser, refreshTick]);

  // Refresh dashboard logs & adherence when Telegram or check-in syncs
  useEffect(() => {
    function onSync() {
      setRefreshTick((t) => t + 1);
    }
    window.addEventListener('fitbite:adherence-updated', onSync);
    return () => window.removeEventListener('fitbite:adherence-updated', onSync);
  }, []);

  async function handleLogout() {
    navigate('/', { replace: true });
    await logout();
  }

  const totalCalories = todayLogs.reduce((s, l) => s + (l.calories || 0), 0);
  const totalProtein = todayLogs.reduce((s, l) => s + (l.protein || 0), 0);

  if (loading) {
    return (
      <div className="loading-overlay">
        <div className="spinner spinner-lg" />
        <span>Loading dashboard…</span>
      </div>
    );
  }

  return (
    /* bb-dashboard-page removes the sidebar left-margin so the layout goes full-width */
    <div className="bb-dashboard-page">
      {/* Fixed top navbar */}
      <BBNavbar onLogout={handleLogout} currentUser={currentUser} userProfile={userProfile} />

      {/* Hero + slideshow + profile card + stats */}
      <BBHero
        userProfile={userProfile}
        healthProfile={healthProfile}
        todayLogs={todayLogs}
        totalCalories={totalCalories}
        totalProtein={totalProtein}
        totalFoodsCount={totalFoodsCount}
        currentUser={currentUser}
      />

      {currentUser?.uid && healthProfile && isWeeklyReassessmentDue(healthProfile) && (
        <section style={{ padding: '1rem 1.5rem 0', maxWidth: '900px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', padding: '0.9rem 1.15rem', borderRadius: '14px', background: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 100%)', border: '1px solid #86EFAC' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#15803D' }}>
                Weekly Health Reassessment · Week of {formatShortDate(getWeekBoundsMYT().weekStartDate)}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#14532D', fontWeight: 600, marginTop: '0.15rem' }}>
                New week started! Update your latest weight &amp; review your health profile before generating this week&apos;s meal plan.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setReassessOpen(true)}
              style={{ whiteSpace: 'nowrap' }}
            >
              Update Weekly Health Info →
            </button>
          </div>
        </section>
      )}

      {reassessOpen && currentUser?.uid && (
        <WeeklyReassessmentModal
          uid={currentUser.uid}
          healthProfile={healthProfile}
          showGenerateCta={true}
          onClose={() => setReassessOpen(false)}
          onSaved={(updatedProf, opts) => {
            setHealthProfile(updatedProf);
            setReassessOpen(false);
            if (opts?.triggerGenerate) {
              navigate('/meal-plan?generateWeekly=true');
            }
          }}
        />
      )}

      {currentUser?.uid && !healthProfile?.telegramChatId && (
        <section style={{ padding: '1rem 1.5rem 0', maxWidth: '900px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', padding: '0.85rem 1.1rem', borderRadius: '12px', background: '#F0F9FF', border: '1px solid #BAE6FD' }}>
            <div style={{ fontSize: '0.88rem', color: '#0369A1', fontWeight: 500 }}>
              Connect your <strong>Telegram Bot</strong> to receive daily meal plans, meal-time reminders, and AI food logging.
            </div>
            <a
              href={`https://t.me/FitBiteMealReminderBot?start=${currentUser.uid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              Connect Telegram Bot
            </a>
          </div>
        </section>
      )}

      {/* About section */}
      <BBAbout />

      {/* Today's meals */}
      <BBMealsSection todayLogs={todayLogs} currentUser={currentUser} />

      {/* ── Weekly Adherence Score Section ──────────────────────── */}
      {currentUser && adherence && adherence.total > 0 && (
        <section style={{ padding: '0 1.5rem 2rem', maxWidth: '900px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
          <div style={{
            background: '#fff', borderRadius: '20px',
            border: '1px solid #E5E7EB',
            boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
            padding: '1.5rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.1rem' }}>
              <div>
                <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B7280', fontWeight: 700, marginBottom: '0.2rem' }}>
                  7-Day Adherence
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: adherence.score >= 70 ? '#1B4332' : adherence.score >= 40 ? '#D97706' : '#DC2626' }}>
                  {adherence.score}%
                </div>
                <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '0.1rem' }}>
                  Meal check-in adherence this week
                </div>
              </div>
              <Link to="/meal-plan" style={{ textDecoration: 'none', color: '#2D6A4F', fontWeight: 600, fontSize: '0.85rem', border: '1px solid #2D6A4F', borderRadius: '8px', padding: '0.4rem 0.8rem', flexShrink: 0 }}>
                View Meal Planner →
              </Link>
            </div>

            {/* Progress bar */}
            <div style={{ background: '#F3F4F6', borderRadius: '999px', height: '10px', marginBottom: '1rem', overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: '999px',
                width: `${adherence.score}%`,
                background: adherence.score >= 70
                  ? 'linear-gradient(90deg, #2D6A4F, #52B788)'
                  : adherence.score >= 40
                    ? 'linear-gradient(90deg, #D97706, #FBBF24)'
                    : 'linear-gradient(90deg, #DC2626, #F87171)',
                transition: 'width 0.5s ease',
              }} />
            </div>

            {/* Stat breakdown */}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                
                <span style={{ fontWeight: 700, color: '#1B4332' }}>{adherence.confirmed}</span>
                <span style={{ color: '#6B7280' }}>confirmed</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                
                <span style={{ fontWeight: 700, color: '#1D4ED8' }}>{adherence.modified}</span>
                <span style={{ color: '#6B7280' }}>modified</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                
                <span style={{ fontWeight: 700, color: '#DC2626' }}>{adherence.skipped}</span>
                <span style={{ color: '#6B7280' }}>skipped</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', marginLeft: 'auto' }}>
                <span style={{ color: '#6B7280' }}>{adherence.total} total meals tracked</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="bb-footer">
        <p>© 2026 FitBite · All Rights Reserved.</p>
      </footer>
    </div>
  );
}
