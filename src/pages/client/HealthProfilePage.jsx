import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AlertCircle, Check, CheckCircle, Sparkles, X, ChevronRight, Clock, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { calculateBMI, getBMICategory, calculateCalorieTarget, assessHealthProfile } from '../../utils/recommendationEngine';
import { DEFAULT_MEAL_TIMES, getTodayMYT } from '../../utils/mealSchedule';
import { formatShortDate, getWeekBoundsMYT } from '../../utils/weeklyMealPlanService';
import { TELEGRAM_LINKED_EVENT } from '../../utils/telegramLink';
import {
  getTelegramStatus,
  registerTelegramSchedule,
  testTelegramConnection,
  unregisterTelegramSchedule,
} from '../../services/telegramService';
import LoginPromptBanner from '../../components/LoginPromptBanner';

const MEDICAL_CONDITIONS = [
  'Diabetes', 'Type 2 Diabetes', 'Hypertension', 'High Blood Pressure',
  'Celiac', 'High Cholesterol', 'Heart Disease', 'Kidney Disease',
];

const ALLERGENS = ['Dairy', 'Gluten', 'Wheat', 'Nuts', 'Peanuts', 'Soy', 'Eggs', 'Fish', 'Shellfish'];

const DIETARY_PREFS = ['Vegan', 'Vegetarian', 'Keto', 'Halal', 'Paleo', 'Low Carb', 'Low Fat'];

/**
 * Feature 1: Extract today's planned meals from autoPlan for Telegram scheduler.
 * autoPlan.days[0] is today (day index 0).
 * Returns { Breakfast: { name, calories, protein }, Lunch: {...}, ... }
 */
function buildTodayMealsFromAutoPlan(autoPlan) {
  if (!autoPlan?.days?.length) return {};
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[new Date(`${getTodayMYT()}T12:00:00+08:00`).getDay()];
  const todayPlan =
    autoPlan.days.find((d) => (d.day || '').toLowerCase() === todayName.toLowerCase()) ||
    autoPlan.days[0];
  if (!todayPlan?.meals) return {};
  const result = {};
  for (const [mealType, meal] of Object.entries(todayPlan.meals)) {
    if (!meal) continue;
    const capitalized = mealType.charAt(0).toUpperCase() + mealType.slice(1);
    result[capitalized] = {
      name: meal.name || meal.foodName || '',
      calories: meal.calories || 0,
      protein: meal.protein || 0,
    };
  }
  return result;
}

function MultiChip({ options, selected, onChange, idPrefix }) {
  function toggle(val) {
    onChange(
      selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]
    );
  }
  return (
    <div className="checkbox-group">
      {options.map((opt) => (
        <label
          key={opt}
          htmlFor={`${idPrefix}-${opt}`}
          className={`checkbox-chip${selected.includes(opt) ? ' selected' : ''}`}
        >
          <input id={`${idPrefix}-${opt}`} type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
          {opt}
        </label>
      ))}
    </div>
  );
}

export default function HealthProfilePage() {
  const { currentUser, userProfile, updateDisplayName } = useAuth();
  const [searchParams] = useSearchParams();
  const isOnboarding = searchParams.get('onboarding') === 'true';

  const defaultDisplayName =
    userProfile?.name ||
    currentUser?.displayName ||
    (currentUser?.email ? currentUser.email.split('@')[0] : '');

  const [form, setForm] = useState({
    displayName: defaultDisplayName,
    age: '', gender: 'male', height: '', weight: '',
    activityLevel: 'moderate', goal: 'maintain',
    medicalConditions: [], allergies: [], dietaryPreferences: [],
    dailyCalorieTarget: '',
    mealTimes: { ...DEFAULT_MEAL_TIMES },
    telegramChatId: '',
  });
  const [telegramStatus, setTelegramStatus] = useState(null);
  // A Telegram link can finish in the background while this form is open; keep it so Save doesn't erase it.
  useEffect(() => {
    function onLinked(e) {
      const chatId = e?.detail?.chatId;
      if (chatId) setForm((prev) => ({ ...prev, telegramChatId: chatId }));
    }
    window.addEventListener(TELEGRAM_LINKED_EVENT, onLinked);
    return () => window.removeEventListener(TELEGRAM_LINKED_EVENT, onLinked);
  }, []);
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [tgLinking, setTgLinking] = useState(false); // polling after deep-link click
  const [tgLinked, setTgLinked] = useState(false);   // successfully linked this session
  const [bmi, setBmi] = useState(null);
  const [saved, setSaved] = useState(false);
  const [savedAction, setSavedAction] = useState(null); // 'save' | 'update'
  const [hasExistingProfile, setHasExistingProfile] = useState(false);
  const [lastAssessedDate, setLastAssessedDate] = useState('');
  const [assessmentHistory, setAssessmentHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const toastTimerRef = useRef(null);

  // Load existing profile
  useEffect(() => {
    let active = true;

    async function load() {
      if (!currentUser?.uid) {
        if (active) setFetching(false);
        return;
      }

      // Check local cache first
      const cached = localStorage.getItem(`fitbite_healthProfile_${currentUser.uid}`);
      if (cached) {
        try {
          const data = JSON.parse(cached);
          if (active) {
            setForm({
              displayName: data.displayName || userProfile?.name || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : ''),
              age: data.age || '',
              gender: data.gender || 'male',
              height: data.height || '',
              weight: data.weight || '',
              medicalConditions: data.medicalConditions || [],
              allergies: data.allergies || [],
              dietaryPreferences: data.dietaryPreferences || [],
              dailyCalorieTarget: data.dailyCalorieTarget || '',
              mealTimes: data.mealTimes || { ...DEFAULT_MEAL_TIMES },
              telegramChatId: data.telegramChatId || '',
            });
            if (data.bmi) setBmi(data.bmi);
            if (data.lastAssessedDate) setLastAssessedDate(data.lastAssessedDate);
            if (Array.isArray(data.assessmentHistory)) setAssessmentHistory(data.assessmentHistory);
            if (data.age || data.height || data.weight) {
              setHasExistingProfile(true);
            }
            if (data.telegramChatId) {
              const autoRaw = localStorage.getItem(`fitbite_autoPlan_${currentUser.uid}`);
              const autoPlan = autoRaw ? JSON.parse(autoRaw) : null;
              const todayMeals = buildTodayMealsFromAutoPlan(autoPlan);
              registerTelegramSchedule({
                uid: currentUser.uid,
                chatId: data.telegramChatId,
                name: data.displayName || userProfile?.name || currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'FitBite Client'),
                mealTimes: data.mealTimes || { ...DEFAULT_MEAL_TIMES },
                todayMeals,
              });
            }
          }
        } catch (e) { }
      }

      try {
        const fetchPromise = getDoc(doc(db, 'healthProfiles', currentUser.uid));
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Firestore timeout')), 1000)
        );
        const snap = await Promise.race([fetchPromise, timeoutPromise]);
        if (active && snap?.exists()) {
          const data = snap.data();
          setForm({
            displayName: data.displayName || userProfile?.name || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : ''),
            age: data.age || '',
            gender: data.gender || 'male',
            height: data.height || '',
            weight: data.weight || '',
            medicalConditions: data.medicalConditions || [],
            allergies: data.allergies || [],
            dietaryPreferences: data.dietaryPreferences || [],
            dailyCalorieTarget: data.dailyCalorieTarget || '',
            mealTimes: data.mealTimes || { ...DEFAULT_MEAL_TIMES },
            telegramChatId: data.telegramChatId || '',
          });
          if (data.bmi) setBmi(data.bmi);
          if (data.age || data.height || data.weight) {
            setHasExistingProfile(true);
          }
        }
      } catch (err) {
        console.warn("Firestore profile fetch skipped/timed out, using local storage:", err.message);
      } finally {
        if (active) setFetching(false);
      }
    }

    load();
    // Load Telegram bot status
    getTelegramStatus().then((st) => setTelegramStatus(st));
    return () => { active = false; };
  }, [currentUser]);

  async function handleTestTelegram() {
    if (!form.telegramChatId) {
      setTestResult('Please enter your Telegram Chat ID first.');
      return;
    }
    setTestSending(true);
    setTestResult('');
    try {
      await testTelegramConnection({
        chatId: form.telegramChatId.trim(),
        message: '<b>FitBite Security Notice</b>\nYour Telegram account is successfully connected to receive real-time meal authentication alerts!',
      });
      setTestResult('Test alert sent successfully! Check your Telegram.');
    } catch (err) {
      setTestResult(`Failed to send: ${err.message}`);
    } finally {
      setTestSending(false);
    }
  }

  // Solution 1: deep-link connect handler
  function handleConnectTelegram() {
    const botUsername = telegramStatus?.botUsername || 'FitBiteMealReminderBot';
    const uid = currentUser?.uid;
    if (!uid) return;
    const deepLink = `https://t.me/${botUsername}?start=${uid}`;
    window.open(deepLink, '_blank');

    // Start polling for auto-link (every 2s, up to 60s)
    setTgLinking(true);
    setTestResult('');
    let attempts = 0;
    const poll = setInterval(async () => {
      attempts++;
      try {
        const res = await fetch(`${import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001'}/api/telegram/linked-chat/${uid}`);
        const data = await res.json();
        if (data.linked && data.chatId) {
          clearInterval(poll);
          setTgLinking(false);
          setTgLinked(true);
          setForm((prev) => ({ ...prev, telegramChatId: data.chatId }));
          setTestResult('Telegram connected! Meal reminders are now active.');
          try {
            const raw = localStorage.getItem(`fitbite_healthProfile_${uid}`);
            const parsed = raw ? JSON.parse(raw) : {};
            localStorage.setItem(
              `fitbite_healthProfile_${uid}`,
              JSON.stringify({ ...parsed, telegramChatId: data.chatId })
            );
          } catch {}
          setDoc(
            doc(db, 'healthProfiles', uid),
            { telegramChatId: data.chatId, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});
          registerTelegramSchedule({
            uid,
            chatId: data.chatId,
            name: form.displayName?.trim() || userProfile?.name || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'FitBite Client'),
            mealTimes: form.mealTimes || { ...DEFAULT_MEAL_TIMES },
            todayMeals: buildTodayMealsFromAutoPlan(
              (() => { try { return JSON.parse(localStorage.getItem(`fitbite_autoPlan_${uid}`) || 'null'); } catch { return null; } })()
            ),
          });
        }
      } catch (_) { /* server not reachable, keep polling */ }
      if (attempts >= 30) {
        clearInterval(poll);
        setTgLinking(false);
        setTestResult('Timed out. If you tapped Start in Telegram, try saving your Chat ID manually.');
      }
    }, 2000);
  }

  async function handleDisconnectTelegram() {
    if (!window.confirm('Disconnect Telegram? You will stop receiving meal reminders on Telegram until you reconnect.')) {
      return;
    }
    setForm((prev) => ({ ...prev, telegramChatId: '' }));
    setTgLinked(false);
    setTgLinking(false);
    setTestResult('Telegram disconnected. Meal reminders are now turned off.');
    if (currentUser?.uid) {
      try {
        const raw = localStorage.getItem(`fitbite_healthProfile_${currentUser.uid}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          localStorage.setItem(
            `fitbite_healthProfile_${currentUser.uid}`,
            JSON.stringify({ ...parsed, telegramChatId: '' })
          );
        }
      } catch {}
      setDoc(
        doc(db, 'healthProfiles', currentUser.uid),
        { telegramChatId: '', updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      unregisterTelegramSchedule(currentUser.uid);
    }
  }

  // Clean up toast timer on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Recalculate BMI live
  useEffect(() => {
    if (form.height && form.weight) {
      setBmi(calculateBMI(parseFloat(form.weight), parseFloat(form.height)));
    } else {
      setBmi(null);
    }
  }, [form.height, form.weight]);

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!currentUser?.uid) {
      setError('You must be logged in to update your profile.');
      return;
    }
    setError('');
    setLoading(true);

    const isUpdate = Boolean(hasExistingProfile);
    const actionType = isUpdate ? 'update' : 'save';

    try {
      const parsedAge = parseInt(form.age, 10);
      const parsedHeight = parseFloat(form.height);
      const parsedWeight = parseFloat(form.weight);

      if (isNaN(parsedAge) || isNaN(parsedHeight) || isNaN(parsedWeight)) {
        setError('Please provide valid numbers for age, height, and weight.');
        setLoading(false);
        return;
      }

      const calculatedBmi = calculateBMI(parsedWeight, parsedHeight);

      const cleanName = (form.displayName || '').trim() || userProfile?.name || currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'FitBite Client');
      const todayDate = getTodayMYT();
      const { weekStartDate } = getWeekBoundsMYT(todayDate);
      const liveAssess = assessHealthProfile({
        age: parsedAge,
        gender: form.gender,
        height: parsedHeight,
        weight: parsedWeight,
        bmi: calculatedBmi || bmi,
        activityLevel: form.activityLevel || 'moderate',
        goal: form.goal || 'maintain',
      });
      const nextHistory = [
        {
          assessedDate: todayDate,
          weekStartDate,
          weight: parsedWeight,
          height: parsedHeight,
          bmi: calculatedBmi || bmi,
          bmiCategory: liveAssess.bmiCategory,
          ageAppropriateStatus: liveAssess.ageAppropriateStatus,
        },
        ...(assessmentHistory || []).filter((h) => h.weekStartDate !== weekStartDate),
      ].slice(0, 24);

      const profileData = {
        displayName: cleanName,
        age: parsedAge,
        gender: form.gender,
        height: parsedHeight,
        weight: parsedWeight,
        activityLevel: form.activityLevel || 'moderate',
        goal: form.goal || 'maintain',
        bmi: calculatedBmi || bmi,
        medicalConditions: form.medicalConditions,
        allergies: form.allergies,
        dietaryPreferences: form.dietaryPreferences,
        dailyCalorieTarget: form.dailyCalorieTarget ? parseInt(form.dailyCalorieTarget, 10) : null,
        mealTimes: form.mealTimes || { ...DEFAULT_MEAL_TIMES },
        telegramChatId: form.telegramChatId ? form.telegramChatId.trim() : '',
        lastAssessedDate: todayDate,
        lastAssessedWeek: weekStartDate,
        assessmentHistory: nextHistory,
        updatedAt: new Date().toISOString(),
      };
      setLastAssessedDate(todayDate);
      setAssessmentHistory(nextHistory);

      // Always persist to localStorage first so changes take effect immediately
      localStorage.setItem(`fitbite_healthProfile_${currentUser.uid}`, JSON.stringify(profileData));
      updateDisplayName(cleanName);

      // Sync Telegram meal reminder schedule with backend
      if (profileData.telegramChatId) {
        const autoRaw2 = localStorage.getItem(`fitbite_autoPlan_${currentUser.uid}`);
        const autoPlan2 = autoRaw2 ? JSON.parse(autoRaw2) : null;
        registerTelegramSchedule({
          uid: currentUser.uid,
          chatId: profileData.telegramChatId,
          name: cleanName,
          mealTimes: profileData.mealTimes,
          todayMeals: buildTodayMealsFromAutoPlan(autoPlan2),
        });
      } else {
        unregisterTelegramSchedule(currentUser.uid);
      }

      // Non-blocking Firestore sync in background so UI responds instantly
      setDoc(
        doc(db, 'healthProfiles', currentUser.uid),
        { ...profileData, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch((e) => {
        console.warn("Firestore save skipped/timed out, saved locally:", e.message);
      });

      // Also record notification locally and in Firestore notifications collection
      const notifData = {
        userId: currentUser.uid,
        title: isUpdate ? 'Profile Updated' : 'Profile Saved',
        message: isUpdate ? 'Successfully updated your clinical health profile' : 'Successfully saved your clinical health profile',
        type: 'profile',
        read: false,
      };

      try {
        const localNotifs = JSON.parse(localStorage.getItem(`fitbite_notifications_${currentUser.uid}`) || '[]');
        localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify([
          { id: 'notif_' + Date.now(), ...notifData, createdAt: new Date().toISOString() },
          ...localNotifs,
        ]));
      } catch (e) { }

      try {
        addDoc(collection(db, 'notifications'), {
          ...notifData,
          createdAt: serverTimestamp(),
        });
      } catch (e) {
        // quiet fallback
      }

      setHasExistingProfile(true);
      setSavedAction(actionType);
      setSaved(true);

      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setSaved(false);
      }, 4500);
    } catch (err) {
      console.error("Save profile error:", err);
      setError('Failed to save. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const bmiCategory = bmi ? getBMICategory(bmi) : null;
  const bmiClass = bmiCategory
    ? { Underweight: 'bmi-underweight', Normal: 'bmi-normal', Overweight: 'bmi-overweight', Obese: 'bmi-obese' }[bmiCategory]
    : '';

  // If user is not logged in or registered, immediately show header and login prompt banner
  if (!currentUser) {
    return (
      <div className="page">
        <div className="page-header">
          <span className="page-eyebrow">Personal Metrics</span>
          <h1 className="page-title">Health Profile</h1>
          <p className="page-subtitle">
            Your body metrics power the recommendation engine. Keep them accurate and up to date.
          </p>
        </div>

        <LoginPromptBanner
          title="Login Recommended"
          message="Sign in or register to record your health metrics, calculate your BMI, and customize your dietary restrictions."
          featureName="Health Profile"
        />
      </div>
    );
  }

  if (fetching) {
    return <div className="loading-overlay"><div className="spinner spinner-lg" /><span>Loading your profile...</span></div>;
  }

  return (
    <div className="page glass-inputs-page">
      {/* Floating Toast Alert Notification */}
      {saved && (
        <div className="profile-toast-container" role="status" aria-live="polite">
          <div className="profile-toast-alert" id="profile-success-toast">
            <div className="profile-toast-icon-wrap">
              <CheckCircle size={22} />
            </div>
            <div className="profile-toast-content">
              <div className="profile-toast-title">
                {savedAction === 'update' ? 'Successfully updated profile' : 'Successfully saved profile'}
              </div>
              <div className="profile-toast-subtitle">
                {savedAction === 'update'
                  ? 'Your profile metrics and dietary preferences have been updated.'
                  : 'Your profile metrics and dietary preferences have been saved.'}
              </div>
            </div>
            <button
              type="button"
              className="profile-toast-close"
              onClick={() => setSaved(false)}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
            <div className="profile-toast-progress" />
          </div>
        </div>
      )}

      {/* Phase 3: standardised page header */}
      <div className="page-header">
        <span className="page-eyebrow">Personal Metrics</span>
        <h1 className="page-title">Health Profile</h1>
        <p className="page-subtitle">
          Your body metrics power the recommendation engine. Keep them accurate and up to date.
        </p>
      </div>

      {/* Onboarding Welcome Banner */}
      {isOnboarding && !hasExistingProfile && (
        <div className="alert alert-info" style={{ marginBottom: '1.5rem', background: '#F0FFF4', border: '1px solid #9AE6B4', borderRadius: '10px', padding: '1rem 1.25rem' }}>
          <Sparkles size={20} color="#2D6A4F" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontWeight: 700, color: '#1B4332', fontSize: '0.95rem' }}>
              Welcome to FitBite! Let's set up your Health Profile (Step 1 of 2)
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#2D6A4F' }}>
              Enter your measurements, allergies, and health conditions below. FitBite uses this to calculate your BMI, daily calorie target, and filter safe clinical food recommendations.
            </p>
          </div>
        </div>
      )}

      {/* Phase 1: responsive .health-profile-grid replaces hard-coded 2-col */}
      <div className="health-profile-grid">
        {/* Form */}
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="alert alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {saved && (
            <div className="profile-inline-alert" role="alert" id="profile-success-banner" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%' }}>
                <div className="profile-inline-alert-main">
                  <div className="profile-toast-icon-wrap" style={{ width: '32px', height: '32px' }}>
                    <CheckCircle size={18} />
                  </div>
                  <div>
                    <div className="profile-inline-alert-title">
                      {savedAction === 'update' ? 'Successfully updated profile' : 'Health profile successfully saved!'}
                    </div>
                    <div className="profile-inline-alert-desc">
                      {savedAction === 'update'
                        ? 'Changes saved! Food recommendations and meal planning reflect your updated profile.'
                        : 'Your profile is active! Explore your personalized food recommendations or plan this week\'s meals.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="profile-toast-close"
                  onClick={() => setSaved(false)}
                  title="Dismiss"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Actionable Next Steps */}
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', paddingTop: '0.25rem', borderTop: '1px solid rgba(45,106,79,0.15)' }}>
                <Link to="/recommendations" className="btn btn-primary btn-sm" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Sparkles size={14} /> View Recommendations →
                </Link>
                <Link to="/meal-plan" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  Weekly Meal Planner →
                </Link>
                <Link to="/dashboard" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                  Go to Dashboard
                </Link>
              </div>
            </div>
          )}

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header">
              <h2 className="card-title">Basic Information</h2>
            </div>
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label" htmlFor="displayName">Display Name / Username</label>
              <input
                id="displayName"
                name="displayName"
                type="text"
                className="form-input"
                placeholder="e.g. Adelin Sabrina"
                value={form.displayName}
                onChange={handleChange}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.25rem', display: 'block' }}>
                Shown in FitBite and used in your Telegram meal reminders.
              </span>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="age">Age</label>
                <input id="age" name="age" type="number" min="1" max="120" required
                  className="form-input" placeholder="25" value={form.age} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="gender">Gender</label>
                <select id="gender" name="gender" className="form-select" value={form.gender} onChange={handleChange}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other / Prefer not to say</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="height">Height (cm)</label>
                <input id="height" name="height" type="number" min="50" max="300" step="0.1" required
                  className="form-input" placeholder="170" value={form.height} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="weight">Weight (kg)</label>
                <input id="weight" name="weight" type="number" min="10" max="500" step="0.1" required
                  className="form-input" placeholder="70" value={form.weight} onChange={handleChange} />
              </div>
            </div>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label className="form-label" htmlFor="dailyCalorieTarget" style={{ margin: 0 }}>
                  Daily Calorie Target (kcal)
                </label>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{ color: 'var(--color-primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                  onClick={() => {
                    if (!form.age || !form.height || !form.weight) {
                      setError('Please enter age, height, and weight first to calculate your calorie target.');
                      return;
                    }
                    setError('');
                    const res = calculateCalorieTarget({
                      weight: form.weight,
                      height: form.height,
                      age: form.age,
                      gender: form.gender,
                      activityLevel: form.activityLevel || 'moderate',
                      goal: form.goal || 'maintain',
                    });
                    setForm((f) => ({ ...f, dailyCalorieTarget: res.targetCalories.toString() }));
                  }}
                >
                  <Sparkles size={13} /> Auto-Calculate Target
                </button>
              </div>
              <div className="form-row" style={{ marginBottom: '0.65rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="activityLevel">Activity Level</label>
                  <select id="activityLevel" name="activityLevel" className="form-select" value={form.activityLevel || 'moderate'} onChange={handleChange}>
                    <option value="sedentary">Sedentary (Desk job, little exercise)</option>
                    <option value="light">Light (1-2 days/week)</option>
                    <option value="moderate">Moderate (3-4 days/week)</option>
                    <option value="active">Active (5+ days/week)</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="goal">Fitness Goal</label>
                  <select id="goal" name="goal" className="form-select" value={form.goal || 'maintain'} onChange={handleChange}>
                    <option value="lose">Lose Weight (-500 kcal)</option>
                    <option value="maintain">Maintain Weight</option>
                    <option value="gain">Gain Muscle (+300 kcal)</option>
                  </select>
                </div>
              </div>
              <input id="dailyCalorieTarget" name="dailyCalorieTarget" type="number" min="500" max="10000"
                className="form-input" placeholder="e.g. 2000" value={form.dailyCalorieTarget} onChange={handleChange} />
              <span className="text-xs text-muted" style={{ display: 'block', marginTop: '0.25rem' }}>
                Powers your Meal Planner &amp; Dashboard targets. Click <strong>Auto-Calculate Target</strong> to generate via Mifflin-St Jeor equation.
              </span>
            </div>
          </div>

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header"><h2 className="card-title">Medical Conditions</h2></div>
            <MultiChip
              options={MEDICAL_CONDITIONS}
              selected={form.medicalConditions}
              onChange={(v) => setForm((f) => ({ ...f, medicalConditions: v }))}
              idPrefix="cond"
            />
          </div>

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header"><h2 className="card-title">Allergies</h2></div>
            <MultiChip
              options={ALLERGENS}
              selected={form.allergies}
              onChange={(v) => setForm((f) => ({ ...f, allergies: v }))}
              idPrefix="allergy"
            />
          </div>

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header"><h2 className="card-title">Dietary Preferences</h2></div>
            <MultiChip
              options={DIETARY_PREFS}
              selected={form.dietaryPreferences}
              onChange={(v) => setForm((f) => ({ ...f, dietaryPreferences: v }))}
              idPrefix="pref"
            />
          </div>

          {/* ── Meal Schedule Card ───────────────────────────────── */}
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="var(--color-primary)" />
                <h2 className="card-title" style={{ margin: 0 }}>Meal Schedule</h2>
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', margin: '0 0 1rem' }}>
              Set your preferred eating times. FitBite will remind you to log your meals when it's time to eat — similar to a smart bank alert for your health.
            </p>
            <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
              {Object.entries(form.mealTimes || DEFAULT_MEAL_TIMES).map(([meal, timeVal]) => (
                <div className="form-group" key={meal}>
                  <label className="form-label" htmlFor={`mealTime-${meal}`}>
                    {meal === 'Breakfast' ? '' : meal === 'Lunch' ? '' : meal === 'Snack' ? '' : ''} {meal}
                  </label>
                  <input
                    id={`mealTime-${meal}`}
                    type="time"
                    className="form-input"
                    value={timeVal}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        mealTimes: { ...f.mealTimes, [meal]: e.target.value },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>


          {/* ── Telegram Meal Reminders Card ─────────────────────── */}
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Send size={18} color="var(--color-primary)" />
                <h2 className="card-title" style={{ margin: 0 }}>Telegram Meal Reminders</h2>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '0.25rem 0.65rem',
                  borderRadius: '999px',
                  background: form.telegramChatId ? '#ECFDF5' : '#F3F4F6',
                  color: form.telegramChatId ? '#065F46' : '#4B5563',
                  border: form.telegramChatId ? '1px solid #A7F3D0' : '1px solid #E5E7EB',
                }}
              >
                <ShieldCheck size={13} />
                {form.telegramChatId ? 'Connected' : 'Not Connected'}
              </span>
            </div>

            {form.telegramChatId ? (
              <div>
                <p style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)', margin: '0 0 0.9rem' }}>
                  Your Telegram is linked for meal-time check-ins and daily summaries.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleTestTelegram}
                    disabled={testSending}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <Send size={14} />
                    {testSending ? 'Sending...' : 'Send Test Alert'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleDisconnectTelegram}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: '#FEF2F2',
                      color: '#B91C1C',
                      border: '1px solid #FECACA',
                      fontWeight: 600,
                    }}
                  >
                    <X size={14} />
                    Disconnect Telegram
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)', margin: '0 0 0.9rem' }}>
                  Connect Telegram to receive meal-time reminders and quick check-ins.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleConnectTelegram}
                  disabled={tgLinking}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Send size={14} />
                  {tgLinking ? 'Waiting for Telegram Start...' : 'Connect Telegram Bot'}
                </button>
              </div>
            )}

            {testResult && (
              <div
                style={{
                  marginTop: '0.85rem',
                  fontSize: '0.8rem',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  background: testResult.toLowerCase().includes('failed') || testResult.toLowerCase().includes('timed out')
                    ? '#FEF2F2'
                    : '#F0FDF4',
                  color: testResult.toLowerCase().includes('failed') || testResult.toLowerCase().includes('timed out')
                    ? '#991B1B'
                    : '#166534',
                  border: testResult.toLowerCase().includes('failed') || testResult.toLowerCase().includes('timed out')
                    ? '1px solid #FECACA'
                    : '1px solid #BBF7D0',
                }}
              >
                {testResult}
              </div>
            )}
          </div>

          <button
            type="submit"
            id="save-profile-btn"
            className="btn btn-primary btn-lg"
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {loading ? (
              <>
                <span className="spinner" />
                <span>{hasExistingProfile ? 'Updating Profile...' : 'Saving Profile...'}</span>
              </>
            ) : saved ? (
              <>
                <Check size={18} />
                <span>{savedAction === 'update' ? 'Successfully Updated' : 'Successfully Saved'}</span>
              </>
            ) : (
              <span>{hasExistingProfile ? 'Update Profile' : 'Save Profile'}</span>
            )}
          </button>
        </form>

        {/* BMI Card */}
        {/* Phase 1: .health-profile-bmi-sticky for responsive sticky behaviour */}
        <div className="health-profile-bmi-sticky" style={{ position: 'sticky', top: '2rem' }}>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '1rem' }}>Latest BMI &amp; Assessment</h3>
            {bmi ? (
              <div className="bmi-meter">
                <div className={`bmi-value ${bmiClass}`}>{bmi}</div>
                <div style={{ marginTop: '0.5rem' }}>
                  <span className={`bmi-category ${bmiClass}`}>{bmiCategory}</span>
                </div>
                {form.age && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#166534', background: '#F0FDF4', padding: '0.45rem 0.6rem', borderRadius: '8px', lineHeight: 1.4 }}>
                    {assessHealthProfile({ age: form.age, weight: form.weight, height: form.height, bmi }).ageAppropriateStatus}
                  </div>
                )}
                <div style={{ marginTop: '0.85rem', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                  <div>Height: {form.height} cm</div>
                  <div>Latest Weight: {form.weight} kg</div>
                  {lastAssessedDate && (
                    <div style={{ marginTop: '0.25rem', fontWeight: 600, color: '#065F46' }}>
                      Last Assessed: {formatShortDate(lastAssessedDate)}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bmi-meter" style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
                Enter your height and weight to see your BMI
              </div>
            )}

            <div style={{ marginTop: '1.25rem', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ color: '#1D4ED8' }}>Underweight</span><span>&lt; 18.5</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ color: 'var(--color-primary)' }}>Normal</span><span>18.5 – 24.9</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ color: 'var(--color-warning)' }}>Overweight</span><span>25 – 29.9</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                <span style={{ color: 'var(--color-danger)' }}>Obese</span><span>≥ 30</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
