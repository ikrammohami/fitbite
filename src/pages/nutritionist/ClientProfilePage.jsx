import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Apple,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  PlusCircle,
  Scale,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { getBMICategory } from '../../utils/recommendationEngine';
import { generateAutomatedMealPlan, PLAN_FOCUS_OPTIONS, DAYS_OF_WEEK } from '../../utils/mealPlanGenerator';
import { sendNutritionistNudge, registerNutritionistLink, getNutritionistLink } from '../../services/telegramService';
import Pagination from '../../components/Pagination';
import { getWeeklyAdherenceScore } from '../../utils/mealSchedule';

const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

export default function ClientProfilePage() {
  const { clientId } = useParams();
  const { currentUser } = useAuth();

  const [client, setClient] = useState(null);
  const [healthProfile, setHealthProfile] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [clientRequests, setClientRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Master Food Database state
  const [dbFoods, setDbFoods] = useState([]);
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategoryFilter, setFoodCategoryFilter] = useState('All');
  const [foodSafetyFilter, setFoodSafetyFilter] = useState('all'); // 'all' | 'safe' | 'warning'

  // Meal Plan State
  const [activePlanItems, setActivePlanItems] = useState([]);
  const [assignFocus, setAssignFocus] = useState('balanced');
  const [assignCalories, setAssignCalories] = useState(2000);
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignSuccess, setAssignSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState('prescribe');
  const [nudgeText, setNudgeText] = useState('');
  const [sendingNudge, setSendingNudge] = useState(false);

  async function handleSendNudge(e) {
    e.preventDefault();
    if (!nudgeText.trim()) return;
    setSendingNudge(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001'}/api/telegram/send-nudge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientUid: clientId,
          chatId: healthProfile?.telegramChatId || client?.telegramChatId,
          nutritionistName: currentUser?.displayName || currentUser?.email || 'FitBite Nutritionist',
          message: nudgeText.trim(),
        }),
      });
      if (res.ok) {
        showToast('✓ Telegram nudge sent to client!');
        setNudgeText('');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Could not send nudge (client may not have Telegram linked).');
      }
    } catch {
      showToast('Backend server offline — could not send Telegram nudge.');
    } finally {
      setSendingNudge(false);
    }
  }

  // Single Item Direct Assignment Modal
  const [assignModalFood, setAssignModalFood] = useState(null);
  const [directDay, setDirectDay] = useState('Monday');
  const [directMeal, setDirectMeal] = useState('lunch');
  const [directNotes, setDirectNotes] = useState('');
  const [directAssigning, setDirectAssigning] = useState(false);

  // Status feedback toast
  const [statusToast, setStatusToast] = useState('');

  // Pagination states
  const [foodPage, setFoodPage] = useState(1);
  const FOODS_PER_PAGE = 8;

  const [planPage, setPlanPage] = useState(1);
  const PLAN_ITEMS_PER_PAGE = 7;

  const [logPage, setLogPage] = useState(1);
  const LOGS_PER_PAGE = 5;

  // Telegram Nudge Modal State
  const [nudgeModalOpen, setNudgeModalOpen] = useState(false);
  const [nudgeMessage, setNudgeMessage] = useState('');
  const [nudgeSending, setNudgeSending] = useState(false);

  // ─── Feature 4: Skip-Alert Link State ───────────────────────────────────────
  const [skipAlertChatId, setSkipAlertChatId] = useState('');
  const [skipAlertSaving, setSkipAlertSaving] = useState(false);
  const [skipAlertLinked, setSkipAlertLinked] = useState(false);

  // Load existing nutritionist link on mount
  useEffect(() => {
    if (!clientId) return;
    getNutritionistLink(clientId).then((link) => {
      if (link?.nutritionistChatId) {
        setSkipAlertChatId(link.nutritionistChatId);
        setSkipAlertLinked(true);
      }
    }).catch(() => {});
  }, [clientId]);

  async function handleSaveSkipAlertLink(e) {
    e.preventDefault();
    if (!skipAlertChatId.trim()) {
      showToast('Please enter your Telegram Chat ID.');
      return;
    }
    setSkipAlertSaving(true);
    try {
      await registerNutritionistLink({
        clientUid: clientId,
        nutritionistChatId: skipAlertChatId.trim(),
        nutritionistName: currentUser?.displayName || currentUser?.email || 'FitBite Nutritionist',
      });
      setSkipAlertLinked(true);
      showToast('Skip alert linked! You will be notified when this client skips 2+ meals.');
    } catch (err) {
      showToast(`Failed to link: ${err.message}`);
    } finally {
      setSkipAlertSaving(false);
    }
  }

  async function handleSendTelegramNudge(e) {
    e.preventDefault();
    if (!healthProfile?.telegramChatId) {
      showToast('Client has not connected Telegram yet.');
      return;
    }
    setNudgeSending(true);
    try {
      await sendNutritionistNudge({
        chatId: healthProfile.telegramChatId,
        clientName: client?.name || 'Client',
        nutritionistName: currentUser?.displayName || currentUser?.email || 'Your Dietitian',
        message: nudgeMessage || 'Please remember to log your planned meals and check in today!',
        mealContext: `Active Target: ${healthProfile?.dailyCalorieTarget || 2000} kcal`,
      });
      showToast('Telegram clinical reminder delivered to client!');
      setNudgeModalOpen(false);
      setNudgeMessage('');
    } catch (err) {
      showToast(`Failed to send Telegram reminder: ${err.message}`);
    } finally {
      setNudgeSending(false);
    }
  }

  function withTimeout(promise, ms = 1500) {
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), ms)
    );
    return Promise.race([promise, timeout]);
  }

  function showToast(msg) {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(''), 4500);
  }

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);

      // 1. Consultation requests fallback
      const localReqs = JSON.parse(localStorage.getItem(`fitbite_mealPlanRequests_${clientId}`) || '[]');
      if (active) setClientRequests(localReqs);

      // 2. Active meal plan items from local storage
      const localPlan = JSON.parse(localStorage.getItem(`fitbite_mealPlan_${clientId}`) || '[]');
      if (active) setActivePlanItems(localPlan);

      // 3. Database foods from shared cache
      const cachedFoods = localStorage.getItem('fitbite_foods_cache');
      let foodList = [];
      if (cachedFoods) {
        try {
          const parsed = JSON.parse(cachedFoods);
          if (Array.isArray(parsed)) {
            foodList = parsed.filter(f => f && !DUMMY_IDS.has(f.id));
          }
        } catch (e) {}
      }
      if (active) setDbFoods(foodList);

      // 4. Remote Firestore fetch
      try {
        const [userSnap, profileSnap, logsSnap, reqSnap, foodsSnap] = await withTimeout(
          Promise.all([
            getDoc(doc(db, 'users', clientId)),
            getDoc(doc(db, 'healthProfiles', clientId)),
            getDocs(query(collection(db, 'dietaryLogs'), where('clientId', '==', clientId))),
            getDocs(query(collection(db, 'mealPlanRequests'), where('clientId', '==', clientId))),
            getDocs(collection(db, 'foods')),
          ]),
          2000
        );

        if (active) {
          if (userSnap?.exists()) setClient({ id: userSnap.id, ...userSnap.data() });
          if (profileSnap?.exists()) {
            const pData = profileSnap.data();
            setHealthProfile(pData);
            if (pData.dailyCalorieTarget) setAssignCalories(parseInt(pData.dailyCalorieTarget, 10));
          }
          if (logsSnap?.docs) {
            const logs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            const sorted = [...logs].sort((a, b) => {
              const da = a.createdAt ? (a.createdAt.toDate ? a.createdAt.toDate() : new Date(a.createdAt)) : new Date(0);
              const db2 = b.createdAt ? (b.createdAt.toDate ? b.createdAt.toDate() : new Date(b.createdAt)) : new Date(0);
              return db2 - da;
            });
            setRecentLogs(sorted);
          }
          if (reqSnap?.docs) {
            const dbReqs = reqSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            if (dbReqs.length > 0) setClientRequests(dbReqs);
          }
          if (foodsSnap?.docs && foodsSnap.docs.length > 0) {
            const remoteFoods = foodsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            const mergedMap = new Map();
            foodList.forEach((f) => mergedMap.set(f.id || f.name.toLowerCase(), f));
            remoteFoods.forEach((f) => mergedMap.set(f.id || f.name.toLowerCase(), f));
            const merged = Array.from(mergedMap.values());
            setDbFoods(merged);
            localStorage.setItem('fitbite_foods_cache', JSON.stringify(merged));
          }
        }
      } catch (err) {
        console.warn('Client profile fetch timed out or offline, using cache:', err.message);
        const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
        const found = mockUsers.find((u) => u.uid === clientId || u.id === clientId);
        if (found && active) setClient(found);
        const cachedProfile = localStorage.getItem(`fitbite_healthProfile_${clientId}`);
        if (cachedProfile && active) {
          try { setHealthProfile(JSON.parse(cachedProfile)); } catch (e) {}
        }
        const cachedLogs = localStorage.getItem(`fitbite_logs_${clientId}`);
        if (cachedLogs && active) {
          try { setRecentLogs(JSON.parse(cachedLogs)); } catch (e) {}
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [clientId]);

  // Clinical safety evaluator for this specific client
  function evaluateFoodSafety(food) {
    if (!healthProfile) return { status: 'safe', reasons: [] };

    const clientAllergens = (healthProfile.allergies || []).map((a) => a.toLowerCase());
    const conditions = (healthProfile.medicalConditions || []).map((c) => c.toLowerCase());
    const prefs = (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase());

    const foodAllergens = (food.allergens || []).map((a) => a.toLowerCase());
    const foodTags = (food.dietaryTags || []).map((t) => t.toLowerCase());

    const reasons = [];
    let isSevere = false;

    // 1. Allergens Check (Avoid)
    for (const ca of clientAllergens) {
      if (foodAllergens.includes(ca)) {
        reasons.push(`Contains declared allergen: ${ca.toUpperCase()}`);
        isSevere = true;
      }
    }

    // 2. Strict Preferences Check
    if (prefs.includes('vegan') && !foodTags.includes('vegan')) {
      reasons.push('Not certified Vegan');
    }
    if (prefs.includes('halal') && !foodTags.includes('halal') && !foodTags.includes('vegan')) {
      reasons.push('Not certified Halal');
    }

    // 3. Medical Conditions
    if (conditions.includes('hypertension') && food.sodium > 200) {
      reasons.push(`High sodium (${food.sodium}mg Na)`);
    }
    if (conditions.includes('diabetes') && food.sugar > 10) {
      reasons.push(`High sugar (${food.sugar}g Sugar)`);
    }

    if (isSevere) return { status: 'danger', reasons };
    if (reasons.length > 0) return { status: 'caution', reasons };
    return { status: 'safe', reasons: ['Clinically safe for client'] };
  }

  // 1. Generate & Assign Automated 7-Day Plan
  async function handleAssignMealPlan(e) {
    e.preventDefault();
    setAssigning(true);
    setAssignSuccess(false);

    try {
      const generatedPlan = generateAutomatedMealPlan({
        healthProfile: healthProfile || {},
        focus: assignFocus,
        targetCalories: parseInt(assignCalories, 10) || 2000,
        databaseFoods: dbFoods, // Link master database foods into generator!
      });

      const newItems = [];
      generatedPlan.days.forEach((dayObj) => {
        for (const [mealType, mealData] of Object.entries(dayObj.meals)) {
          newItems.push({
            id: 'item_assigned_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            mealPlanId: 'plan_' + clientId,
            dayOfWeek: dayObj.day,
            mealType: mealType.toLowerCase(),
            foodId: 'assigned_food',
            foodName: mealData.name,
            calories: mealData.calories,
            protein: mealData.protein ?? 0,
            carbs: mealData.carbs ?? 0,
            fat: mealData.fat ?? 0,
            quantity: 1,
            assignedBy: currentUser?.displayName || currentUser?.email || 'Nutritionist',
            nutritionistNotes: assignNotes,
            createdAt: new Date().toISOString(),
          });
        }
      });

      setActivePlanItems(newItems);
      localStorage.setItem(`fitbite_mealPlan_${clientId}`, JSON.stringify(newItems));

      // Save to Firestore
      try {
        await withTimeout(
          addDoc(collection(db, 'mealPlans'), {
            clientId,
            nutritionistId: currentUser?.uid || 'nutritionist',
            focus: assignFocus,
            targetCalories: assignCalories,
            notes: assignNotes,
            status: 'active',
            assignedAt: serverTimestamp(),
          }),
          1200
        );
      } catch (e) {
        console.warn('Firestore mealPlan save skipped:', e.message);
      }

      // Notification
      const localNotif = {
        id: 'notif_' + Date.now(),
        userId: clientId,
        title: 'New Meal Plan Assigned!',
        message: `Your clinical nutritionist assigned an updated ${assignFocus} 7-day meal plan.`,
        type: 'meal_plan',
        read: false,
        createdAt: new Date().toISOString(),
      };
      try {
        const existingNotifs = JSON.parse(localStorage.getItem(`fitbite_notifications_${clientId}`) || '[]');
        localStorage.setItem(`fitbite_notifications_${clientId}`, JSON.stringify([localNotif, ...existingNotifs]));
      } catch (e) {}

      try {
        await withTimeout(
          addDoc(collection(db, 'notifications'), {
            userId: clientId,
            title: 'New Meal Plan Assigned!',
            message: `Your clinical nutritionist assigned an updated ${assignFocus} 7-day meal plan.`,
            type: 'meal_plan',
            read: false,
            createdAt: serverTimestamp(),
          }),
          1200
        );
      } catch (e) {}

      // Complete pending requests
      const updatedReqs = clientRequests.map((r) => ({ ...r, status: 'completed' }));
      setClientRequests(updatedReqs);
      localStorage.setItem(`fitbite_mealPlanRequests_${clientId}`, JSON.stringify(updatedReqs));

      try {
        clientRequests.forEach(async (req) => {
          if (req.id && !req.id.startsWith('req_')) {
            try {
              await updateDoc(doc(db, 'mealPlanRequests', req.id), {
                status: 'completed',
                completedAt: serverTimestamp(),
              });
            } catch (e) {}
          }
        });
      } catch (e) {}

      setAssignSuccess(true);
      showToast(`✓ 7-Day Meal Plan successfully pushed to ${client?.name || 'client'}!`);
    } catch (err) {
      console.error('Failed to assign meal plan:', err);
    } finally {
      setAssigning(false);
    }
  }

  // 2. Direct Database Food Assignment to client's plan
  async function handleDirectFoodAssign(e) {
    e.preventDefault();
    if (!assignModalFood) return;
    setDirectAssigning(true);

    const newItem = {
      id: 'item_custom_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      mealPlanId: 'plan_' + clientId,
      dayOfWeek: directDay,
      mealType: directMeal.toLowerCase(),
      foodId: assignModalFood.id,
      foodName: assignModalFood.name,
      calories: assignModalFood.calories || 0,
      protein: assignModalFood.macronutrients?.protein ?? assignModalFood.protein ?? 0,
      carbs: assignModalFood.macronutrients?.carbs ?? assignModalFood.carbs ?? 0,
      fat: assignModalFood.macronutrients?.fat ?? assignModalFood.fat ?? 0,
      quantity: 1,
      assignedBy: currentUser?.displayName || currentUser?.email || 'Nutritionist',
      nutritionistNotes: directNotes,
      createdAt: new Date().toISOString(),
    };

    const updated = [...activePlanItems, newItem];
    setActivePlanItems(updated);
    localStorage.setItem(`fitbite_mealPlan_${clientId}`, JSON.stringify(updated));

    // Firestore record
    try {
      await withTimeout(
        addDoc(collection(db, 'mealPlanItems'), {
          ...newItem,
          clientId,
          createdAt: serverTimestamp(),
        }),
        1000
      );
    } catch (err) {
      console.warn('Firestore direct assign skipped, saved locally.');
    }

    setDirectAssigning(false);
    setAssignModalFood(null);
    setDirectNotes('');
    showToast(`✓ Assigned "${assignModalFood.name}" to ${client?.name || 'client'} for ${directDay} (${directMeal})!`);
  }

  // Delete an item from client's meal plan
  function handleRemovePlanItem(itemId) {
    const updated = activePlanItems.filter((i) => i.id !== itemId);
    setActivePlanItems(updated);
    localStorage.setItem(`fitbite_mealPlan_${clientId}`, JSON.stringify(updated));
    showToast('Item removed from client schedule.');
  }

  if (loading) {
    return (
      <div className="loading-overlay">
        <div className="spinner spinner-lg" />
        <span>Loading clinical client profile...</span>
      </div>
    );
  }

  const bmiCategory = healthProfile?.bmi ? getBMICategory(healthProfile.bmi) : null;
  const bmiClass = bmiCategory
    ? { Underweight: 'bmi-underweight', Normal: 'bmi-normal', Overweight: 'bmi-overweight', Obese: 'bmi-obese' }[bmiCategory]
    : '';

  // Filtered Food Database items
  const filteredDbFoods = dbFoods.filter((f) => {
    const searchLower = foodSearch.toLowerCase();
    const matchSearch =
      f.name?.toLowerCase().includes(searchLower) ||
      (f.category || '').toLowerCase().includes(searchLower) ||
      (f.dietaryTags || []).some((t) => t.toLowerCase().includes(searchLower));

    const matchCategory = foodCategoryFilter === 'All' || (f.category || 'Other') === foodCategoryFilter;
    const safety = evaluateFoodSafety(f);
    const matchSafety =
      foodSafetyFilter === 'all' ||
      (foodSafetyFilter === 'safe' && safety.status === 'safe') ||
      (foodSafetyFilter === 'warning' && safety.status !== 'safe');

    return matchSearch && matchCategory && matchSafety;
  });

  return (
    <div className="page" style={{ paddingBottom: '3rem' }}>
      {/* ── Top Bar & Navigation ────────────────────────────────────── */}
      <div style={{ marginBottom: '1.25rem' }}>
        <Link to="/nutritionist" className="btn btn-ghost btn-sm" style={{ marginBottom: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <ArrowLeft size={14} /> Back to Clinical Dashboard
        </Link>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: 'var(--color-primary)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.3rem',
              }}
            >
              {(client?.name || 'C').charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="page-title" style={{ marginBottom: '0.1rem' }}>
                {client?.name || 'Client Profile'}
              </h1>
              <p className="page-subtitle" style={{ margin: 0 }}>
                {client?.email} &mdash;{' '}
                <span className="badge badge-success">{client?.accountStatus || 'active'}</span>
                {healthProfile?.telegramChatId && (
                  <span style={{ marginLeft: '0.5rem', background: '#E0F2FE', color: '#0369A1', padding: '0.15rem 0.5rem', borderRadius: 12, fontSize: '0.72rem', fontWeight: 700 }}>
                    Telegram Linked
                  </span>
                )}
              </p>
            </div>
          </div>
          {/* Action button: Send Telegram Nudge + Feature 4 Skip Alerts Link */}
          <div style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setNudgeModalOpen(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', border: '1.5px solid #229ED9', color: '#0369A1' }}
            >
              <Send size={14} color="#229ED9" />
              <span>Send Telegram Diet Nudge</span>
            </button>

            <form
              onSubmit={handleSaveSkipAlertLink}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}
            >
              <input
                type="text"
                className="form-input"
                placeholder="Your Telegram Chat ID for 2+ skip alerts"
                value={skipAlertChatId}
                onChange={(e) => {
                  setSkipAlertChatId(e.target.value);
                  setSkipAlertLinked(false);
                }}
                style={{ width: '230px', padding: '0.32rem 0.6rem', fontSize: '0.8rem' }}
              />
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={skipAlertSaving}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  border: skipAlertLinked ? '1.5px solid #2D6A4F' : '1.5px solid #D97706',
                  color: skipAlertLinked ? '#2D6A4F' : '#B45309',
                }}
              >
                <AlertTriangle size={13} />
                <span>{skipAlertSaving ? 'Linking...' : skipAlertLinked ? 'Skip Alerts Linked' : 'Link Skip Alerts'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ── Status Toast ────────────────────────────────────────────── */}
      {statusToast && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <CheckCircle2 size={18} color="#2D6A4F" />
            <span>{statusToast}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setStatusToast('')}>✕</button>
        </div>
      )}

      {/* ── Health Profile Stats ─────────────────────────────────────── */}
      {!healthProfile ? (
        <div className="alert alert-warning" style={{ marginBottom: '1.5rem' }}>
          <ClipboardList size={16} />
          <span>This client has not submitted their health profile yet.</span>
        </div>
      ) : (
        <>
          <div className="stat-grid" style={{ marginBottom: '1.25rem' }}>
            <div className="stat-card">
              <div className="stat-label">Client BMI</div>
              <div className="stat-value">{healthProfile.bmi || '—'}</div>
              {bmiCategory && (
                <div className="stat-change">
                  <span className={`bmi-category ${bmiClass}`} style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>
                    {bmiCategory}
                  </span>
                </div>
              )}
            </div>
            <div className="stat-card">
              <div className="stat-label">Weight &amp; Height</div>
              <div className="stat-value">
                {healthProfile.weight || '—'}<span className="stat-unit">kg</span>
              </div>
              <div className="stat-change">Height: {healthProfile.height || '—'} cm</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Demographics</div>
              <div className="stat-value">{healthProfile.age || '—'}<span className="stat-unit">yrs</span></div>
              <div className="stat-change" style={{ textTransform: 'capitalize' }}>{healthProfile.gender || 'Not specified'}</div>
            </div>
            <div className="stat-card" style={{ borderLeft: '4px solid var(--color-primary)' }}>
              <div className="stat-label">Prescribed Daily Target</div>
              <div className="stat-value" style={{ color: 'var(--color-primary)' }}>
                {healthProfile.dailyCalorieTarget || 2000}<span className="stat-unit">kcal</span>
              </div>
              <div className="stat-change">Active energy threshold</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
            {/* Medical Conditions */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Scale size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
                  Clinical Conditions
                </h3>
              </div>
              <div className="checkbox-group">
                {(healthProfile.medicalConditions || []).length === 0 ? (
                  <span className="text-muted" style={{ fontSize: 'var(--font-size-sm)' }}>None declared</span>
                ) : (
                  (healthProfile.medicalConditions || []).map((c) => (
                    <span
                      key={c}
                      className="badge"
                      style={{ background: 'rgba(220,38,38,0.1)', color: 'var(--color-danger)', border: 'none', marginRight: '0.4rem', marginBottom: '0.4rem' }}
                    >
                      {c}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Allergies */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <User size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
                  Diagnosed Allergies
                </h3>
              </div>
              <div>
                {(healthProfile.allergies || []).length === 0 ? (
                  <span className="text-muted" style={{ fontSize: 'var(--font-size-sm)' }}>None reported</span>
                ) : (
                  (healthProfile.allergies || []).map((a) => (
                    <span key={a} className="tag tag-allergen" style={{ marginRight: '0.4rem', marginBottom: '0.4rem' }}>
                      {a}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Dietary Preferences */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Dietary Regimen</h3>
              </div>
              <div>
                {(healthProfile.dietaryPreferences || []).length === 0 ? (
                  <span className="text-muted" style={{ fontSize: 'var(--font-size-sm)' }}>Standard unrestricted</span>
                ) : (
                  (healthProfile.dietaryPreferences || []).map((p) => (
                    <span key={p} className="tag" style={{ marginRight: '0.4rem', marginBottom: '0.4rem' }}>
                      {p}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Client Consultation Request ──────────────────────────────── */}
      {clientRequests.length > 0 && (
        <div className="card" style={{ marginBottom: '1.5rem', borderLeft: '4px solid #8B5CF6' }}>
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#6D28D9' }}>
              <UserCheck size={16} /> Consultation Request from Client
            </h3>
          </div>
          <div style={{ padding: '0 1.25rem 1rem' }}>
            {clientRequests.map((req, i) => (
              <div key={i} style={{ background: '#F5F3FF', padding: '1rem', borderRadius: '8px', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontWeight: 700, color: '#4C1D95' }}>Goal: {req.goal}</span>
                  <span className={`badge ${req.status === 'completed' ? 'badge-success' : 'badge-warning'}`}>
                    {req.status || 'pending'}
                  </span>
                </div>
                <p style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', color: '#5B21B6' }}>
                  Duration: <strong>{req.duration}</strong> • Activity Level: <strong>{req.activityLevel}</strong>
                </p>
                {req.notes && (
                  <div style={{ background: '#fff', padding: '0.6rem 0.75rem', borderRadius: '6px', fontSize: '0.85rem', border: '1px solid #DDD6FE' }}>
                    <strong>Client Note:</strong> "{req.notes}"
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── CLINICAL TABS (NO LONG SCROLLING) ────────────────────────── */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.75rem' }}>
        {[
          { id: 'prescribe', label: 'Overview & Prescribe' },
          { id: 'schedule', label: `Current Meal Plan (${activePlanItems.length})` },
          { id: 'foods', label: 'Food Database' },
          { id: 'logs', label: `Food Logs (${recentLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm ${activeTab === t.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── SECTION 1: MASTER FOOD DATABASE DIRECT ASSIGNMENT ─────────── */}
      {activeTab === 'foods' && (
      <div className="card" style={{ marginBottom: '1.5rem', border: '1px solid var(--color-border)' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Apple size={18} color="var(--color-primary)" />
              <span>Link Foods from Master Database into Client Schedule</span>
            </h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Select verified items from the clinical database, review allergy compatibility, and assign them directly to this client's meal plan.
            </p>
          </div>
          <Link to="/foods" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
            Manage Database Catalog →
          </Link>
        </div>

        {/* Search & Filter Bar */}
        <div style={{ padding: '0 1.25rem 1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', borderBottom: '1px solid var(--color-border)' }}>
          <div className="search-bar" style={{ flex: '1 1 240px' }}>
            <Search size={14} className="search-bar-icon" />
            <input
              id="client-food-search"
              type="search"
              placeholder="Search database foods..."
              value={foodSearch}
              onChange={(e) => {
                setFoodSearch(e.target.value);
                setFoodPage(1);
              }}
            />
          </div>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={foodCategoryFilter}
            onChange={(e) => {
              setFoodCategoryFilter(e.target.value);
              setFoodPage(1);
            }}
          >
            <option value="All">All Categories</option>
            {['Protein', 'Carbohydrates', 'Vegetables', 'Fruits', 'Dairy', 'Snacks'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={foodSafetyFilter}
            onChange={(e) => {
              setFoodSafetyFilter(e.target.value);
              setFoodPage(1);
            }}
          >
            <option value="all">All Compatibility</option>
            <option value="safe">✓ Safe for this Client</option>
            <option value="warning">Allergy / Caution Alert</option>
          </select>
        </div>

        {/* Database Foods Table for this Client */}
        {(() => {
          const totalFoodPages = Math.ceil(filteredDbFoods.length / FOODS_PER_PAGE) || 1;
          const paginatedFoods = filteredDbFoods.slice(
            (foodPage - 1) * FOODS_PER_PAGE,
            foodPage * FOODS_PER_PAGE
          );

          return (
            <>
              <div className="table-container food-mgmt-desktop-table">
                <table>
                  <thead>
                    <tr>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Calories / Macros</th>
                      <th>Client Safety Review</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedFoods.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '2rem' }}>
                          <Apple size={24} className="text-muted" style={{ margin: '0 auto 0.4rem' }} />
                          <div className="text-muted">No database foods match your current filter.</div>
                        </td>
                      </tr>
                    ) : (
                      paginatedFoods.map((f) => {
                        const safety = evaluateFoodSafety(f);
                        const p = f.macronutrients?.protein ?? f.protein ?? 0;
                        const c = f.macronutrients?.carbs ?? f.carbs ?? 0;
                        const fat = f.macronutrients?.fat ?? f.fat ?? 0;

                        return (
                          <tr key={f.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{f.name}</div>
                              <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                                {(f.dietaryTags || []).slice(0, 2).map((t, i) => (
                                  <span key={i} className="diet-tag" style={{ fontSize: '0.68rem', padding: '0.1rem 0.3rem' }}>{t}</span>
                                ))}
                              </div>
                            </td>
                            <td>
                              <span className="badge badge-neutral">{f.category || 'Other'}</span>
                            </td>
                            <td>
                              <strong>{f.calories}</strong> kcal
                              <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                P: {p}g · C: {c}g · F: {fat}g
                              </div>
                            </td>
                            <td>
                              {safety.status === 'danger' ? (
                                <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <ShieldAlert size={12} /> Allergy Conflict: {safety.reasons[0]}
                                </span>
                              ) : safety.status === 'caution' ? (
                                <span className="badge badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <AlertTriangle size={12} /> {safety.reasons[0]}
                                </span>
                              ) : (
                                <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <CheckCircle2 size={12} /> Clinically Safe
                                </span>
                              )}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                onClick={() => setAssignModalFood(f)}
                              >
                                <PlusCircle size={12} /> Assign to Client
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="food-mgmt-mobile-cards">
                {paginatedFoods.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <Apple size={24} className="text-muted" style={{ margin: '0 auto 0.4rem' }} />
                    <div className="text-muted">No database foods match your current filter.</div>
                  </div>
                ) : (
                  paginatedFoods.map((f) => {
                    const safety = evaluateFoodSafety(f);
                    const p = f.macronutrients?.protein ?? f.protein ?? 0;
                    const c = f.macronutrients?.carbs ?? f.carbs ?? 0;
                    const fat = f.macronutrients?.fat ?? f.fat ?? 0;
                    return (
                      <div key={f.id} className="card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.3rem' }}>{f.name}</div>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                          <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>{f.category || 'Other'}</span>
                          <span className={`badge ${safety.status === 'danger' ? 'badge-danger' : safety.status === 'caution' ? 'badge-warning' : 'badge-success'}`} style={{ fontSize: '0.72rem' }}>
                            {safety.status === 'danger' ? `Allergy: ${safety.reasons[0]}` : safety.status === 'caution' ? safety.reasons[0] : 'Clinically Safe'}
                          </span>
                        </div>
                        <div className="grid-macro-4" style={{ gap: '0.4rem', marginBottom: '0.65rem' }}>
                          {[
                            { label: 'Calories', value: `${f.calories} kcal`, color: 'var(--color-primary)' },
                            { label: 'Protein', value: `${p}g`, color: '#6B46C1' },
                            { label: 'Carbs', value: `${c}g`, color: '#D69E2E' },
                            { label: 'Fat', value: `${fat}g`, color: '#E53E3E' },
                          ].map((m) => (
                            <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '0.35rem 0.25rem', textAlign: 'center' }}>
                              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: m.color }}>{m.value}</div>
                              <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{m.label}</div>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-xs btn-full"
                          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem' }}
                          onClick={() => setAssignModalFood(f)}
                        >
                          <PlusCircle size={13} /> Assign to Client
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              <Pagination
                currentPage={foodPage}
                totalPages={totalFoodPages}
                totalItems={filteredDbFoods.length}
                pageSize={FOODS_PER_PAGE}
                onPageChange={(p) => setFoodPage(p)}
                itemLabel="database foods"
              />
            </>
          );
        })()}
      </div>

      )}

      {/* ── SECTION 2: CLIENT'S CURRENT WEEKLY SCHEDULE ──────────────── */}
      {activeTab === 'schedule' && (
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={16} color="var(--color-primary)" />
              <span>Current Assigned Meal Plan for {client?.name || 'Client'}</span>
            </h3>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Active weekly items currently synced to the client's Meal Planner view.
            </p>
          </div>
          <span className="badge badge-neutral">{activePlanItems.length} items scheduled</span>
        </div>

        {activePlanItems.length === 0 ? (
          <div className="empty-state" style={{ padding: '2rem' }}>
            <Utensils size={32} className="empty-state-icon" />
            <div className="empty-state-title">No meal schedule assigned yet</div>
            <div className="empty-state-text">
              Assign individual foods from the database above, or push an automated 7-day clinical meal plan below.
            </div>
          </div>
        ) : (
          (() => {
            const totalPlanPages = Math.ceil(activePlanItems.length / PLAN_ITEMS_PER_PAGE) || 1;
            const paginatedPlanItems = activePlanItems.slice(
              (planPage - 1) * PLAN_ITEMS_PER_PAGE,
              planPage * PLAN_ITEMS_PER_PAGE
            );

            return (
              <>
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Day</th>
                        <th>Meal Slot</th>
                        <th>Assigned Food</th>
                        <th>Calories</th>
                        <th>Nutritionist Notes</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedPlanItems.map((item) => (
                        <tr key={item.id}>
                          <td><strong>{item.dayOfWeek}</strong></td>
                          <td><span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{item.mealType}</span></td>
                          <td style={{ fontWeight: 600 }}>{item.foodName}</td>
                          <td>{item.calories} kcal</td>
                          <td className="text-muted" style={{ fontSize: '0.82rem' }}>{item.nutritionistNotes || '—'}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              style={{ color: 'var(--color-danger)' }}
                              onClick={() => handleRemovePlanItem(item.id)}
                              title="Remove from client schedule"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={planPage}
                  totalPages={totalPlanPages}
                  totalItems={activePlanItems.length}
                  pageSize={PLAN_ITEMS_PER_PAGE}
                  onPageChange={(p) => setPlanPage(p)}
                  itemLabel="scheduled meals"
                />
              </>
            );
          })()
        )}
      </div>

      )}

      {/* ── CLIENT PERFORMANCE (MEAL PLAN ADHERENCE) ─────────────────── */}
      {activeTab === 'prescribe' && (
        <>
      {(() => {
        const adh = getWeeklyAdherenceScore(clientId);
        const pct = adh?.score ?? 0;
        const badgeColor = pct >= 75 ? '#166534' : pct >= 40 ? '#92400E' : '#991B1B';
        const badgeBg = pct >= 75 ? '#DCFCE7' : pct >= 40 ? '#FEF3C7' : '#FEE2E2';
        return (
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header">
              <h3 className="card-title">Client Performance (7-Day Meal Plan Adherence)</h3>
              <span
                style={{
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  background: badgeBg,
                  color: badgeColor,
                }}
              >
                {pct}% Adherence
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
              <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#F0FDF4', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600 }}>Followed (Confirmed)</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#15803D' }}>{adh?.confirmed ?? 0}</div>
              </div>
              <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#FFFBEB', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: '#92400E', fontWeight: 600 }}>Modified</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#B45309' }}>{adh?.modified ?? 0}</div>
              </div>
              <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#FEF2F2', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: '#991B1B', fontWeight: 600 }}>Skipped</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#DC2626' }}>{adh?.skipped ?? 0}</div>
              </div>
              <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#F3F4F6', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: '#374151', fontWeight: 600 }}>Total Food Logs</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#111827' }}>{recentLogs.length}</div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── SEND TELEGRAM NUDGE ──────────────────────────────────────── */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">Send Telegram Nudge</h3>
          <span className="text-xs text-muted">Send a direct encouraging message to this client&apos;s Telegram</span>
        </div>
        <form onSubmit={handleSendNudge} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-input"
            style={{ flex: 1, minWidth: '220px' }}
            placeholder="e.g. Hi! Remember to stay hydrated and log your lunch today."
            value={nudgeText}
            onChange={(e) => setNudgeText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={sendingNudge || !nudgeText.trim()}>
            {sendingNudge ? 'Sending...' : 'Send Nudge'}
          </button>
        </form>
      </div>

      {/* ── SECTION 3: AUTOMATED 7-DAY MEAL PLAN GENERATOR ───────────── */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Sparkles size={16} color="var(--color-primary)" />
              <span>Generate &amp; Push Complete 7-Day Plan (with Database Foods)</span>
            </h3>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Algorithms balance daily macronutrients and pull certified items from the database matching the client's medical conditions and allergies.
            </p>
          </div>
        </div>

        {assignSuccess && (
          <div className="alert alert-success" style={{ margin: '0 1.25rem 1rem' }}>
            <CheckCircle2 size={18} color="#2D6A4F" />
            <span>✓ 7-Day Meal Plan successfully generated and assigned! The client received an in-app alert.</span>
          </div>
        )}

        <form onSubmit={handleAssignMealPlan} style={{ padding: '0 1.25rem 1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="assign-focus">Clinical Plan Focus</label>
              <select
                id="assign-focus"
                className="form-control"
                value={assignFocus}
                onChange={(e) => setAssignFocus(e.target.value)}
              >
                {PLAN_FOCUS_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="assign-cals">Target Daily Calories (kcal)</label>
              <input
                id="assign-cals"
                type="number"
                className="form-control"
                value={assignCalories}
                onChange={(e) => setAssignCalories(e.target.value)}
                min="1000"
                max="5000"
                step="50"
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label" htmlFor="assign-notes">Nutritionist Instructions &amp; Advice for Client</label>
            <textarea
              id="assign-notes"
              className="form-control"
              rows={2}
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="e.g. Prioritize high-hydration meals, limit sodium seasoning, drink at least 2.5L water daily."
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={assigning}
            id="assign-plan-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            {assigning ? (
              <><span className="spinner" /> Generating &amp; Assigning Plan...</>
            ) : (
              <><Send size={14} /> Push 7-Day Plan to Client</>
            )}
          </button>
        </form>
      </div>

        </>
      )}

      {/* ── SECTION 4: RECENT DIETARY LOGS ───────────────────────────── */}
      {activeTab === 'logs' && (
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 className="card-title" style={{ margin: 0 }}>
            <BookOpen size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
            Recent Food Logs from Client
          </h3>
          <span className="badge badge-neutral">{recentLogs.length} Total Record{recentLogs.length !== 1 ? 's' : ''}</span>
        </div>
        {recentLogs.length === 0 ? (
          <div className="empty-state" style={{ padding: '2rem' }}>
            <BookOpen size={28} className="empty-state-icon" />
            <div className="empty-state-text">No dietary logs recorded by this client yet.</div>
          </div>
        ) : (
          (() => {
            const totalLogPages = Math.ceil(recentLogs.length / LOGS_PER_PAGE) || 1;
            const paginatedLogs = recentLogs.slice(
              (logPage - 1) * LOGS_PER_PAGE,
              logPage * LOGS_PER_PAGE
            );

            return (
              <>
                <div className="table-container food-mgmt-desktop-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Food</th>
                        <th>Meal</th>
                        <th>Calories</th>
                        <th>Serving Size</th>
                        <th>Protein</th>
                        <th>Carbs</th>
                        <th>Fat</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ fontWeight: 500 }}>{log.foodName}</td>
                          <td>
                            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                              {log.mealType}
                            </span>
                          </td>
                          <td><strong>{log.calories}</strong> kcal</td>
                          <td className="text-muted">{log.servingSize || '—'}</td>
                          <td>{log.protein || 0}g</td>
                          <td>{log.carbs || 0}g</td>
                          <td>{log.fat || 0}g</td>
                          <td className="text-muted">{log.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="food-mgmt-mobile-cards">
                  {paginatedLogs.map((log) => (
                    <div key={log.id} className="card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{log.foodName}</div>
                        <span className="badge badge-neutral" style={{ textTransform: 'capitalize', fontSize: '0.72rem' }}>{log.mealType}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginBottom: '0.55rem' }}>
                        {log.date}{log.servingSize ? ` · ${log.servingSize}` : ''}
                      </div>
                      <div className="grid-macro-4" style={{ gap: '0.4rem' }}>
                        {[
                          { label: 'Calories', value: `${log.calories} kcal`, color: 'var(--color-primary)' },
                          { label: 'Protein', value: `${log.protein || 0}g`, color: '#6B46C1' },
                          { label: 'Carbs', value: `${log.carbs || 0}g`, color: '#D69E2E' },
                          { label: 'Fat', value: `${log.fat || 0}g`, color: '#E53E3E' },
                        ].map((m) => (
                          <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '0.35rem 0.25rem', textAlign: 'center' }}>
                            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: m.color }}>{m.value}</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{m.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination
                  currentPage={logPage}
                  totalPages={totalLogPages}
                  totalItems={recentLogs.length}
                  pageSize={LOGS_PER_PAGE}
                  onPageChange={(p) => setLogPage(p)}
                  itemLabel="dietary logs"
                />
              </>
            );
          })()
        )}
      </div>

      )}

      {/* ── Direct Food Assignment Modal ─────────────────────────────── */}
      {assignModalFood && (
        <div className="modal-overlay" onClick={() => setAssignModalFood(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <span className="modal-title">Assign "{assignModalFood.name}"</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setAssignModalFood(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleDirectFoodAssign}>
              <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
                <div style={{ background: 'var(--color-bg-secondary)', padding: '0.75rem 1rem', borderRadius: 8, marginBottom: '1rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.2rem' }}>{assignModalFood.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    {assignModalFood.calories} kcal · {assignModalFood.category || 'Other'} · P: {assignModalFood.macronutrients?.protein ?? assignModalFood.protein ?? 0}g
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="direct-day">Day of Week</label>
                  <select
                    id="direct-day"
                    className="form-control"
                    value={directDay}
                    onChange={(e) => setDirectDay(e.target.value)}
                  >
                    {DAYS_OF_WEEK.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="direct-meal">Meal Slot</label>
                  <select
                    id="direct-meal"
                    className="form-control"
                    value={directMeal}
                    onChange={(e) => setDirectMeal(e.target.value)}
                  >
                    {MEAL_SLOTS.map((m) => (
                      <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="direct-notes">Clinical Advice / Serving Note</label>
                  <input
                    id="direct-notes"
                    type="text"
                    className="form-control"
                    placeholder="e.g. Serve with green salad, avoid excess dressing"
                    value={directNotes}
                    onChange={(e) => setDirectNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setAssignModalFood(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={directAssigning}>
                  {directAssigning ? <span className="spinner" /> : 'Confirm & Push to Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Telegram Nudge Modal (Nutritionist In Charge) ────────── */}
      {nudgeModalOpen && (
        <div className="modal-overlay" onClick={() => setNudgeModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header" style={{ borderBottom: '1px solid #BAE6FD', background: '#F0F9FF', padding: '1.25rem 1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{ background: '#229ED9', borderRadius: '50%', width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Send size={18} color="#fff" />
                </div>
                <div>
                  <h2 className="modal-title" style={{ margin: 0, color: '#0369A1' }}>Send Telegram Care Nudge</h2>
                  <span style={{ fontSize: '0.78rem', color: '#0284C7' }}>Direct message to {client?.name}</span>
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setNudgeModalOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSendTelegramNudge}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.25rem 1.5rem' }}>
                {!healthProfile?.telegramChatId ? (
                  <div className="alert alert-warning">
                    This client has not linked their Telegram Chat ID in their Health Profile yet.
                  </div>
                ) : (
                  <div style={{ fontSize: '0.82rem', color: '#0369A1', background: '#F0F9FF', padding: '0.6rem 0.8rem', borderRadius: 8 }}>
                    Client is connected with Chat ID <code>{healthProfile.telegramChatId}</code>. This message will ring their phone immediately.
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="nudgeMessage" style={{ fontWeight: 700 }}>
                    Clinical Note / Encouragement
                  </label>
                  <textarea
                    id="nudgeMessage"
                    rows={4}
                    className="form-control"
                    placeholder="e.g. Great job with breakfast! Make sure to have your salad and drink at least 500ml water before your afternoon workout."
                    value={nudgeMessage}
                    onChange={(e) => setNudgeMessage(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="modal-footer" style={{ borderTop: '1px solid var(--color-border)', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setNudgeModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={nudgeSending || !healthProfile?.telegramChatId}
                  style={{ background: '#0284C7', borderColor: '#0284C7' }}
                >
                  {nudgeSending ? 'Sending Nudge...' : 'Send Telegram Nudge →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
