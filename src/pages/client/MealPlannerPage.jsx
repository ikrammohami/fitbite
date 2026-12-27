import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle,
  Clock,
  Download,
  FileText,
  Lock,
  PlusCircle,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Utensils,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import LoginPromptBanner from '../../components/LoginPromptBanner';
import MealCheckInModal from '../../components/MealCheckInModal';
import Pagination from '../../components/Pagination';
import WeeklyReassessmentModal from '../../components/WeeklyReassessmentModal';
import {
  generateAutomatedMealPlan,
  generateAdaptiveWeeklyMealPlan,
  getSuitableReplacementFoods,
  replaceMealInPlan,
  swapSingleMeal,
  PLAN_FOCUS_OPTIONS,
  MEAL_DATABASE,
} from '../../utils/mealPlanGenerator';
import { assessHealthProfile, calculateCalorieTarget, evaluateFood } from '../../utils/recommendationEngine';
import {
  confirmActiveWeeklyMealPlan,
  formatShortDate,
  getWeekBoundsMYT,
  isWeeklyReassessmentDue,
  loadUserWeeklyMealPlans,
  resetCurrentWeeklyMealPlan,
  saveNewWeeklyMealPlanVersion,
  updateActiveWeeklyMealPlan,
} from '../../utils/weeklyMealPlanService';
import { TELEGRAM_LINKED_EVENT } from '../../utils/telegramLink';
import { exportMealPlanPDF } from '../../utils/pdfExport';
import {
  getActiveMealWindow,
  saveAdherenceRecord,
  isMealVerifiedToday,
  getTodayMYT,
} from '../../utils/mealSchedule';
import { sendTelegramMealCheckIn, syncAdherenceToServer, registerTelegramSchedule } from '../../services/telegramService';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

/** Phase 1: reusable confirm dialog */
function ConfirmDialog({ title, body, onConfirm, onCancel }) {
  return (
    <div className="confirm-dialog-overlay" onClick={onCancel}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-dialog-icon">
          <AlertTriangle size={22} color="#D62828" />
        </div>
        <div className="confirm-dialog-title">{title}</div>
        <div className="confirm-dialog-body">{body}</div>
        <div className="confirm-dialog-actions">
          <button className="btn btn-ghost" onClick={onCancel}>Keep it</button>
          <button className="btn btn-danger" id="confirm-remove-btn" onClick={onConfirm}>
            Yes, remove
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MealPlannerPage() {
  const location = useLocation();
  const { currentUser } = useAuth();

  // 3-Mode Switcher state: 'auto' | 'manual' | 'request'
  const [plannerMode, setPlannerMode] = useState('auto');

  // Shared data & Health Profile
  const [foods, setFoods] = useState([]);
  const [healthProfile, setHealthProfile] = useState(null);
  useEffect(() => {
    function onLinked(e) {
      const chatId = e?.detail?.chatId;
      if (chatId) setHealthProfile((prev) => ({ ...(prev || {}), telegramChatId: chatId }));
    }
    window.addEventListener(TELEGRAM_LINKED_EVENT, onLinked);
    return () => window.removeEventListener(TELEGRAM_LINKED_EVENT, onLinked);
  }, []);
  const [loading, setLoading] = useState(true);

  // Manual Mode state
  const [items, setItems] = useState([]);
  const [planId, setPlanId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [modalSlot, setModalSlot] = useState({ day: '', mealType: '' });
  const [selectedFood, setSelectedFood] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [confirmTarget, setConfirmTarget] = useState(null); // { id, name }
  const [whyModal, setWhyModal] = useState(null); // { mealName, reasons, score, status }

  function getMealExplanation(mealName, mealData) {
    const dbMatch = foods.find((f) => f.name === mealName);
    const calories = mealData?.calories ?? dbMatch?.calories ?? 0;
    const protein = mealData?.protein ?? dbMatch?.macronutrients?.protein ?? dbMatch?.protein ?? 0;
    const carbs = mealData?.carbs ?? dbMatch?.macronutrients?.carbs ?? dbMatch?.carbs ?? 0;
    const fat = mealData?.fat ?? dbMatch?.macronutrients?.fat ?? dbMatch?.fat ?? 0;
    const allergens = mealData?.allergens || dbMatch?.allergens || [];
    const tags = mealData?.tags || dbMatch?.dietaryTags || ['Halal'];

    const mealObj = dbMatch || {
      name: mealName,
      calories,
      protein,
      carbs,
      fat,
      allergens,
      dietaryTags: tags,
    };

    const result = evaluateFood(mealObj, healthProfile || {});
    // Keep only positive/relevant reasons, skip generic "Not tagged as..." warnings
    const engineReasons = (result?.reasons || []).filter(
      (r) => !r.toLowerCase().startsWith('not tagged as')
    );

    const bullets = [];
    if (protein >= 10) {
      bullets.push(`It provides a good source of protein (${protein}g protein).`);
    } else if (protein > 0) {
      bullets.push(`It contributes ${protein}g of protein toward your daily intake.`);
    }
    if (calories > 0) {
      bullets.push(`Its nutritional profile (${calories} kcal, ${carbs}g carbs, ${fat}g fat) fits your configured meal-planning criteria.`);
    }
    const userAllergies = healthProfile?.allergies || [];
    if (userAllergies.length === 0) {
      bullets.push('It does not contain any recorded allergens based on the available food data.');
    } else {
      bullets.push(`It is safe for your recorded allergies (${userAllergies.join(', ')}).`);
    }
    engineReasons.forEach((r) => {
      if (!bullets.includes(r)) bullets.push(r);
    });

    return {
      mealName,
      reasons: bullets,
      score: result?.score,
      status: result?.status,
    };
  }

  // Auto Mode state
  const [autoPlan, setAutoPlan] = useState(null);
  const [autoPlanPage, setAutoPlanPage] = useState(1);
  const AUTO_PLAN_PAGE_SIZE = 3;
  const [groceryPage, setGroceryPage] = useState(1);
  const GROCERY_PAGE_SIZE = 3;
  const [planFocus, setPlanFocus] = useState(() => {
    try {
      const uid = JSON.parse(localStorage.getItem('fitbite_mock_user') || 'null')?.uid || 'guest';
      return localStorage.getItem(`fitbite_planFocus_${uid}`) || 'balanced';
    } catch {
      return 'balanced';
    }
  });
  useEffect(() => {
    const uid = currentUser?.uid || 'guest';
    localStorage.setItem(`fitbite_planFocus_${uid}`, planFocus);
  }, [planFocus, currentUser]);
  const [targetCalories, setTargetCalories] = useState(2000);
  const [checkedGrocery, setCheckedGrocery] = useState(() => {
    try {
      const uid = JSON.parse(localStorage.getItem('fitbite_mock_user') || 'null')?.uid;
      if (uid) return JSON.parse(localStorage.getItem(`fitbite_checkedGrocery_${uid}`) || '{}');
    } catch { }
    return {};
  });
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [planConfirmed, setPlanConfirmed] = useState(false);
  const [autoSubTab, setAutoSubTab] = useState('today');
  const [selectedDayTab, setSelectedDayTab] = useState(() => {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return dayNames[mytNow.getUTCDay()] || 'Monday';
  });

  // Adaptive Weekly Meal Planning state
  const [historyPlans, setHistoryPlans] = useState([]);
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [reassessModalOpen, setReassessModalOpen] = useState(false);
  const [regenerateConfirmOpen, setRegenerateConfirmOpen] = useState(false);
  const [resetPlanConfirmOpen, setResetPlanConfirmOpen] = useState(false);
  const [resettingPlan, setResettingPlan] = useState(false);
  const [replaceModalTarget, setReplaceModalTarget] = useState(null); // { dayName, mealType, currentMeal }
  const [generatingWeekly, setGeneratingWeekly] = useState(false);

  const isPlanConfirmed = Boolean(autoPlan?.confirmed) || planConfirmed;
  useEffect(() => {
    if (currentUser?.uid) {
      localStorage.setItem(`fitbite_checkedGrocery_${currentUser.uid}`, JSON.stringify(checkedGrocery));
    }
  }, [checkedGrocery, currentUser]);

  // Request Mode state
  const [requestGoal, setRequestGoal] = useState('Weight Loss & Calorie Deficit');
  const [requestDuration, setRequestDuration] = useState('1 Week');
  const [requestActivity, setRequestActivity] = useState('Moderate (3-4 workouts/week)');
  const [requestNotes, setRequestNotes] = useState('');
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState(false);
  const [pastRequests, setPastRequests] = useState([]);
  const [logToast, setLogToast] = useState('');

  // ── Meal Check-In state ─────────────────────────────────────────
  const [activeMealWindow, setActiveMealWindow] = useState(null);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInMeal, setCheckInMeal] = useState(null);

  /**
   * Feature 1: Push today's auto-plan meals to Telegram scheduler so alerts include food names.
   * Reads the user's saved health profile chatId & mealTimes from localStorage.
   */
  function syncAutoPlanToTelegram(uid, plan) {
    if (!uid || !plan?.days?.length) return;
    const profileRaw = localStorage.getItem(`fitbite_healthProfile_${uid}`);
    if (!profileRaw) return;
    try {
      const profile = JSON.parse(profileRaw);
      if (!profile?.telegramChatId) return;
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
      const todayWeekday = dayNames[mytNow.getUTCDay()];
      const todayPlan = plan.days.find((d) => d.day === todayWeekday) || plan.days[0];
      if (!todayPlan?.meals) return;
      const todayMeals = {};
      for (const [mealType, meal] of Object.entries(todayPlan.meals)) {
        if (!meal) continue;
        const cap = mealType.charAt(0).toUpperCase() + mealType.slice(1);
        todayMeals[cap] = {
          name: meal.name || meal.foodName || '',
          calories: meal.calories || 0,
          protein: meal.protein || 0,
        };
      }
      registerTelegramSchedule({
        uid,
        chatId: profile.telegramChatId,
        name: profile.displayName || profile.name || uid,
        mealTimes: profile.mealTimes || {},
        todayMeals,
      });
      fetch(`${import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001'}/api/telegram/send-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: profile.telegramChatId,
          name: profile.displayName || profile.name || 'FitBite Client',
          todayWeekday,
          todayMeals,
          targetCalories: plan.targetCalories,
        }),
      }).catch(() => { });
    } catch (e) {
      console.warn('[Feature1] syncAutoPlanToTelegram error:', e.message);
    }
  }

  async function handleLogMealToIntake(mealData, mealType) {
    if (!currentUser?.uid) {
      setLoginModalOpen(true);
      return;
    }
    const today = getTodayMYT();
    const userKey = currentUser.uid;
    const currentLogs = JSON.parse(localStorage.getItem(`fitbite_logs_${userKey}_${today}`) || '[]');

    const foodName = mealData.foodName || mealData.name;
    let baseProtein = mealData.protein;
    let baseCarbs = mealData.carbs;
    let baseFat = mealData.fat;

    // Fallback lookup when macros are missing OR zero (legacy items stored with || 0 default)
    if (!baseProtein || !baseCarbs || !baseFat) {
      // 1. Try food catalog by id or name
      const dbMatch = foods.find((f) => f.id === mealData.foodId || f.name === foodName);
      // 2. Try current auto-plan meals
      const autoMatch = autoPlan?.days
        ?.flatMap((d) => Object.values(d.meals || {}))
        .find((m) => m?.name === foodName);
      // 3. Try MEAL_DATABASE directly (covers all 100% Malaysian meals in generator)
      const dbMealMatch = Object.values(MEAL_DATABASE)
        .flat()
        .find((m) => m?.name === foodName);
      const src = dbMatch || autoMatch || dbMealMatch;
      if (src) {
        baseProtein = (!baseProtein) ? (src.macronutrients?.protein ?? src.protein ?? 0) : baseProtein;
        baseCarbs = (!baseCarbs) ? (src.macronutrients?.carbs ?? src.carbs ?? 0) : baseCarbs;
        baseFat = (!baseFat) ? (src.macronutrients?.fat ?? src.fat ?? 0) : baseFat;
      }
    }

    const qty = mealData.quantity || 1;
    const calories = Math.round((mealData.calories || 0) * qty);
    const protein = Math.round((parseFloat(baseProtein || 0) * qty) * 10) / 10;
    const carbs = Math.round((parseFloat(baseCarbs || 0) * qty) * 10) / 10;
    const fat = Math.round((parseFloat(baseFat || 0) * qty) * 10) / 10;

    const newLog = {
      id: 'log_' + Date.now(),
      clientId: userKey,
      date: today,
      mealType: (mealType || 'breakfast').toLowerCase(),
      foodName,
      foodId: mealData.foodId || mealData.id || null,
      calories,
      protein,
      carbs,
      fat,
      servingSize: '1 serving',
      createdAt: new Date().toISOString(),
    };

    const updated = [...currentLogs, newLog];
    localStorage.setItem(`fitbite_logs_${userKey}_${today}`, JSON.stringify(updated));

    try {
      await addDoc(collection(db, 'dietaryLogs'), { ...newLog, createdAt: serverTimestamp() });
    } catch (e) {
      console.warn('Firestore log save skipped, stored locally.');
    }

    setLogToast(`✓ Logged "${foodName}" to today's ${(mealType || 'meal')}!`);
    setTimeout(() => setLogToast(''), 4500);
  }

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);

      const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

      function getCatalogFoods(remoteFoods = []) {
        return syncAndGetFoodCatalog(remoteFoods);
      }

      // 1. Load Health Profile if user is logged in
      let profile = null;
      if (currentUser?.uid) {
        const cached = localStorage.getItem(`fitbite_healthProfile_${currentUser.uid}`);
        if (cached) {
          try { profile = JSON.parse(cached); } catch (e) { }
        }
        try {
          const pSnap = await Promise.race([
            getDoc(doc(db, 'healthProfiles', currentUser.uid)),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 800)),
          ]);
          if (pSnap.exists()) {
            profile = pSnap.data();
          }
        } catch (e) { }
      }

      if (active) {
        setHealthProfile(profile);
        const assessed = profile ? assessHealthProfile(profile) : null;
        const userTargetCal = profile?.dailyCalorieTarget
          ? parseInt(profile.dailyCalorieTarget, 10)
          : (assessed?.recommendedCalories || 2000);
        setTargetCalories(userTargetCal);

        // Load saved weekly meal plans (Active + History) from Firestore & local cache.
        // IMPORTANT: Do NOT auto-generate a new meal plan automatically on every app open!
        if (currentUser?.uid) {
          const loadedWeekly = await loadUserWeeklyMealPlans(currentUser.uid);
          if (active) {
            if (loadedWeekly.activePlan) {
              setAutoPlan(loadedWeekly.activePlan);
              setPlanConfirmed(Boolean(loadedWeekly.activePlan.confirmed));
              setHistoryPlans(loadedWeekly.historyPlans || []);
            } else {
              // Preserve any legacy pre-existing saved plan without silently generating a new one
              let legacySaved = null;
              try {
                const rawLegacy = JSON.parse(localStorage.getItem(`fitbite_autoPlan_${currentUser.uid}`) || 'null');
                if (rawLegacy?.days?.length > 0) legacySaved = rawLegacy;
              } catch { }
              setAutoPlan(legacySaved);
              setPlanConfirmed(Boolean(legacySaved?.confirmed));
              setHistoryPlans(loadedWeekly.historyPlans || []);
            }
          }
        }
      }

      // 2. Load past consultation requests
      if (currentUser?.uid) {
        const localReqs = JSON.parse(localStorage.getItem(`fitbite_mealPlanRequests_${currentUser.uid}`) || '[]');
        if (active) setPastRequests(localReqs);
        try {
          const reqSnap = await Promise.race([
            getDocs(query(collection(db, 'mealPlanRequests'), where('clientId', '==', currentUser.uid))),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 800)),
          ]);
          if (active && !reqSnap.empty) {
            setPastRequests(reqSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
          }
        } catch (e) { }
      }

      // 3. Load active meal plan & foods
      if (!currentUser) {
        if (active) {
          setFoods(getCatalogFoods());
          setItems([]);
          setPlanId(null);
          setLoading(false);
        }
        return;
      }

      const localPlanItems = JSON.parse(localStorage.getItem(`fitbite_mealPlan_${currentUser?.uid}`) || '[]');

      try {
        const fetchPromise = Promise.all([
          getDocs(query(collection(db, 'foods'), where('verified', '==', true))),
          getDocs(query(collection(db, 'mealPlans'), where('clientId', '==', currentUser?.uid), where('status', '==', 'active')))
        ]);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Firestore timeout')), 1000)
        );

        const [foodsSnap, plansSnap] = await Promise.race([fetchPromise, timeoutPromise]);
        if (active) {
          if (foodsSnap?.docs?.length > 0) {
            const remoteFoods = foodsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setFoods(getCatalogFoods(remoteFoods));
          } else {
            setFoods(getCatalogFoods());
          }

          let pid = 'local_plan';
          if (plansSnap?.docs?.length > 0) {
            pid = plansSnap.docs[0].id;
          }
          setPlanId(pid);

          try {
            const itemsSnap = await Promise.race([
              getDocs(query(collection(db, 'mealPlanItems'), where('mealPlanId', '==', pid))),
              new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 800)),
            ]);
            if (active && itemsSnap?.docs?.length > 0) {
              setItems(itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            } else if (active) {
              setItems(localPlanItems);
            }
          } catch (e) {
            if (active) setItems(localPlanItems);
          }
        }
      } catch (err) {
        console.warn("Firestore meal planner fetch skipped/timed out, using local fallback:", err.message);
        if (active) {
          setFoods(getCatalogFoods());
          setPlanId('local_plan');
          setItems(localPlanItems);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [currentUser]);

  // ── Meal Check-In polling — runs every 60 seconds ───────────────
  useEffect(() => {
    if (!currentUser?.uid) return;

    function checkMealWindow() {
      const profile = healthProfile;
      const mealTimes = profile?.mealTimes || null;
      const window = getActiveMealWindow(mealTimes || undefined);

      if (!window) {
        setActiveMealWindow(null);
        return;
      }

      const today = getTodayMYT();
      const alreadyDone = isMealVerifiedToday(currentUser.uid, today, window.mealType);
      if (alreadyDone) {
        setActiveMealWindow(null);
        return;
      }

      setActiveMealWindow(window);

      // Find planned meal for this slot from autoPlan (today = first day)
      let mealData = null;
      if (autoPlan?.days?.length > 0) {
        const todayPlan = autoPlan.days[0];
        mealData = todayPlan?.meals?.[window.mealType] || null;
        setCheckInMeal(mealData);
      } else {
        setCheckInMeal(null);
      }

      // Auto-trigger Telegram Check-in push if user linked Telegram and not yet pushed for this window
      if (profile?.telegramChatId) {
        const pushedKey = `fitbite_tg_pushed_${currentUser.uid}_${today}_${window.mealType}`;
        if (!sessionStorage.getItem(pushedKey)) {
          sessionStorage.setItem(pushedKey, 'true');
          sendTelegramMealCheckIn({
            chatId: profile.telegramChatId,
            clientName: profile.displayName || currentUser.displayName || currentUser.email?.split('@')[0],
            mealType: window.mealType,
            scheduledTime: window.scheduledTime,
            plannedMeal: mealData,
            uid: currentUser.uid,
          }).catch((err) => console.warn('Telegram meal check-in push error:', err));
        }
      }
    }

    checkMealWindow();
    const interval = setInterval(checkMealWindow, 30_000);

    function handleSyncUpdate(e) {
      checkMealWindow();
      if (e?.detail?.source === 'telegram' && e?.detail?.actions?.length > 0) {
        const latest = e.detail.actions[0];
        setShowCheckInModal(false);
        setActiveMealWindow(null);
        setLogToast(
          latest.action === 'skipped'
            ? `${latest.mealType} marked as skipped via Telegram.`
            : `${latest.mealType} (${latest.multiplier || 1}×) synced from Telegram!`
        );
        setTimeout(() => setLogToast(''), 5000);
      }
    }
    window.addEventListener('fitbite:adherence-updated', handleSyncUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener('fitbite:adherence-updated', handleSyncUpdate);
    };
  }, [currentUser, healthProfile, autoPlan]);

  // ── Meal Check-In Handlers ──────────────────────────────────────
  function handleCheckInConfirm(portionMultiplier) {
    if (!activeMealWindow || !currentUser?.uid) return;
    const { mealType } = activeMealWindow;
    const today = getTodayMYT();

    if (isMealVerifiedToday(currentUser.uid, today, mealType)) {
      setShowCheckInModal(false);
      setActiveMealWindow(null);
      return;
    }

    // Log to dietary intake
    if (checkInMeal) {
      handleLogMealToIntake(
        { ...checkInMeal, quantity: portionMultiplier },
        mealType
      );
    }

    saveAdherenceRecord(currentUser.uid, today, mealType, 'confirmed', portionMultiplier, '');
    syncAdherenceToServer({ uid: currentUser.uid, date: today, mealType, action: 'confirmed', multiplier: portionMultiplier });
    window.dispatchEvent(new CustomEvent('fitbite:adherence-updated', { detail: { uid: currentUser.uid, mealType, action: 'confirmed', source: 'app' } }));
    setShowCheckInModal(false);
    setActiveMealWindow(null);
    setLogToast(`${mealType} verified and logged! Great job staying on track.`);
    setTimeout(() => setLogToast(''), 5000);
  }

  function handleCheckInModify(portionMultiplier) {
    if (!activeMealWindow || !currentUser?.uid) return;
    const { mealType } = activeMealWindow;
    const today = getTodayMYT();

    if (isMealVerifiedToday(currentUser.uid, today, mealType)) {
      setShowCheckInModal(false);
      setActiveMealWindow(null);
      return;
    }

    if (checkInMeal) {
      handleLogMealToIntake(
        { ...checkInMeal, quantity: portionMultiplier },
        mealType
      );
    }

    saveAdherenceRecord(currentUser.uid, today, mealType, 'modified', portionMultiplier, '');
    syncAdherenceToServer({ uid: currentUser.uid, date: today, mealType, action: 'modified', multiplier: portionMultiplier });
    window.dispatchEvent(new CustomEvent('fitbite:adherence-updated', { detail: { uid: currentUser.uid, mealType, action: 'modified', source: 'app' } }));
    setShowCheckInModal(false);
    setActiveMealWindow(null);
    setLogToast(`${mealType} logged with changes (${portionMultiplier}× portion).`);
    setTimeout(() => setLogToast(''), 5000);
  }

  function handleCheckInSkip(reason) {
    if (!activeMealWindow || !currentUser?.uid) return;
    const { mealType } = activeMealWindow;
    const today = getTodayMYT();

    if (isMealVerifiedToday(currentUser.uid, today, mealType)) {
      setShowCheckInModal(false);
      setActiveMealWindow(null);
      return;
    }

    saveAdherenceRecord(currentUser.uid, today, mealType, 'skipped', 0, reason);
    syncAdherenceToServer({ uid: currentUser.uid, date: today, mealType, action: 'skipped', multiplier: 0 });
    window.dispatchEvent(new CustomEvent('fitbite:adherence-updated', { detail: { uid: currentUser.uid, mealType, action: 'skipped', source: 'app' } }));

    // Write a skip notification to localStorage
    try {
      const skipNotif = {
        id: 'notif_skip_' + Date.now(),
        userId: currentUser.uid,
        title: `Meal Skipped: ${mealType}`,
        message: `You skipped your ${mealType}${reason ? ` — "${reason}"` : ''}. Consider a light snack if you get hungry.`,
        type: 'meal_skip',
        read: false,
        createdAt: new Date().toISOString(),
      };
      const existing = JSON.parse(localStorage.getItem(`fitbite_notifications_${currentUser.uid}`) || '[]');
      localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify([skipNotif, ...existing]));
    } catch (e) { }

    setShowCheckInModal(false);
    setActiveMealWindow(null);
    setLogToast(`${mealType} marked as skipped. We noted it in your adherence log.`);
    setTimeout(() => setLogToast(''), 5000);
  }

  // ── Auto-Generation Handlers ─────────────────────────────────────
  function handleCalculateTargetFromProfile() {
    if (healthProfile?.age && healthProfile?.height && healthProfile?.weight) {
      const calc = calculateCalorieTarget({
        weight: healthProfile.weight,
        height: healthProfile.height,
        age: healthProfile.age,
        gender: healthProfile.gender || 'male',
        activityLevel: 'moderate',
        goal: planFocus === 'low-carb' ? 'lose' : planFocus === 'high-protein' ? 'gain' : 'maintain',
      });
      setTargetCalories(calc.targetCalories);
      setLogToast(`Calculated target: ${calc.targetCalories} kcal (${calc.breakdown})`);
      setTimeout(() => setLogToast(''), 4500);
    } else {
      setLogToast('Please complete your Age, Height & Weight in Health Profile first!');
      setTimeout(() => setLogToast(''), 4500);
    }
  }

  function handleSwapMeal(dayName, mealType) {
    if (!autoPlan) return;
    const currentMeal = autoPlan.days?.find((d) => d.day === dayName)?.meals?.[mealType] || null;
    setReplaceModalTarget({ dayName, mealType, currentMeal });
  }

  async function handleSelectReplacementFood(replacementFood) {
    if (!autoPlan || !replaceModalTarget) return;
    const { dayName, mealType } = replaceModalTarget;
    const updated = replaceMealInPlan({
      currentPlan: autoPlan,
      dayName,
      mealType,
      replacementFood,
    });
    setAutoPlan(updated);
    setReplaceModalTarget(null);
    if (currentUser?.uid) {
      await updateActiveWeeklyMealPlan(currentUser.uid, updated);
    }
    setLogToast(`Replaced ${dayName} ${mealType} with "${replacementFood.name}"!`);
    setTimeout(() => setLogToast(''), 3500);
  }

  async function handleQuickShuffleReplacement() {
    if (!autoPlan || !replaceModalTarget) return;
    const { dayName, mealType } = replaceModalTarget;
    const updated = swapSingleMeal({
      currentPlan: autoPlan,
      dayName,
      mealType,
      healthProfile: healthProfile || {},
      databaseFoods: foods || [],
    });
    setAutoPlan(updated);
    setReplaceModalTarget(null);
    if (currentUser?.uid) {
      await updateActiveWeeklyMealPlan(currentUser.uid, updated);
    }
    setLogToast(`Replaced ${dayName} ${mealType} with another suitable Food Database option!`);
    setTimeout(() => setLogToast(''), 3500);
  }

  async function executeWeeklyPlanGeneration(profileOverride = null) {
    if (!currentUser?.uid) {
      setLoginModalOpen(true);
      return;
    }
    const activeProfile = profileOverride || healthProfile || {};
    const { weekStartDate, weekEndDate } = getWeekBoundsMYT();
    setGeneratingWeekly(true);
    try {
      const catalog = (foods && foods.length > 0) ? foods : syncAndGetFoodCatalog();
      const assessed = assessHealthProfile(activeProfile);
      const effectiveTarget = parseInt(targetCalories, 10) || assessed.recommendedCalories || 2000;

      const generated = generateAdaptiveWeeklyMealPlan({
        healthProfile: activeProfile,
        focus: planFocus,
        targetCalories: effectiveTarget,
        databaseFoods: catalog,
        evaluateFn: evaluateFood,
      });

      const savedResult = await saveNewWeeklyMealPlanVersion({
        uid: currentUser.uid,
        generatedPlan: generated,
        healthProfile: activeProfile,
        weekStartDate,
        weekEndDate,
      });

      setAutoPlan(savedResult.activePlan);
      setHistoryPlans(savedResult.historyPlans || []);
      setCheckedGrocery({});
      setAppliedSuccess(false);
      setPlanConfirmed(false);
      setRegenerateConfirmOpen(false);
      setLogToast(`Generated new 7-Day Weekly Meal Plan (${formatShortDate(weekStartDate)} – ${formatShortDate(weekEndDate)}) from the Food Database!`);
      setTimeout(() => setLogToast(''), 4500);
    } finally {
      setGeneratingWeekly(false);
    }
  }

  function handleGenerateNewAutoPlan() {
    if (!currentUser?.uid) {
      setLoginModalOpen(true);
      return;
    }
    const { weekStartDate } = getWeekBoundsMYT();

    // Rule 1: Prompt user to confirm/update weekly health info at the start of a new week before generating
    if (healthProfile && isWeeklyReassessmentDue(healthProfile, weekStartDate)) {
      setReassessModalOpen(true);
      return;
    }

    // Rule 2: Once confirmed, whole-week regeneration is locked until the user explicitly deletes/resets the current plan
    if (isPlanConfirmed) {
      setResetPlanConfirmOpen(true);
      return;
    }

    // Rule 3: Prevent duplicate draft generation for the same week unless explicitly confirmed
    if (autoPlan && autoPlan.weekStartDate === weekStartDate) {
      setRegenerateConfirmOpen(true);
      return;
    }

    executeWeeklyPlanGeneration();
  }

  async function handleConfirmAndSendTelegram() {
    if (isPlanConfirmed) return;
    if (!currentUser?.uid) {
      setLoginModalOpen(true);
      return;
    }
    if (!autoPlan) return;

    const confirmedPlan = await confirmActiveWeeklyMealPlan(currentUser.uid, autoPlan);
    setAutoPlan(confirmedPlan);
    setPlanConfirmed(true);

    // Clear previous auto-applied calendar items before applying so calendar items never duplicate
    const keptManualItems = items.filter((it) => it.foodId !== 'auto_food' && !String(it.id || '').startsWith('item_auto_'));
    const newItems = [...keptManualItems];
    confirmedPlan.days.forEach((dayObj) => {
      for (const [mealType, mealData] of Object.entries(dayObj.meals)) {
        newItems.push({
          id: 'item_auto_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
          mealPlanId: planId || 'local_plan',
          dayOfWeek: dayObj.day,
          mealType: mealType.toLowerCase(),
          foodId: 'auto_food',
          foodName: mealData.name,
          calories: mealData.calories,
          protein: mealData.protein ?? 0,
          carbs: mealData.carbs ?? 0,
          fat: mealData.fat ?? 0,
          quantity: 1,
          createdAt: new Date().toISOString(),
        });
      }
    });
    setItems(newItems);
    localStorage.setItem(`fitbite_mealPlan_${currentUser.uid}`, JSON.stringify(newItems));
    setAppliedSuccess(true);
    setTimeout(() => setAppliedSuccess(false), 4000);

    if (!healthProfile?.telegramChatId) {
      setLogToast('Weekly Meal Plan confirmed & locked for this week! Connect Telegram to also receive scheduled reminders.');
      setTimeout(() => setLogToast(''), 5000);
      return;
    }
    syncAutoPlanToTelegram(currentUser.uid, confirmedPlan);
    setLogToast('Weekly Meal Plan confirmed, locked for this week, and sent to Telegram!');
    setTimeout(() => setLogToast(''), 4500);
  }

  async function handleResetCurrentPlanConfirmed() {
    if (!currentUser?.uid) return;
    setResettingPlan(true);
    try {
      const res = await resetCurrentWeeklyMealPlan(currentUser.uid, autoPlan);
      setAutoPlan(null);
      setPlanConfirmed(false);
      setAppliedSuccess(false);
      setHistoryPlans(res.historyPlans || []);

      // Remove auto-applied items from manual calendar while preserving any hand-added items
      const keptManualItems = items.filter((it) => it.foodId !== 'auto_food' && !String(it.id || '').startsWith('item_auto_'));
      setItems(keptManualItems);
      localStorage.setItem(`fitbite_mealPlan_${currentUser.uid}`, JSON.stringify(keptManualItems));

      setResetPlanConfirmOpen(false);
      setAutoSubTab('today');
      setLogToast('Current weekly meal plan deleted & reset! You can now configure and generate a new weekly plan.');
      setTimeout(() => setLogToast(''), 4500);
    } finally {
      setResettingPlan(false);
    }
  }

  function handleExportAutoPlanPDF() {
    if (!autoPlan) return;
    exportMealPlanPDF(autoPlan, {
      name: currentUser?.displayName || currentUser?.email || 'FitBite Client',
      email: currentUser?.email,
      targetCalories: autoPlan.targetCalories,
      focus: autoPlan.focus,
      allergies: healthProfile?.allergies || [],
      medicalConditions: healthProfile?.medicalConditions || [],
    });
  }

  async function handleApplyAutoPlanToCalendar() {
    if (!currentUser) {
      setLoginModalOpen(true);
      return;
    }
    if (!autoPlan) return;

    // Convert autoPlan days into active meal items
    const newItems = [];
    autoPlan.days.forEach((dayObj) => {
      for (const [mealType, mealData] of Object.entries(dayObj.meals)) {
        newItems.push({
          id: 'item_auto_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
          mealPlanId: planId || 'local_plan',
          dayOfWeek: dayObj.day,
          mealType: mealType.toLowerCase(),
          foodId: 'auto_food',
          foodName: mealData.name,
          calories: mealData.calories,
          protein: mealData.protein ?? 0,
          carbs: mealData.carbs ?? 0,
          fat: mealData.fat ?? 0,
          quantity: 1,
          createdAt: new Date().toISOString(),
        });
      }
    });

    setItems(newItems);
    localStorage.setItem(`fitbite_mealPlan_${currentUser.uid}`, JSON.stringify(newItems));

    // Try sync all 28 items to Firestore
    try {
      newItems.forEach(async (it) => {
        try {
          await addDoc(collection(db, 'mealPlanItems'), { ...it, createdAt: serverTimestamp() });
        } catch (e) { }
      });
    } catch (e) { }

    setAppliedSuccess(true);
    setTimeout(() => setAppliedSuccess(false), 4000);
  }

  function toggleGroceryCheck(itemName) {
    setCheckedGrocery((prev) => ({
      ...prev,
      [itemName]: !prev[itemName],
    }));
  }

  // ── Manual Mode Handlers ─────────────────────────────────────────
  function openModal(day, mealType) {
    if (!currentUser) {
      setLoginModalOpen(true);
      return;
    }
    setModalSlot({ day, mealType });
    setSelectedFood('');
    setQuantity(1);
    setModalOpen(true);
  }

  async function addItem() {
    if (!selectedFood) return;
    const food = foods.find((f) => f.id === selectedFood);
    if (!food) return;

    const newItem = {
      id: 'item_' + Date.now(),
      mealPlanId: planId,
      dayOfWeek: modalSlot.day,
      mealType: modalSlot.mealType.toLowerCase(),
      foodId: food.id,
      foodName: food.name,
      calories: food.calories,
      protein: food.macronutrients?.protein ?? food.protein ?? 0,
      carbs: food.macronutrients?.carbs ?? food.carbs ?? 0,
      fat: food.macronutrients?.fat ?? food.fat ?? 0,
      quantity: parseFloat(quantity) || 1,
      createdAt: new Date().toISOString(),
    };

    const updatedItems = [...items, newItem];
    setItems(updatedItems);
    localStorage.setItem(`fitbite_mealPlan_${currentUser?.uid}`, JSON.stringify(updatedItems));

    try {
      const addPromise = addDoc(collection(db, 'mealPlanItems'), { ...newItem, createdAt: serverTimestamp() });
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1000));
      const ref = await Promise.race([addPromise, timeoutPromise]);
      if (ref?.id) {
        setItems((prev) => prev.map((i) => i.id === newItem.id ? { ...i, id: ref.id } : i));
      }
    } catch (e) {
      console.warn("Firestore addItem skipped, saved locally.");
    }
    setModalOpen(false);
  }

  function requestRemove(item) {
    if (!currentUser) { setLoginModalOpen(true); return; }
    setConfirmTarget({ id: item.id, name: item.foodName });
  }

  async function handleRemoveConfirmed() {
    if (!confirmTarget) return;
    const itemId = confirmTarget.id;
    setConfirmTarget(null);
    if (itemId === '__CLEAR_ALL__') {
      setItems([]);
      localStorage.setItem(`fitbite_mealPlan_${currentUser.uid}`, JSON.stringify([]));
      setLogToast('Cleared all manual meal plan entries.');
      setTimeout(() => setLogToast(''), 3000);
      return;
    }

    const updatedItems = items.filter((i) => i.id !== itemId);
    setItems(updatedItems);
    localStorage.setItem(`fitbite_mealPlan_${currentUser?.uid}`, JSON.stringify(updatedItems));

    try {
      const delPromise = deleteDoc(doc(db, 'mealPlanItems', itemId));
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1000));
      await Promise.race([delPromise, timeoutPromise]);
    } catch (e) {
      console.warn("Firestore deleteItem skipped, deleted locally.");
    }
  }

  async function handleClearManualPlan() {
    if (!currentUser) return;
    if (items.length === 0) return;
    setConfirmTarget({
      id: '__CLEAR_ALL__',
      name: 'all meals from your manual calendar',
    });
  }

  function getItems(day, mealType) {
    return items.filter(
      (i) => i.dayOfWeek === day && i.mealType === mealType.toLowerCase()
    );
  }

  function handleExportManualPlanPDF() {
    const manualDays = DAYS.map((day) => {
      const dayMeals = {};
      let dayCals = 0;
      let dayProt = 0;
      for (const type of MEAL_TYPES) {
        const typeItems = getItems(day, type);
        const name = typeItems.map((i) => `${i.foodName}${i.quantity > 1 ? ` (×${i.quantity})` : ''}`).join(', ') || '—';
        const cals = typeItems.reduce((acc, i) => acc + ((i.calories || 0) * (i.quantity || 1)), 0);
        dayMeals[type] = { name, calories: Math.round(cals) };
        dayCals += cals;
      }
      return {
        day,
        meals: dayMeals,
        totals: { calories: Math.round(dayCals), protein: 0, carbs: 0, fat: 0 },
      };
    });

    exportMealPlanPDF(
      {
        days: manualDays,
        targetCalories: Math.round(totalPlanCalories / 7) || 2000,
        focus: 'Custom Hand-Crafted Plan',
        groceryList: [],
      },
      {
        name: currentUser?.displayName || currentUser?.email || 'FitBite Client',
        email: currentUser?.email,
        allergies: healthProfile?.allergies || [],
        medicalConditions: healthProfile?.medicalConditions || [],
      }
    );
  }

  // ── Request from Nutritionist Handler ─────────────────────────────
  async function handleSubmitRequest(e) {
    e.preventDefault();
    if (!currentUser) {
      setLoginModalOpen(true);
      return;
    }

    setRequestSubmitting(true);
    const newRequest = {
      id: 'req_' + Date.now(),
      clientId: currentUser.uid,
      clientName: currentUser.displayName || currentUser.email.split('@')[0],
      clientEmail: currentUser.email,
      goal: requestGoal,
      duration: requestDuration,
      activity: requestActivity,
      notes: requestNotes,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    const updated = [newRequest, ...pastRequests];
    setPastRequests(updated);
    localStorage.setItem(`fitbite_mealPlanRequests_${currentUser.uid}`, JSON.stringify(updated));

    // Save notifications for client and nutritionist
    const clientNotif = {
      id: 'notif_' + Date.now(),
      userId: currentUser.uid,
      title: 'Consultation Request Submitted',
      message: `Your request for a custom ${requestGoal} plan has been delivered to certified nutritionists.`,
      type: 'meal_plan',
      read: false,
      createdAt: new Date().toISOString(),
    };
    try {
      const myNotifs = JSON.parse(localStorage.getItem(`fitbite_notifications_${currentUser.uid}`) || '[]');
      localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify([clientNotif, ...myNotifs]));

      const nutriNotifs = JSON.parse(localStorage.getItem('fitbite_notifications_nutritionist') || '[]');
      const nutriNotif = {
        id: 'notif_nutri_' + Date.now(),
        userId: 'nutritionist',
        title: 'New Meal Plan Consultation Request',
        message: `${newRequest.clientName} requested a 7-day ${requestGoal} meal plan.`,
        type: 'meal_plan',
        read: false,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem('fitbite_notifications_nutritionist', JSON.stringify([nutriNotif, ...nutriNotifs].slice(0, 30)));
    } catch (e) { }

    try {
      await addDoc(collection(db, 'mealPlanRequests'), {
        ...newRequest,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        ...clientNotif,
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn("Firestore mealPlanRequests save skipped, stored locally.");
    }

    setRequestSubmitting(false);
    setRequestSuccess(true);
    setRequestNotes('');
    setTimeout(() => setRequestSuccess(false), 5000);
  }

  const totalPlanCalories = items.reduce((sum, i) => sum + ((i.calories || 0) * (i.quantity || 1)), 0);

  // If user is not logged in or registered, immediately show the header and login prompt banner
  if (!currentUser) {
    return (
      <div className="page">
        <div style={{ marginBottom: '1.5rem' }}>
          <span className="page-eyebrow">Weekly Nutrition Hub</span>
          <h1 className="page-title">Meal Planner</h1>
          <p className="page-subtitle">
            Generate an automated PDF plan, build manually cell-by-cell, or request a custom plan from certified dietitians.
          </p>
        </div>

        <LoginPromptBanner
          title="Login Recommended"
          message="Sign in or register to save custom meal plans across devices, export customized PDFs, and request dietitian consultations."
          featureName="Weekly Meal Planner"
        />
      </div>
    );
  }

  if (loading) return <div className="loading-overlay"><div className="spinner spinner-lg" /><span>Loading meal plan...</span></div>;

  return (
    <div className="page">
      {/* Remove Confirmation Dialog */}
      {confirmTarget && (
        <ConfirmDialog
          title="Remove this item?"
          body={`"${confirmTarget.name}" will be removed from your meal plan.`}
          onConfirm={handleRemoveConfirmed}
          onCancel={() => setConfirmTarget(null)}
        />
      )}

      {/* ── Bank-Style Meal Check-In Modal ─────────────────────── */}
      {showCheckInModal && activeMealWindow && (
        <MealCheckInModal
          mealWindow={activeMealWindow}
          plannedMeal={checkInMeal}
          onConfirm={handleCheckInConfirm}
          onModify={handleCheckInModify}
          onSkip={handleCheckInSkip}
          onDismiss={() => setShowCheckInModal(false)}
        />
      )}

      {/* Standardized Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <span className="page-eyebrow">Weekly Nutrition Hub</span>
          <h1 className="page-title">Meal Planner</h1>
          <p className="page-subtitle">
            Generate an automated PDF plan, build manually cell-by-cell, or request a custom plan from certified dietitians.
          </p>
        </div>
        <div style={{ marginLeft: 'auto', background: '#fff', padding: '0.8rem 1.4rem', borderRadius: '12px', border: '1px solid var(--bb-border)', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', textAlign: 'right' }}>
          <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)', fontWeight: 600 }}>Active Plan Total</div>
          <div style={{ fontWeight: 800, fontSize: '1.6rem', color: 'var(--color-primary-dark)' }}>
            {Math.round(totalPlanCalories)} <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>kcal</span>
          </div>
        </div>
      </div>

      {/* Log Toast Feedback Banner */}
      {logToast && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <CheckCircle size={18} color="#2D6A4F" />
            <span>{logToast}</span>
          </div>
          <Link to="/dietary-log" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none', color: '#1B4332', fontWeight: 600 }}>
            View Dietary Log →
          </Link>
        </div>
      )}

      {/* ── Meal Check-In Alert Banner ───────────────────────────── */}
      {activeMealWindow && !showCheckInModal && Boolean(healthProfile && (healthProfile.weight || healthProfile.height || healthProfile.dailyCalorieTarget || healthProfile.calorieTarget)) && (
        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: '1rem', flexWrap: 'wrap',
            background: 'linear-gradient(135deg, #FFFBEB, #FEF3C7)',
            border: '2px solid #F59E0B',
            borderRadius: '14px', padding: '0.9rem 1.25rem',
            marginBottom: '1.25rem',
            animation: 'pulseGlow 2s ease-in-out infinite',
          }}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              background: '#F59E0B', borderRadius: '50%',
              width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center',
              animation: 'pulse 1.5s ease-in-out infinite',
              flexShrink: 0,
            }}>
              <Clock size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontWeight: 700, color: '#78350F', fontSize: '0.95rem' }}>
                It&apos;s {activeMealWindow.scheduledTime} — Time for your {activeMealWindow.mealType}!
              </div>
              {checkInMeal && (
                <div style={{ fontSize: '0.8rem', color: '#92400E' }}>
                  Planned: {checkInMeal.name} · {checkInMeal.calories} kcal
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            id="meal-checkin-open-btn"
            onClick={() => setShowCheckInModal(true)}
            style={{ background: '#D97706', borderColor: '#D97706', flexShrink: 0 }}
          >
            Verify Now →
          </button>
        </div>
      )}

      {/* Assigned Plan by Nutritionist Notice */}
      {pastRequests.some(r => r.status === 'ready') && (
        <div className="alert alert-info" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <UserCheck size={20} color="#1D4ED8" />
            <div>
              <div style={{ fontWeight: 700, color: '#1E3A8A', fontSize: '0.92rem' }}>
                Your Clinical Nutritionist has prepared and assigned your Custom Meal Plan!
              </div>
              <div style={{ fontSize: '0.8rem', color: '#3B82F6' }}>
                Your tailored prescription is ready in the Manual Calendar Grid below.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setPlannerMode('manual')}
            style={{ flexShrink: 0, background: '#2563EB', borderColor: '#2563EB' }}
          >
            Open Prescribed Plan →
          </button>
        </div>
      )}

      {/* ── 3-MODE SWITCHER TABS ─────────────────────────────────── */}
      <div className="planner-mode-selector" role="tablist" aria-label="Meal Planner Modes">
        {/* Mode 1: Auto-Generated */}
        <button
          type="button"
          role="tab"
          aria-selected={plannerMode === 'auto'}
          className={`planner-mode-card${plannerMode === 'auto' ? ' active' : ''}`}
          onClick={() => setPlannerMode('auto')}
        >
          <div className="planner-mode-card-header">
            <div className="planner-mode-icon-title">
              <Sparkles size={20} color="var(--color-primary)" />
              <span>Auto-Generated</span>
            </div>
            {plannerMode === 'auto' && <span className="planner-mode-badge">Active</span>}
          </div>
          <p className="planner-mode-desc">
            Instant 7-day plan matching your health profile with downloadable PDF &amp; grocery checklist.
          </p>
        </button>

        {/* Mode 2: Manual Planner */}
        <button
          type="button"
          role="tab"
          aria-selected={plannerMode === 'manual'}
          className={`planner-mode-card${plannerMode === 'manual' ? ' active' : ''}`}
          onClick={() => setPlannerMode('manual')}
        >
          <div className="planner-mode-card-header">
            <div className="planner-mode-icon-title">
              <Calendar size={20} color="#3B82F6" />
              <span>Manual Planner</span>
            </div>
            {plannerMode === 'manual' && <span className="planner-mode-badge" style={{ background: '#3B82F6' }}>Active</span>}
          </div>
          <p className="planner-mode-desc">
            Custom calendar grid. Pick foods from the database for breakfast, lunch, dinner, and snacks.
          </p>
        </button>

        {/* Mode 3: Request from Nutritionist */}
        <button
          type="button"
          role="tab"
          aria-selected={plannerMode === 'request'}
          className={`planner-mode-card${plannerMode === 'request' ? ' active' : ''}`}
          onClick={() => setPlannerMode('request')}
        >
          <div className="planner-mode-card-header">
            <div className="planner-mode-icon-title">
              <UserCheck size={20} color="#8B5CF6" />
              <span>Request Plan</span>
            </div>
            {plannerMode === 'request' && <span className="planner-mode-badge" style={{ background: '#8B5CF6' }}>Active</span>}
          </div>
          <p className="planner-mode-desc">
            Ask our clinical nutritionists to design a bespoke meal plan for your specific medical goals.
          </p>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          MODE 1: AUTO-GENERATED MEAL PLAN (+ PDF EXPORT)
         ═══════════════════════════════════════════════════════════════ */}
      {plannerMode === 'auto' && !(healthProfile && (healthProfile.weight || healthProfile.height || healthProfile.dailyCalorieTarget || healthProfile.calorieTarget)) && (
        <div className="card" style={{ padding: '2rem', textAlign: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.5rem', color: '#1B4332', fontSize: '1.25rem' }}>
            Complete Your Health Profile First
          </h2>
          <p style={{ maxWidth: 520, margin: '0 auto 1.25rem', color: '#4B5563', fontSize: '0.92rem', lineHeight: 1.6 }}>
            Before FitBite can generate a safe, personalized 7-day meal plan, we need your <strong>weight, height, allergies, medical conditions, and calorie target</strong>.
          </p>
          <Link to="/health-profile" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            Set Up Health Profile →
          </Link>
        </div>
      )}

      {plannerMode === 'auto' && Boolean(healthProfile && (healthProfile.weight || healthProfile.height || healthProfile.dailyCalorieTarget || healthProfile.calorieTarget)) && (
        <div>
          {/* Weekly Monday Health Reassessment Banner / Status Strip */}
          {(() => {
            const { weekStartDate, weekEndDate } = getWeekBoundsMYT();
            const due = isWeeklyReassessmentDue(healthProfile, weekStartDate);
            const assessed = assessHealthProfile(healthProfile);
            return due ? (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.85rem',
                  padding: '1rem 1.25rem',
                  marginBottom: '1.15rem',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #ECFDF5 0%, #FEF3C7 100%)',
                  border: '1.5px solid #10B981',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#065F46' }}>
                    Monday Weekly Health Reassessment Due · {formatShortDate(weekStartDate)} – {formatShortDate(weekEndDate)}
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#14532D', marginTop: '0.15rem' }}>
                    Review &amp; update your latest weight ({healthProfile.weight} kg → ?) and health restrictions before generating this week&apos;s adaptive meal plan.
                  </div>
                </div>
                <button
                  type="button"
                  id="open-weekly-reassess-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => setReassessModalOpen(true)}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  Update Weekly Health Info →
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  padding: '0.75rem 1.1rem',
                  marginBottom: '1.1rem',
                  borderRadius: '12px',
                  background: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.84rem', color: '#14532D' }}>
                  <span className="badge badge-success" style={{ fontWeight: 700 }}>
                    Week Assessed ✓
                  </span>
                  <span>
                    <strong>Latest Weight:</strong> {healthProfile.weight} kg
                  </span>
                  <span>·</span>
                  <span>
                    <strong>Latest BMI:</strong> {assessed.bmi} ({assessed.ageAppropriateStatus})
                  </span>
                  {healthProfile.lastAssessedDate && (
                    <>
                      <span>·</span>
                      <span style={{ color: '#166534' }}>
                        Updated {formatShortDate(healthProfile.lastAssessedDate)}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setReassessModalOpen(true)}
                  style={{ fontWeight: 700, color: '#15803D' }}
                >
                  Review / Update Weight
                </button>
              </div>
            );
          })()}

          {/* Controls Hero */}
          <div className="auto-plan-hero">
            <div className="auto-plan-hero-header">
              <div className="auto-plan-title-wrap">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0 }}>Adaptive Weekly Meal Plan</h2>
                  {autoPlan && isPlanConfirmed && (
                    <span className="badge badge-success" style={{ fontSize: '0.73rem', fontWeight: 700 }}>
                      ✓ Confirmed Active Plan {autoPlan.weekStartDate ? `· ${formatShortDate(autoPlan.weekStartDate)} – ${formatShortDate(autoPlan.weekEndDate)}` : ''}
                    </span>
                  )}
                  {autoPlan && !isPlanConfirmed && (
                    <span className="badge badge-warning" style={{ fontSize: '0.73rem', fontWeight: 700 }}>
                      Draft Preview {autoPlan.weekStartDate ? `· ${formatShortDate(autoPlan.weekStartDate)} – ${formatShortDate(autoPlan.weekEndDate)}` : '· Review & Confirm'}
                    </span>
                  )}
                </div>
                <p style={{ marginTop: '0.3rem' }}>
                  Personalized 7-day schedule using verified Food Database items evaluated against your latest BMI, dietary preferences, medical conditions, and restrictions.
                </p>
              </div>
              {autoPlan && (
                <div className="auto-plan-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    id="export-pdf-btn"
                    className="btn btn-primary"
                    onClick={handleExportAutoPlanPDF}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: '#059669', borderColor: '#059669' }}
                  >
                    <Download size={16} />
                    <span>Download / Print PDF</span>
                  </button>

                  {/* Stage 2 ONLY: Confirm Meal Plan button disappears permanently once confirmed! */}
                  {!isPlanConfirmed && (
                    <button
                      type="button"
                      id="confirm-telegram-btn"
                      className="btn btn-primary"
                      onClick={handleConfirmAndSendTelegram}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
                    >
                      <CheckCircle size={16} />
                      <span>Confirm Meal Plan</span>
                    </button>
                  )}

                  {/* Delete / Reset button to clear current plan and start fresh */}
                  <button
                    type="button"
                    id="reset-weekly-plan-btn"
                    className="btn btn-outline"
                    onClick={() => setResetPlanConfirmOpen(true)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      color: '#DC2626',
                      borderColor: '#FCA5A5',
                      background: '#FFF5F5',
                      fontWeight: 600,
                    }}
                  >
                    <Trash2 size={15} />
                    <span>{isPlanConfirmed ? 'Delete / Reset Plan' : 'Discard Draft'}</span>
                  </button>
                </div>
              )}
            </div>

            {autoPlan && isPlanConfirmed && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                  padding: '0.8rem 1.05rem',
                  marginTop: '0.85rem',
                  borderRadius: '10px',
                  background: '#ECFDF5',
                  border: '1px solid #86EFAC',
                  color: '#065F46',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <CheckCircle size={18} color="#16A34A" style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Locked &amp; Confirmed for This Week</strong>
                    {autoPlan.focus ? ` (${PLAN_FOCUS_OPTIONS.find((o) => o.id === autoPlan.focus)?.label || autoPlan.focus} · ${autoPlan.targetCalories || targetCalories} kcal/day)` : ''}.
                    {' '}You can still swap individual meals below, or click <strong>Delete / Reset Plan</strong> if you want to create a brand-new plan.
                    {!healthProfile?.telegramChatId && currentUser?.uid && (
                      <>
                        {' '}
                        <a
                          href={`https://t.me/FitBiteMealReminderBot?start=${currentUser.uid}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#0369A1', fontWeight: 700, textDecoration: 'underline' }}
                        >
                          Connect Telegram Bot →
                        </a>
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}

            {/* Notification when plan applied to calendar */}
            {appliedSuccess && (
              <div className="profile-inline-alert" style={{ marginTop: '0.85rem' }}>
                <div className="profile-inline-alert-main">
                  <CheckCircle size={18} color="#059669" />
                  <div>
                    <div className="profile-inline-alert-title">Applied to your Calendar!</div>
                    <div className="profile-inline-alert-desc">
                      All 7 days of meals have been loaded into your active Manual Calendar grid.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPlannerMode('manual')}
                  style={{ fontSize: '11px', textDecoration: 'underline' }}
                >
                  View in Manual Grid &rarr;
                </button>
              </div>
            )}

            {/* Config & Generation Controls — ONLY visible before confirming (Stage 1 & Stage 2 Draft)! */}
            {!isPlanConfirmed && (
              <div className="auto-plan-config-row" style={{ marginTop: '0.9rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="plan-focus-select" style={{ fontSize: '11px' }}>Dietary Focus</label>
                  <select
                    id="plan-focus-select"
                    className="form-select"
                    value={planFocus}
                    onChange={(e) => setPlanFocus(e.target.value)}
                  >
                    {PLAN_FOCUS_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label} — {opt.desc}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label" htmlFor="target-cals-input" style={{ fontSize: '11px', margin: 0 }}>Daily Calories (kcal)</label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={handleCalculateTargetFromProfile}
                      title="Calculate based on your BMR & TDEE from your Health Profile"
                      style={{ padding: '0 4px', fontSize: '10px', color: 'var(--color-primary)', fontWeight: 600 }}
                    >
                      Calculate Target
                    </button>
                  </div>
                  <input
                    id="target-cals-input"
                    type="number"
                    min="1000"
                    max="5000"
                    step="50"
                    className="form-input"
                    value={targetCalories}
                    onChange={(e) => setTargetCalories(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  id="regenerate-plan-btn"
                  className="btn btn-primary"
                  onClick={handleGenerateNewAutoPlan}
                  disabled={generatingWeekly}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', height: '42px', whiteSpace: 'nowrap' }}
                >
                  <RefreshCw size={15} />
                  <span>{generatingWeekly ? 'Generating...' : autoPlan ? 'Re-roll Draft Plan' : 'Generate Weekly Meal Plan'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Empty State when no plan generated yet (never silently auto-generated on open) */}
          {!autoPlan && (
            <div className="card" style={{ padding: '2.25rem 1.5rem', textAlign: 'center', marginBottom: '1.5rem', border: '1.5px dashed #86EFAC', background: '#F0FDF4' }}>
              <Calendar size={36} color="#15803D" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ margin: '0 0 0.4rem', color: '#14532D', fontSize: '1.15rem' }}>
                Ready to Generate This Week&apos;s Personalized Meal Plan
              </h3>
              <p style={{ maxWidth: 540, margin: '0 auto 1.15rem', color: '#374151', fontSize: '0.9rem', lineHeight: 1.55 }}>
                Confirm your latest weekly weight &amp; health profile, then click <strong>Generate Weekly Meal Plan</strong> to create a 7-day schedule using verified Food Database meals.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReassessModalOpen(true)}
                >
                  Review Health Info
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleGenerateNewAutoPlan}
                  disabled={generatingWeekly}
                >
                  <Sparkles size={15} style={{ marginRight: 5 }} />
                  {generatingWeekly ? 'Generating...' : 'Generate Weekly Meal Plan'}
                </button>
              </div>
            </div>
          )}

          {/* Macro Stats Bar */}
          {autoPlan?.weeklyStats && (
            <div className="auto-plan-macro-strip">
              <div className="auto-macro-card">
                <div className="auto-macro-label">Daily Avg Calories</div>
                <div className="auto-macro-value">{autoPlan.weeklyStats.avgCalories} <span style={{ fontSize: '12px', fontWeight: 500 }}>kcal</span></div>
              </div>
              <div className="auto-macro-card">
                <div className="auto-macro-label">Daily Avg Protein</div>
                <div className="auto-macro-value" style={{ color: '#2563EB' }}>{autoPlan.weeklyStats.avgProtein}g</div>
              </div>
              <div className="auto-macro-card">
                <div className="auto-macro-label">Daily Avg Carbs</div>
                <div className="auto-macro-value" style={{ color: '#D97706' }}>{autoPlan.weeklyStats.avgCarbs}g</div>
              </div>
              <div className="auto-macro-card">
                <div className="auto-macro-label">Daily Avg Fat</div>
                <div className="auto-macro-value" style={{ color: '#DC2626' }}>{autoPlan.weeklyStats.avgFat}g</div>
              </div>
            </div>
          )}

          {/* Sub-tabs to avoid long scrolling */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {[
              { id: 'today', label: "Today's Meals", hideWhenEmpty: true },
              { id: 'dayByDay', label: 'Day-by-Day View', hideWhenEmpty: true },
              { id: 'week', label: '7-Day Schedule', hideWhenEmpty: true },
              { id: 'grocery', label: 'Grocery List', hideWhenEmpty: true },
              { id: 'history', label: `Plan History${historyPlans.length > 0 ? ` (${historyPlans.length})` : ''}`, hideWhenEmpty: false },
            ]
              .filter((t) => Boolean(autoPlan) || !t.hideWhenEmpty)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn btn-sm ${autoSubTab === t.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAutoSubTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
          </div>

          {/* Day-by-Day View */}
          {autoSubTab === 'dayByDay' && autoPlan?.days && (() => {
            const activeDayObj = autoPlan.days.find((d) => d.day === selectedDayTab) || autoPlan.days[0];
            return (
              <div className="card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1.1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--color-border)' }}>
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`btn btn-xs ${selectedDayTab === day ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setSelectedDayTab(day)}
                    >
                      {day}
                    </button>
                  ))}
                </div>
                {activeDayObj && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#1B4332' }}>
                          {activeDayObj.day} Meal Details
                        </h3>
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                          Protein: {activeDayObj.totals?.protein || 0}g · Carbs: {activeDayObj.totals?.carbs || 0}g · Fat: {activeDayObj.totals?.fat || 0}g
                        </span>
                      </div>
                      <span className="badge badge-success" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                        Day Total: {activeDayObj.totals?.calories || 0} kcal
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.85rem' }}>
                      {MEAL_TYPES.map((type) => {
                        const m = activeDayObj.meals?.[type];
                        const statusLabel = m?.suitabilityStatus === 'caution' ? 'Caution' : 'Recommended';
                        const badgeCls = m?.suitabilityStatus === 'caution' ? 'badge-warning' : 'badge-success';
                        return (
                          <div key={type} style={{ background: '#FAFAFA', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                              <span className="auto-meal-tag">{type}</span>
                              {m?.name && (
                                <span className={`badge ${badgeCls}`} style={{ fontSize: '0.68rem' }}>
                                  {statusLabel}{m?.suitabilityScore ? ` (${m.suitabilityScore})` : ''}
                                </span>
                              )}
                            </div>
                            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--color-text)', lineHeight: 1.35 }}>
                              {m?.name || '—'}
                            </div>
                            {m?.name && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                                <strong>{m.calories} kcal</strong> · P: {m.protein}g · C: {m.carbs}g · F: {m.fat}g
                                {m.servings ? ` · ${m.servings}` : ''}
                              </div>
                            )}
                            {m?.name && (
                              <div style={{ display: 'flex', gap: '0.35rem', marginTop: 'auto', paddingTop: '0.45rem', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-xs"
                                  onClick={() => handleLogMealToIntake(m, type)}
                                  style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}
                                >
                                  <BookOpen size={11} /> + Log
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-xs"
                                  onClick={() => handleSwapMeal(activeDayObj.day, type)}
                                  title={`Replace ${type} with another suitable Food Database item`}
                                >
                                  <RefreshCw size={11} style={{ marginRight: 3 }} /> Replace
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() => setWhyModal(getMealExplanation(m.name, m))}
                                >
                                  Why?
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* Previous Weekly Meal Plan History Tab */}
          {autoSubTab === 'history' && (
            <div className="card" style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#1B4332' }}>
                    Weekly Meal Plan History
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                    Previous weekly meal plans are preserved automatically with the exact health profile snapshot used at generation time.
                  </p>
                </div>
                {autoPlan && (
                  <span className="badge badge-success" style={{ fontSize: '0.75rem' }}>
                    Current Active Week: {autoPlan.weekStartDate ? `${formatShortDate(autoPlan.weekStartDate)} – ${formatShortDate(autoPlan.weekEndDate)}` : 'Active'}
                  </span>
                )}
              </div>

              {historyPlans.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.9rem', background: '#F9FAFB', borderRadius: '10px' }}>
                  No archived previous weekly plans yet. Each time you generate a new week&apos;s plan, your earlier week is safely archived here without being overwritten.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {historyPlans.map((hp) => {
                    const snap = hp.healthProfileSnapshot || {};
                    const isExpanded = expandedHistoryId === hp.id;
                    return (
                      <div key={hp.id} style={{ border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1rem', background: '#FFFFFF' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: '0.95rem', color: '#111827' }}>
                                Week of {formatShortDate(hp.weekStartDate)} – {formatShortDate(hp.weekEndDate)}
                              </strong>
                              <span className="badge" style={{ background: '#F3F4F6', color: '#374151', fontSize: '0.7rem' }}>
                                Archived
                              </span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: '0.2rem' }}>
                              Generated: {hp.generatedDate ? new Date(hp.generatedDate).toLocaleString('en-MY') : '—'}
                              {hp.focus ? ` · Focus: ${hp.focus}` : ''}
                              {hp.weeklyStats?.avgCalories ? ` · Avg ${hp.weeklyStats.avgCalories} kcal/day` : ''}
                            </div>
                            {(snap.weight || snap.bmi) && (
                              <div style={{ fontSize: '0.78rem', color: '#065F46', background: '#F0FDF4', padding: '0.35rem 0.65rem', borderRadius: '8px', marginTop: '0.45rem', display: 'inline-block' }}>
                                <strong>Health Snapshot:</strong>{' '}
                                {snap.weight ? `${snap.weight} kg` : ''}{' '}
                                {snap.bmi ? `· BMI ${snap.bmi} (${snap.ageAppropriateStatus || snap.bmiCategory || ''})` : ''}
                                {snap.medicalConditions?.length > 0 ? ` · Conditions: ${snap.medicalConditions.join(', ')}` : ''}
                                {snap.allergies?.length > 0 ? ` · Restrictions: ${snap.allergies.join(', ')}` : ''}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            onClick={() => setExpandedHistoryId(isExpanded ? null : hp.id)}
                          >
                            {isExpanded ? 'Hide Meals' : 'View 7-Day Meals'}
                          </button>
                        </div>

                        {isExpanded && Array.isArray(hp.days || hp.dailyMeals) && (
                          <div style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--color-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                            {(hp.days || hp.dailyMeals).map((dObj) => (
                              <div key={dObj.day} style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '0.7rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.84rem', color: '#1B4332', marginBottom: '0.4rem' }}>
                                  <span>{dObj.day}</span>
                                  <span>{dObj.totals?.calories || 0} kcal</span>
                                </div>
                                {MEAL_TYPES.map((mt) => {
                                  const m = dObj.meals?.[mt];
                                  return (
                                    <div key={mt} style={{ fontSize: '0.76rem', marginBottom: '0.28rem', lineHeight: 1.35 }}>
                                      <strong style={{ color: '#374151' }}>{mt}:</strong>{' '}
                                      <span style={{ color: '#4B5563' }}>{m?.name || '—'}</span>{' '}
                                      {m?.calories ? <span style={{ color: '#6B7280' }}>({m.calories} kcal)</span> : null}
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Today's Meals Spotlight */}
          {autoSubTab === 'today' && (() => {
            const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
            const todayWeekday = dayNames[mytNow.getUTCDay()];
            const todayObj = autoPlan?.days?.find((d) => d.day === todayWeekday) || autoPlan?.days?.[0];
            if (!todayObj) return null;
            return (
              <div className="card" style={{ marginBottom: '1.5rem', border: '2px solid var(--color-primary)', background: 'linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 100%)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="badge badge-success" style={{ fontWeight: 700 }}>TODAY</span>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#1B4332' }}>
                      {todayObj.day}&apos;s Menu
                    </h3>
                  </div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary-dark)' }}>
                    {todayObj.totals.calories} / {targetCalories} kcal
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  {MEAL_TYPES.map((type) => {
                    const m = todayObj.meals[type];
                    return (
                      <div key={type} style={{ background: '#FFFFFF', border: '1px solid var(--color-border)', borderRadius: '10px', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="auto-meal-tag">{type}</span>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>{m?.calories || 0} kcal</span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-text)', lineHeight: 1.3 }}>
                          {m?.name || '—'}
                        </div>
                        {m?.name && (
                          <div style={{ display: 'flex', gap: '0.35rem', marginTop: 'auto', paddingTop: '0.35rem' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              onClick={() => handleLogMealToIntake(m, type)}
                              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}
                            >
                              <BookOpen size={11} /> + Log
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => setWhyModal(getMealExplanation(m.name, m))}
                              title="Why is this food recommended?"
                            >
                              Why?
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => handleSwapMeal(todayObj.day, type)}
                              title={`Swap ${type}`}
                            >
                              <RefreshCw size={11} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* 7-Day Cards Grid */}
          {autoSubTab === 'week' && (
            <>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-text)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Calendar size={18} color="var(--color-primary)" />
                <span>7-Day Meal Schedule</span>
              </h3>

              <div className="auto-days-grid">
                {autoPlan?.days?.slice((autoPlanPage - 1) * AUTO_PLAN_PAGE_SIZE, autoPlanPage * AUTO_PLAN_PAGE_SIZE).map((dayObj) => {
                  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                  const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
                  const isToday = dayObj.day === dayNames[mytNow.getUTCDay()];
                  return (
                    <div key={dayObj.day} className="auto-day-card" style={isToday ? { border: '2px solid var(--color-primary)' } : undefined}>
                      <div className="auto-day-header">
                        <span className="auto-day-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          {dayObj.day}
                          {isToday && <span className="badge badge-success" style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>TODAY</span>}
                        </span>
                        <span className="auto-day-cals">{dayObj.totals.calories} kcal</span>
                      </div>
                      <div className="auto-day-meals-list">
                        {MEAL_TYPES.map((type) => {
                          const m = dayObj.meals[type];
                          return (
                            <div key={type} className="auto-meal-row" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.4rem', minWidth: 0 }}>
                              <div style={{ minWidth: 0, width: '100%' }}>
                                <span className="auto-meal-tag">{type}</span>
                                <span className="auto-meal-title" style={{ display: 'block', whiteSpace: 'normal', wordBreak: 'break-word', lineHeight: 1.35, marginTop: '0.2rem' }}>{m?.name || '—'}</span>
                                <span className="auto-meal-meta" style={{ display: 'block', marginTop: '0.15rem', whiteSpace: 'normal' }}>
                                  {m?.calories} kcal • P: {m?.protein}g • C: {m?.carbs}g • F: {m?.fat}g
                                </span>
                              </div>
                              {m?.name && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    onClick={() => setWhyModal(getMealExplanation(m.name, m))}
                                    title="Why is this food recommended?"
                                    style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem', color: '#2D6A4F', fontWeight: 600 }}
                                  >
                                    Why?
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    onClick={() => handleSwapMeal(dayObj.day, type)}
                                    title={`Swap/Shuffle another healthy ${type} option`}
                                    style={{ padding: '0.25rem 0.4rem', fontSize: '0.72rem', color: '#6B7280' }}
                                  >
                                    <RefreshCw size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-xs"
                                    onClick={() => handleLogMealToIntake(m, type)}
                                    title={`Log ${m.name} to today's food log`}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', padding: '0.25rem 0.5rem', fontSize: '0.72rem' }}
                                  >
                                    <BookOpen size={11} /> + Log
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {autoPlan?.days?.length > AUTO_PLAN_PAGE_SIZE && (
                <div style={{ marginTop: '1.25rem' }}>
                  <Pagination
                    currentPage={autoPlanPage}
                    totalPages={Math.ceil(autoPlan.days.length / AUTO_PLAN_PAGE_SIZE)}
                    totalItems={autoPlan.days.length}
                    pageSize={AUTO_PLAN_PAGE_SIZE}
                    onPageChange={setAutoPlanPage}
                    itemLabel="days"
                  />
                </div>
              )}

            </>
          )}

          {/* Grocery Shopping Checklist */}
          {autoSubTab === 'grocery' && autoPlan?.groceryList && (() => {
            const totalGrocery = autoPlan.groceryList.reduce((acc, c) => acc + c.items.length, 0);
            const checkedCount = autoPlan.groceryList.reduce(
              (acc, c) => acc + c.items.filter((item) => checkedGrocery[`${c.category}-${item}`]).length,
              0
            );
            function handleCopyGroceryList() {
              const lines = autoPlan.groceryList.map(
                (c) => `${c.category}:\n${c.items.map((i) => `- [${checkedGrocery[`${c.category}-${i}`] ? 'x' : ' '}] ${i}`).join('\n')}`
              );
              navigator.clipboard?.writeText(lines.join('\n\n'));
              setLogToast('Grocery list copied to clipboard!');
              setTimeout(() => setLogToast(''), 3000);
            }
            return (
              <div className="grocery-checklist-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-primary-dark)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span>Weekly Grocery Shopping Checklist</span>
                      <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                        {checkedCount}/{totalGrocery} checked
                      </span>
                    </h3>
                    <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: '0.2rem 0 0' }}>
                      Automatically compiled from your 7-day menu. Check off ingredients as you shop or copy for WhatsApp/Notes.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyGroceryList}
                    >
                      Copy List
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleExportAutoPlanPDF}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--color-primary)' }}
                    >
                      <Printer size={14} />
                      <span>Print Grocery List</span>
                    </button>
                  </div>
                </div>

                <div className="grocery-checklist-grid">
                  {autoPlan.groceryList.slice((groceryPage - 1) * GROCERY_PAGE_SIZE, groceryPage * GROCERY_PAGE_SIZE).map((cat) => (
                    <div key={cat.category} className="grocery-group-card">
                      <h4 className="grocery-group-title">{cat.category}</h4>
                      {cat.items.map((item) => (
                        <div
                          key={item}
                          className={`grocery-item-row${checkedGrocery[item] ? ' checked' : ''}`}
                          onClick={() => toggleGroceryCheck(item)}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checkedGrocery[item])}
                            onChange={() => toggleGroceryCheck(item)}
                            style={{ cursor: 'pointer' }}
                          />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {autoPlan.groceryList.length > GROCERY_PAGE_SIZE && (
                  <div style={{ marginTop: '1.25rem' }}>
                    <Pagination
                      currentPage={groceryPage}
                      totalPages={Math.ceil(autoPlan.groceryList.length / GROCERY_PAGE_SIZE)}
                      totalItems={autoPlan.groceryList.length}
                      pageSize={GROCERY_PAGE_SIZE}
                      onPageChange={setGroceryPage}
                      itemLabel="categories"
                    />
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODE 2: MANUAL PLANNER (INTERACTIVE GRID)
         ═══════════════════════════════════════════════════════════════ */}
      {plannerMode === 'manual' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
              Click any slot to assign wholesome foods, or remove unwanted items.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {items.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearManualPlan}
                  style={{ color: 'var(--color-danger)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <X size={14} />
                  <span>Clear Week</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportManualPlanPDF}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <FileText size={14} />
                <span>Export Active Plan as PDF</span>
              </button>
            </div>
          </div>

          <div className="meal-planner-scroll-wrap">
            <div
              className="meal-planner-grid"
              style={{ gridTemplateColumns: `90px repeat(${DAYS.length}, 1fr)` }}
            >
              {/* Header row */}
              <div className="meal-planner-header" />
              {DAYS.map((d) => (
                <div key={d} className="meal-planner-header">{d.slice(0, 3)}</div>
              ))}

              {/* Meal rows */}
              {MEAL_TYPES.map((mealType) => (
                <React.Fragment key={mealType}>
                  <div className="meal-planner-row-label">{mealType}</div>
                  {DAYS.map((day) => {
                    const cellItems = getItems(day, mealType);
                    return (
                      <div
                        key={`${day}-${mealType}`}
                        className="meal-planner-cell"
                        onClick={() => openModal(day, mealType)}
                        title={`Add ${mealType} for ${day}`}
                        role="button"
                        aria-label={`Add ${mealType} for ${day}`}
                        tabIndex={0}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openModal(day, mealType)}
                      >
                        {cellItems.map((item) => (
                          <div key={item.id} className="meal-item" onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.25rem' }}>
                              <span style={{ flex: 1 }}>{item.foodName}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={(e) => { e.stopPropagation(); handleLogMealToIntake(item, mealType); }}
                                  title={`Log ${item.foodName} to today's ${mealType}`}
                                  style={{ padding: '0 0.25rem', fontSize: '0.68rem', color: 'var(--color-primary)', lineHeight: 1 }}
                                >
                                  +Log
                                </button>
                                <button
                                  type="button"
                                  className="meal-item-remove"
                                  onClick={() => requestRemove(item)}
                                  title="Remove from plan"
                                  aria-label={`Remove ${item.foodName}`}
                                >
                                  <X size={10} />
                                </button>
                              </div>
                            </div>
                            <span style={{ opacity: 0.7 }}>
                              {Math.round((item.calories || 0) * (item.quantity || 1))} kcal
                              {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                            </span>
                          </div>
                        ))}
                        {cellItems.length === 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                            <PlusCircle size={14} className="planner-add-cue" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}

              {/* Day Daily Total Summary Row */}
              <div className="meal-planner-row-label" style={{ fontWeight: 700, background: 'var(--color-bg-secondary)', borderTop: '2px solid var(--color-border)' }}>
                Daily Total
              </div>
              {DAYS.map((day) => {
                const dayItems = items.filter((i) => i.dayOfWeek === day);
                const dayCals = dayItems.reduce((acc, i) => acc + ((i.calories || 0) * (i.quantity || 1)), 0);
                return (
                  <div
                    key={`total-${day}`}
                    style={{
                      padding: '0.5rem',
                      textAlign: 'center',
                      background: 'var(--color-bg-secondary)',
                      borderTop: '2px solid var(--color-border)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      color: dayCals > 0 ? 'var(--color-primary-dark)' : 'var(--color-text-muted)',
                    }}
                  >
                    {Math.round(dayCals)} <span style={{ fontSize: '0.7rem', fontWeight: 500 }}>kcal</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODE 3: REQUEST MEAL PLAN FROM NUTRITIONIST
         ═══════════════════════════════════════════════════════════════ */}
      {plannerMode === 'request' && (
        <div className="request-dietitian-layout">
          {/* Consultation Request Form */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Request Professional Meal Plan</h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                  A certified FitBite clinical nutritionist will personally analyze your health profile and formulate a tailored weekly meal plan.
                </p>
              </div>
            </div>

            {requestSuccess && (
              <div className="profile-inline-alert" style={{ margin: '1rem 0' }}>
                <div className="profile-inline-alert-main">
                  <CheckCircle size={18} color="#059669" />
                  <div>
                    <div className="profile-inline-alert-title">Request Submitted Successfully!</div>
                    <div className="profile-inline-alert-desc">
                      Your consultation request is now in queue. Our nutrition team typically prepares your plan within 24-48 hours.
                    </div>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmitRequest} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '1rem' }}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="request-goal">Primary Health &amp; Dietary Goal</label>
                  <select
                    id="request-goal"
                    className="form-select"
                    value={requestGoal}
                    onChange={(e) => setRequestGoal(e.target.value)}
                  >
                    <option value="Weight Loss & Calorie Deficit">Weight Loss &amp; Fat Reduction</option>
                    <option value="Lean Muscle Gain">Lean Muscle Building &amp; Hypertrophy</option>
                    <option value="Diabetes & Blood Sugar Control">Diabetes &amp; Glycemic Balance</option>
                    <option value="Heart Health & Low Sodium">Hypertension &amp; Low Sodium Cardiac</option>
                    <option value="Athletic Performance">Endurance &amp; Athletic Performance</option>
                    <option value="General Wellness">Gut Health &amp; General Wellness</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="request-duration">Plan Duration</label>
                  <select
                    id="request-duration"
                    className="form-select"
                    value={requestDuration}
                    onChange={(e) => setRequestDuration(e.target.value)}
                  >
                    <option value="1 Week">1 Week Plan</option>
                    <option value="2 Weeks">2 Weeks Progression Plan</option>
                    <option value="4 Weeks">4 Weeks Comprehensive Transformation</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="request-activity">Activity &amp; Exercise Frequency</label>
                <select
                  id="request-activity"
                  className="form-select"
                  value={requestActivity}
                  onChange={(e) => setRequestActivity(e.target.value)}
                >
                  <option value="Sedentary (Little to no exercise)">Sedentary (Desk job, minimal activity)</option>
                  <option value="Moderate (3-4 workouts/week)">Moderate (3-4 workout sessions per week)</option>
                  <option value="Active (5-6 workouts/week)">Active (Daily sports, lifting or intense exercise)</option>
                  <option value="Very Active / Athlete">Very Active / Competitive Athlete</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="request-notes">Special Instructions &amp; Dietary Preferences</label>
                <textarea
                  id="request-notes"
                  className="form-input"
                  rows={4}
                  placeholder="e.g. Doctor advised limiting sodium to 1500mg, prefer Malaysian dishes like ikan bakar or sup ayam, dislike mushrooms, prefer batch-cooking on Sundays..."
                  value={requestNotes}
                  onChange={(e) => setRequestNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                id="submit-meal-request-btn"
                className="btn btn-primary btn-lg"
                disabled={requestSubmitting}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
              >
                {requestSubmitting ? (
                  <>
                    <span className="spinner" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <Send size={16} />
                    <span>Submit Request to Nutritionist</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Past Requests / Status Tracker Sidebar */}
          <div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title" style={{ fontSize: '0.95rem' }}>My Consultation Requests</h3>
              </div>
              {pastRequests.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                  <Clock size={24} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                  <div>No pending requests.</div>
                  <div style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>Fill out the form to request your first personalized plan!</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {pastRequests.map((req) => (
                    <div key={req.id} style={{ border: '1px solid var(--color-border)', borderRadius: '8px', padding: '0.85rem', background: '#F9FAFB' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{req.duration} Plan</span>
                        <span className={`request-status-badge request-status-${req.status || 'pending'}`}>
                          {req.status === 'ready' ? 'Ready' : req.status === 'in_progress' ? 'In Progress' : 'Pending Review'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-primary-dark)', fontWeight: 600 }}>{req.goal}</div>
                      {req.notes && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.3rem', fontStyle: 'italic' }}>
                          "{req.notes.slice(0, 75)}{req.notes.length > 75 ? '...' : ''}"
                        </div>
                      )}
                      <div style={{ fontSize: '10px', color: '#9CA3AF', marginTop: '0.4rem' }}>
                        Submitted {new Date(req.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Dietitian Service Card */}
            <div className="card" style={{ marginTop: '1rem', background: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)', borderColor: '#BFDBFE' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <UserCheck size={18} color="#1D4ED8" />
                <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#1E40AF' }}>Clinical Team Guarantee</span>
              </div>
              <p style={{ fontSize: '0.8rem', color: '#1E3A8A', margin: 0, lineHeight: 1.5 }}>
                Every requested plan is vetted against your medical conditions, BMI metrics, and allergens by certified health professionals.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Add Food Modal (for Manual Mode) ────────────────────────── */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Add food — {modalSlot.mealType} on {modalSlot.day}</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setModalOpen(false)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label" htmlFor="food-select">Select food</label>
                <select id="food-select" className="form-select" value={selectedFood} onChange={(e) => setSelectedFood(e.target.value)}>
                  <option value="">-- Choose a food --</option>
                  {foods.map((f) => (
                    <option key={f.id} value={f.id}>{f.name} ({f.calories} kcal)</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="qty-input">Quantity / Servings</label>
                <input id="qty-input" type="number" min="0.5" step="0.5" className="form-input" style={{ maxWidth: 120 }}
                  value={quantity} onChange={e => setQuantity(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
              <button
                id="add-meal-item-btn"
                className="btn btn-primary"
                onClick={addItem}
                disabled={!selectedFood}
                title={!selectedFood ? 'Please select a food first' : 'Add to plan'}
              >
                Add to Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Login Modal ────────────────────────────────────────────── */}
      {loginModalOpen && (
        <div className="modal-overlay" onClick={() => setLoginModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <span className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#1B4332' }}>
                <Lock size={18} color="#2D6A4F" /> Plan Your Perfect Week
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => setLoginModalOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: '0.95rem', color: '#374151', lineHeight: 1.6 }}>
                Create a free account to save your personalised weekly meal plan, apply automated meal plans to your calendar, and request dietitian consultations.
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-ghost" onClick={() => setLoginModalOpen(false)}>Maybe later</button>
              <Link
                to="/login"
                state={{ from: location }}
                className="btn btn-primary"
                id="modal-login-btn"
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                Log In
              </Link>
            </div>
          </div>
        </div>
      )}
      {/* Why This Food Modal */}
      {whyModal && (
        <div className="confirm-dialog-overlay" onClick={() => setWhyModal(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="confirm-dialog-title">Why is this food recommended?</div>
            <div className="confirm-dialog-body">
              <p style={{ fontWeight: 700, color: '#1B4332', marginBottom: '0.35rem' }}>{whyModal.mealName}</p>
              <p style={{ fontSize: '0.85rem', color: '#4B5563', marginBottom: '0.75rem' }}>
                Included as a suitable meal option because:
              </p>
              <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
                {whyModal.reasons.length > 0 ? (
                  whyModal.reasons.map((r, i) => (
                    <li key={i} style={{ marginBottom: '0.4rem' }}>{r}</li>
                  ))
                ) : (
                  <li>
                    This meal fits your calorie target, has no recorded allergens based on available data, and provides a balanced macronutrient profile.
                  </li>
                )}
              </ul>
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-primary" onClick={() => setWhyModal(null)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Weekly Monday Health Reassessment Modal */}
      {reassessModalOpen && currentUser?.uid && (
        <WeeklyReassessmentModal
          uid={currentUser.uid}
          healthProfile={healthProfile}
          showGenerateCta={true}
          onClose={() => setReassessModalOpen(false)}
          onSaved={(updatedProf, opts) => {
            setHealthProfile(updatedProf);
            const assessed = assessHealthProfile(updatedProf);
            setTargetCalories(updatedProf.dailyCalorieTarget || assessed.recommendedCalories || 2000);
            setReassessModalOpen(false);
            if (opts?.triggerGenerate) {
              const { weekStartDate } = getWeekBoundsMYT();
              if (autoPlan && autoPlan.weekStartDate === weekStartDate) {
                setRegenerateConfirmOpen(true);
              } else {
                executeWeeklyPlanGeneration(updatedProf);
              }
            } else {
              setLogToast(`Weekly health profile updated! Latest BMI: ${updatedProf.bmi}.`);
              setTimeout(() => setLogToast(''), 4000);
            }
          }}
        />
      )}

      {/* Duplicate Same-Week Regeneration Confirmation Dialog */}
      {regenerateConfirmOpen && (
        <div className="confirm-dialog-overlay" onClick={() => setRegenerateConfirmOpen(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="confirm-dialog-title">Re-roll Draft Meal Plan?</div>
            <div className="confirm-dialog-body">
              Replace your current unconfirmed draft for <strong>{formatShortDate(getWeekBoundsMYT().weekStartDate)} – {formatShortDate(getWeekBoundsMYT().weekEndDate)}</strong> with a newly generated 7-day draft?
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setRegenerateConfirmOpen(false)}>
                Keep Current Draft
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => executeWeeklyPlanGeneration()}
                disabled={generatingWeekly}
              >
                {generatingWeekly ? 'Generating...' : 'Yes, Re-roll Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Reset Current Weekly Plan Confirmation Dialog */}
      {resetPlanConfirmOpen && (
        <div className="confirm-dialog-overlay" onClick={() => setResetPlanConfirmOpen(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="confirm-dialog-icon">
              <AlertTriangle size={22} color="#DC2626" />
            </div>
            <div className="confirm-dialog-title">
              {isPlanConfirmed ? 'Delete & Reset This Week’s Meal Plan?' : 'Discard Draft Meal Plan?'}
            </div>
            <div className="confirm-dialog-body">
              {isPlanConfirmed ? (
                <>
                  This will remove your current week&apos;s confirmed meal plan
                  {autoPlan?.weekStartDate ? ` (${formatShortDate(autoPlan.weekStartDate)} – ${formatShortDate(autoPlan.weekEndDate)})` : ''} and unlock the generator so you can configure and create a new weekly plan.
                  <br /><br />
                  <span style={{ fontSize: '0.82rem', color: '#065F46' }}>
                    ✓ Your archived previous weeks in <strong>Plan History</strong> will remain safely preserved.
                  </span>
                </>
              ) : (
                <>This will discard your current unconfirmed draft so you can configure and generate a fresh weekly plan.</>
              )}
            </div>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setResetPlanConfirmOpen(false)}
                disabled={resettingPlan}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleResetCurrentPlanConfirmed}
                disabled={resettingPlan}
              >
                {resettingPlan ? 'Resetting...' : isPlanConfirmed ? 'Yes, Delete & Reset' : 'Yes, Discard Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Replace Meal Modal (Pick from Suitable Food Database Items) */}
      {replaceModalTarget && (() => {
        const catalog = (foods && foods.length > 0) ? foods : syncAndGetFoodCatalog();
        const options = getSuitableReplacementFoods({
          mealType: replaceModalTarget.mealType,
          healthProfile: healthProfile || {},
          databaseFoods: catalog,
          focus: planFocus,
          excludeFoodName: replaceModalTarget.currentMeal?.name || '',
          evaluateFn: evaluateFood,
        });
        return (
          <div className="modal-overlay" onClick={() => setReplaceModalTarget(null)} style={{ zIndex: 1100 }}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: '95%', maxHeight: '85vh', overflowY: 'auto' }}>
              <div className="modal-header" style={{ borderBottom: '1px solid var(--color-border)' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-primary)' }}>
                    Replace {replaceModalTarget.dayName} · {replaceModalTarget.mealType}
                  </div>
                  <span className="modal-title" style={{ display: 'block', marginTop: '0.15rem' }}>
                    Choose a Suitable Food Database Alternative
                  </span>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => setReplaceModalTarget(null)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {replaceModalTarget.currentMeal?.name && (
                  <div style={{ fontSize: '0.82rem', color: '#4B5563', background: '#F9FAFB', padding: '0.6rem 0.85rem', borderRadius: '8px' }}>
                    Current: <strong>{replaceModalTarget.currentMeal.name}</strong> ({replaceModalTarget.currentMeal.calories} kcal)
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    Showing {options.length} clinically suitable Food Database options (Avoid items excluded):
                  </span>
                  <button type="button" className="btn btn-secondary btn-xs" onClick={handleQuickShuffleReplacement}>
                    <RefreshCw size={11} style={{ marginRight: 4 }} /> Quick Random Swap
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '46vh', overflowY: 'auto', paddingRight: '0.2rem' }}>
                  {options.map((opt) => (
                    <div
                      key={opt.foodId || opt.name}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.7rem 0.85rem',
                        borderRadius: '10px',
                        border: '1px solid var(--color-border)',
                        background: '#FFFFFF',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.88rem', color: '#111827' }}>{opt.name}</strong>
                          <span
                            className={`badge ${opt.suitabilityStatus === 'caution' ? 'badge-warning' : 'badge-success'}`}
                            style={{ fontSize: '0.68rem' }}
                          >
                            {opt.suitabilityStatus === 'caution' ? 'Caution' : 'Recommended'} ({opt.suitabilityScore})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#6B7280', marginTop: '0.2rem' }}>
                          {opt.calories} kcal · P: {opt.protein}g · C: {opt.carbs}g · F: {opt.fat}g · {opt.category}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => handleSelectReplacementFood(opt)}
                        style={{ flexShrink: 0 }}
                      >
                        Select
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
