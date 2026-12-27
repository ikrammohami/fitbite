import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { getTodayMYT } from './mealSchedule';
import { assessHealthProfile, calculateBMI } from './recommendationEngine';

/**
 * Compute Monday (weekStartDate) and Sunday (weekEndDate) in YYYY-MM-DD
 * for a given YYYY-MM-DD date string in Malaysia Time (UTC+8).
 */
export function getWeekBoundsMYT(dateStr = getTodayMYT()) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayOfWeek = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(dt);
  monday.setUTCDate(dt.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const fmt = (dateObj) => dateObj.toISOString().slice(0, 10);
  return {
    todayDate: dateStr,
    weekStartDate: fmt(monday),
    weekEndDate: fmt(sunday),
    isMonday: dayOfWeek === 1,
  };
}

/**
 * Format YYYY-MM-DD into a friendly readable label (e.g. "28 Dec 2026").
 */
export function formatShortDate(ymd) {
  if (!ymd || typeof ymd !== 'string') return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Determine if the user should be prompted for their weekly Monday health reassessment.
 * Prompts at the beginning of every new week (Monday onwards) until the user confirms
 * their health profile for `currentWeekStartDate`.
 */
export function isWeeklyReassessmentDue(healthProfile, currentWeekStartDate = getWeekBoundsMYT().weekStartDate) {
  if (!healthProfile) return false;
  const hasBaseMetrics = Boolean(healthProfile.height && healthProfile.weight);
  if (!hasBaseMetrics) return false; // Initial onboarding handles brand-new empty profiles

  const lastWeek = healthProfile.lastAssessedWeek || '';
  if (!lastWeek) return true;
  return lastWeek < currentWeekStartDate;
}

/**
 * Save updated weekly health reassessment (latest weight, auto-calculated BMI, conditions,
 * allergies/restrictions, preferences, and assessment date) to localStorage and Firestore.
 */
export async function saveWeeklyHealthReassessment(uid, existingProfile = {}, updates = {}) {
  if (!uid) throw new Error('Authenticated user ID is required.');

  const { todayDate, weekStartDate } = getWeekBoundsMYT();
  const height = parseFloat(updates.height ?? existingProfile.height);
  const weight = parseFloat(updates.weight ?? existingProfile.weight);
  const age = parseInt(updates.age ?? existingProfile.age ?? 25, 10);

  if (!height || height <= 0 || !weight || weight <= 0) {
    throw new Error('Valid height and weight are required to calculate BMI.');
  }

  const bmi = calculateBMI(weight, height);
  const mergedDraft = {
    ...existingProfile,
    ...updates,
    height,
    weight,
    age,
    bmi,
  };

  const assessment = assessHealthProfile(mergedDraft);
  const prevHistory = Array.isArray(existingProfile.assessmentHistory)
    ? existingProfile.assessmentHistory
    : [];

  const historyEntry = {
    assessedDate: todayDate,
    weekStartDate,
    weight,
    height,
    bmi,
    bmiCategory: assessment.bmiCategory,
    ageAppropriateStatus: assessment.ageAppropriateStatus,
  };

  // Replace entry if reassessing within the exact same week, otherwise prepend (keep last 24 weeks)
  const filteredHistory = prevHistory.filter((h) => h.weekStartDate !== weekStartDate);
  const updatedProfile = {
    ...mergedDraft,
    bmi,
    bmiCategory: assessment.bmiCategory,
    dailyCalorieTarget: mergedDraft.dailyCalorieTarget || assessment.recommendedCalories,
    lastAssessedDate: todayDate,
    lastAssessedWeek: weekStartDate,
    assessmentHistory: [historyEntry, ...filteredHistory].slice(0, 24),
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(`fitbite_healthProfile_${uid}`, JSON.stringify(updatedProfile));

  try {
    await Promise.race([
      setDoc(
        doc(db, 'healthProfiles', uid),
        {
          ...updatedProfile,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2000)),
    ]);
  } catch (err) {
    console.warn('Weekly reassessment Firestore sync deferred, cached locally:', err.message);
  }

  window.dispatchEvent(new CustomEvent('fitbite:health-profile-updated', { detail: { uid, profile: updatedProfile } }));
  return { profile: updatedProfile, assessment };
}

function getLocalWeeklyHistoryKey(uid) {
  return `fitbite_weeklyPlansHistory_${uid}`;
}

function readLocalPlans(uid) {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(getLocalWeeklyHistoryKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function writeLocalPlans(uid, plans) {
  if (!uid) return;
  try {
    localStorage.setItem(getLocalWeeklyHistoryKey(uid), JSON.stringify(plans));
    const active = plans.find((p) => p.planStatus === 'active') || null;
    if (active) {
      localStorage.setItem(`fitbite_autoPlan_${uid}`, JSON.stringify(active));
    } else {
      localStorage.removeItem(`fitbite_autoPlan_${uid}`);
    }
  } catch {}
}

/**
 * Load all Adaptive Weekly Meal Plans for `uid` from Firestore `mealPlans` + localStorage cache.
 * Never auto-generates a new plan on open.
 */
export async function loadUserWeeklyMealPlans(uid) {
  if (!uid) return { activePlan: null, historyPlans: [], allPlans: [] };

  let localPlans = readLocalPlans(uid);

  try {
    const snap = await Promise.race([
      getDocs(query(collection(db, 'mealPlans'), where('clientId', '==', uid))),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 1800)),
    ]);

    if (snap && !snap.empty) {
      const remoteAdaptive = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            ...data,
            firestoreId: d.id,
            id: data.id || d.id,
            days: data.days || data.dailyMeals || [],
            dailyMeals: data.dailyMeals || data.days || [],
          };
        })
        .filter(
          (p) =>
            p.planSource === 'adaptive_weekly' &&
            p.planStatus !== 'reset' &&
            p.planStatus !== 'deleted' &&
            Array.isArray(p.days) &&
            p.days.length > 0
        );

      if (remoteAdaptive.length > 0) {
        // Merge remote + local using canonical plan id so the same plan never duplicates
        const byCanonicalId = new Map();
        localPlans
          .filter((lp) => lp.planStatus !== 'reset' && lp.planStatus !== 'deleted')
          .forEach((lp) => {
            const key = lp.id || lp.firestoreId;
            if (key) byCanonicalId.set(key, lp);
          });
        remoteAdaptive.forEach((rp) => {
          const key = rp.id || rp.firestoreId;
          if (key) byCanonicalId.set(key, rp);
        });
        localPlans = Array.from(byCanonicalId.values());
      }
    }
  } catch (err) {
    console.warn('Weekly meal plans Firestore load skipped, using local cache:', err.message);
  }

  // Sort newest first by weekStartDate, preferring confirmed plans, then generatedDate
  const sorted = [...localPlans]
    .filter((p) => p.planStatus !== 'reset' && p.planStatus !== 'deleted')
    .sort((a, b) => {
      const wCmp = String(b.weekStartDate || '').localeCompare(String(a.weekStartDate || ''));
      if (wCmp !== 0) return wCmp;
      const confCmp = (b.confirmed ? 1 : 0) - (a.confirmed ? 1 : 0);
      if (confCmp !== 0) return confCmp;
      return String(b.generatedDate || b.createdAt || '').localeCompare(String(a.generatedDate || a.createdAt || ''));
    });

  const { weekStartDate: currentWeekStartDate } = getWeekBoundsMYT();

  // Auto-archive any older-week active plans when a new Monday week arrives,
  // and ensure at most one active plan for the current week.
  let foundActive = false;
  const normalizedPlans = sorted.map((p) => {
    const isPastWeek = Boolean(p.weekStartDate && p.weekStartDate < currentWeekStartDate);
    if (p.planStatus === 'active' && isPastWeek) {
      if (p.firestoreId) {
        updateDoc(doc(db, 'mealPlans', p.firestoreId), {
          planStatus: 'archived',
          status: 'archived',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return { ...p, planStatus: 'archived', status: 'archived' };
    }
    if (p.planStatus === 'active' && !foundActive) {
      foundActive = true;
      return p;
    }
    if (p.planStatus === 'active' && foundActive) {
      return { ...p, planStatus: 'archived', status: 'archived' };
    }
    return { ...p, planStatus: p.planStatus || 'archived' };
  });

  // Deduplicate archived history to 1 clean plan per weekStartDate (keeping confirmed/newest)
  const activePlan = normalizedPlans.find((p) => p.planStatus === 'active') || null;
  const seenArchivedWeeks = new Set();
  const historyPlans = [];
  for (const p of normalizedPlans) {
    if (p === activePlan) continue;
    const wk = p.weekStartDate || p.id;
    if (seenArchivedWeeks.has(wk)) continue;
    seenArchivedWeeks.add(wk);
    historyPlans.push(p);
  }

  const dedupedAll = activePlan ? [activePlan, ...historyPlans] : historyPlans;
  writeLocalPlans(uid, dedupedAll);

  return {
    activePlan,
    historyPlans,
    allPlans: dedupedAll,
  };
}

/**
 * Save a newly generated weekly meal plan version to Firestore `mealPlans` and archive
 * any previous active weekly meal plans without overwriting or deleting history.
 */
export async function saveNewWeeklyMealPlanVersion({
  uid,
  generatedPlan,
  healthProfile,
  weekStartDate,
  weekEndDate,
}) {
  if (!uid || !generatedPlan) throw new Error('uid and generatedPlan are required');

  const assessment = assessHealthProfile(healthProfile || {});
  const nowIso = new Date().toISOString();

  const healthProfileSnapshot = {
    weight: parseFloat(healthProfile?.weight) || null,
    height: parseFloat(healthProfile?.height) || null,
    age: parseInt(healthProfile?.age, 10) || null,
    gender: healthProfile?.gender || 'male',
    bmi: assessment.bmi,
    bmiCategory: assessment.bmiCategory,
    ageAppropriateStatus: assessment.ageAppropriateStatus,
    dailyCalorieTarget: generatedPlan.targetCalories || assessment.recommendedCalories,
    medicalConditions: healthProfile?.medicalConditions || [],
    allergies: healthProfile?.allergies || [],
    dietaryPreferences: healthProfile?.dietaryPreferences || [],
    assessedDate: healthProfile?.lastAssessedDate || getTodayMYT(),
  };

  const existing = readLocalPlans(uid);

  // Separate unconfirmed same-week drafts (replace cleanly) from confirmed/past-week plans (preserve in history)
  const unconfirmedSameWeekDrafts = existing.filter(
    (p) => p.planStatus === 'active' && !p.confirmed && p.weekStartDate === weekStartDate
  );
  for (const draft of unconfirmedSameWeekDrafts) {
    if (draft.firestoreId) {
      deleteDoc(doc(db, 'mealPlans', draft.firestoreId)).catch(() => {});
    }
  }

  const keptExisting = existing.filter(
    (p) => !(p.planStatus === 'active' && !p.confirmed && p.weekStartDate === weekStartDate)
  );

  // Archive all previous active plans locally (never overwrite past weeks!)
  const archivedExisting = keptExisting.map((p) =>
    p.planStatus === 'active' ? { ...p, planStatus: 'archived', status: 'archived' } : p
  );

  const newPlanRecord = {
    ...generatedPlan,
    id: `weekly_${weekStartDate}_${Date.now()}`,
    userId: uid,
    clientId: uid, // compatible with existing firestore.rules & nutritionist queries
    planSource: 'adaptive_weekly',
    weekStartDate,
    weekEndDate,
    generatedDate: nowIso,
    healthProfileSnapshot,
    dailyMeals: generatedPlan.days,
    days: generatedPlan.days,
    confirmed: false,
    confirmedAt: null,
    planStatus: 'active',
    status: 'active',
  };

  // Archive prior active adaptive plans in Firestore (non-destructive update)
  for (const prev of keptExisting.filter((p) => p.planStatus === 'active' && p.firestoreId)) {
    updateDoc(doc(db, 'mealPlans', prev.firestoreId), {
      planStatus: 'archived',
      status: 'archived',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  // Save new weekly plan version to Firestore `mealPlans`
  try {
    const docRef = await Promise.race([
      addDoc(collection(db, 'mealPlans'), {
        ...newPlanRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ]);
    if (docRef?.id) {
      newPlanRecord.firestoreId = docRef.id;
    }
  } catch (err) {
    console.warn('Firestore weekly mealPlan save deferred, stored locally:', err.message);
  }

  const updatedAll = [newPlanRecord, ...archivedExisting];
  writeLocalPlans(uid, updatedAll);

  return {
    activePlan: newPlanRecord,
    historyPlans: archivedExisting,
    allPlans: updatedAll,
  };
}

/**
 * Update meals inside the currently active weekly plan (e.g., when user replaces a single meal)
 * without losing history or creating duplicate weeks.
 */
export async function updateActiveWeeklyMealPlan(uid, updatedPlan) {
  if (!uid || !updatedPlan) return updatedPlan;

  const existing = readLocalPlans(uid);
  const updatedWithSync = {
    ...updatedPlan,
    dailyMeals: updatedPlan.days,
    updatedAt: new Date().toISOString(),
  };

  const nextList = existing.some((p) => p.id === updatedPlan.id || (p.firestoreId && p.firestoreId === updatedPlan.firestoreId))
    ? existing.map((p) =>
        p.id === updatedPlan.id || (p.firestoreId && p.firestoreId === updatedPlan.firestoreId)
          ? updatedWithSync
          : p
      )
    : [updatedWithSync, ...existing];

  writeLocalPlans(uid, nextList);

  const fsId = updatedPlan.firestoreId || (!String(updatedPlan.id || '').startsWith('weekly_') && !String(updatedPlan.id || '').startsWith('plan_') ? updatedPlan.id : null);
  if (fsId) {
    updateDoc(doc(db, 'mealPlans', fsId), {
      days: updatedPlan.days,
      dailyMeals: updatedPlan.days,
      weeklyStats: updatedPlan.weeklyStats,
      groceryList: updatedPlan.groceryList || [],
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  return updatedWithSync;
}

/**
 * Permanently mark the current active weekly meal plan as Confirmed (`confirmed: true`)
 * in localStorage and Firestore so refreshing the page keeps Confirm & Generate locked.
 */
export async function confirmActiveWeeklyMealPlan(uid, activePlan) {
  if (!uid || !activePlan) return activePlan;

  const nowIso = new Date().toISOString();
  const confirmedPlan = {
    ...activePlan,
    confirmed: true,
    confirmedAt: nowIso,
    planStatus: 'active',
    status: 'active',
    updatedAt: nowIso,
  };

  const existing = readLocalPlans(uid);
  const nextList = existing.some(
    (p) => p.id === activePlan.id || (p.firestoreId && p.firestoreId === activePlan.firestoreId)
  )
    ? existing.map((p) =>
        p.id === activePlan.id || (p.firestoreId && p.firestoreId === activePlan.firestoreId)
          ? confirmedPlan
          : p
      )
    : [confirmedPlan, ...existing];

  writeLocalPlans(uid, nextList);

  const fsId =
    activePlan.firestoreId ||
    (!String(activePlan.id || '').startsWith('weekly_') && !String(activePlan.id || '').startsWith('plan_')
      ? activePlan.id
      : null);

  if (fsId) {
    try {
      await Promise.race([
        updateDoc(doc(db, 'mealPlans', fsId), {
          confirmed: true,
          confirmedAt: nowIso,
          updatedAt: serverTimestamp(),
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2000)),
      ]);
    } catch (err) {
      console.warn('Firestore confirm mealPlan sync deferred, saved locally:', err.message);
    }
  } else {
    // Legacy local plan without a Firestore document yet — persist it now as confirmed
    try {
      const docRef = await Promise.race([
        addDoc(collection(db, 'mealPlans'), {
          ...confirmedPlan,
          userId: uid,
          clientId: uid,
          planSource: 'adaptive_weekly',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2000)),
      ]);
      if (docRef?.id) {
        confirmedPlan.firestoreId = docRef.id;
        writeLocalPlans(
          uid,
          nextList.map((p) => (p.id === confirmedPlan.id ? confirmedPlan : p))
        );
      }
    } catch {}
  }

  return confirmedPlan;
}

/**
 * Delete / reset ONLY the current active weekly meal plan so the user can start fresh
 * and generate a new plan, while preserving all archived previous weeks in Plan History.
 */
export async function resetCurrentWeeklyMealPlan(uid, activePlan) {
  if (!uid) return { activePlan: null, historyPlans: [] };

  const existing = readLocalPlans(uid);
  const remainingHistory = existing
    .filter((p) => {
      if (!activePlan) return p.planStatus !== 'active';
      const sameId = p.id === activePlan.id;
      const sameFsId = activePlan.firestoreId && p.firestoreId === activePlan.firestoreId;
      return !sameId && !sameFsId && p.planStatus !== 'active';
    })
    .map((p) => ({ ...p, planStatus: 'archived', status: 'archived' }));

  writeLocalPlans(uid, remainingHistory);

  const fsId =
    activePlan?.firestoreId ||
    (activePlan?.id &&
    !String(activePlan.id).startsWith('weekly_') &&
    !String(activePlan.id).startsWith('plan_')
      ? activePlan.id
      : null);

  if (fsId) {
    try {
      await Promise.race([
        deleteDoc(doc(db, 'mealPlans', fsId)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2000)),
      ]);
    } catch (err) {
      // Fallback: mark reset/deleted if delete fails offline
      updateDoc(doc(db, 'mealPlans', fsId), {
        planStatus: 'reset',
        status: 'reset',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  return {
    activePlan: null,
    historyPlans: remainingHistory,
  };
}
