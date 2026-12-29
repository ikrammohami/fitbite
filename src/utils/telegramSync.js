import { getRecentTelegramActions } from '../services/telegramService';
import { saveAdherenceRecord, getTodayMYT, toDateMYT } from './mealSchedule';

/**
 * Poll recent Telegram callback actions for `uid` and synchronize them into
 * localStorage adherence (`fitbite_adherence_*`) and dietary logs (`fitbite_logs_*`).
 * Deduplicates by Telegram action ID so an action is never applied twice.
 */
export async function syncTelegramActionsToApp(uid) {
  if (!uid) return [];

  const actions = await getRecentTelegramActions(uid);
  if (!Array.isArray(actions) || actions.length === 0) return [];

  const syncedKey = `fitbite_tg_synced_${uid}`;
  let syncedIds = [];
  try {
    syncedIds = JSON.parse(localStorage.getItem(syncedKey) || '[]');
  } catch {
    syncedIds = [];
  }
  const syncedSet = new Set(syncedIds);
  const newlySynced = [];

  for (const act of actions) {
    if (!act.id || syncedSet.has(act.id)) {
      continue;
    }
    if (act.uid && act.uid !== uid) continue;

    // ─── Feature 2: Handle free-text food log parsed by Gemini in Telegram ───
    if (act.type === 'free_text_food_log') {
      syncedSet.add(act.id);

      const actionDate = act.date || (act.timestamp ? toDateMYT(act.timestamp) : getTodayMYT());
      const mealType = act.mealType || 'Meal';

      saveAdherenceRecord(uid, actionDate, mealType, 'confirmed', 1, 'Logged via Telegram AI');

      const logsKey = `fitbite_logs_${uid}_${actionDate}`;
      let currentLogs = [];
      try {
        currentLogs = JSON.parse(localStorage.getItem(logsKey) || '[]');
      } catch {
        currentLogs = [];
      }

      if (!currentLogs.some((l) => l.telegramActionId === act.id)) {
        const newLog = {
          id: `tg_food_${act.id}`,
          telegramActionId: act.id,
          clientId: uid,
          date: actionDate,
          mealType: mealType.toLowerCase(),
          foodName: act.foodName || act.rawText || 'Telegram Food Log',
          foodId: null,
          calories: Math.round(act.calories || 0),
          protein: Math.round((parseFloat(act.protein || 0)) * 10) / 10,
          carbs: Math.round((parseFloat(act.carbs || 0)) * 10) / 10,
          fat: Math.round((parseFloat(act.fat || 0)) * 10) / 10,
          servingSize: act.servingNote || 'Logged via Telegram AI',
          createdAt: act.timestamp || new Date().toISOString(),
        };
        localStorage.setItem(logsKey, JSON.stringify([...currentLogs, newLog]));
      }

      newlySynced.push({ ...act, date: actionDate });
      continue;
    }

    if (act.type !== 'meal_checkin_response') {
      continue;
    }

    syncedSet.add(act.id);

    const actionDate = act.date || (act.timestamp ? toDateMYT(act.timestamp) : getTodayMYT());
    const mealType = act.mealType || 'Meal';
    const multiplier = parseFloat(act.multiplier) || 0;

    // 1. Save adherence record so NotificationBell, MealPlannerPage, and DashboardPage know it's verified
    saveAdherenceRecord(
      uid,
      actionDate,
      mealType,
      act.action,
      multiplier,
      act.action === 'skipped' ? 'Skipped via Telegram' : ''
    );

    // 2. If confirmed or modified, log the meal once into today's dietary logs
    if (act.action === 'confirmed' || act.action === 'modified') {
      const logsKey = `fitbite_logs_${uid}_${actionDate}`;
      let currentLogs = [];
      try {
        currentLogs = JSON.parse(localStorage.getItem(logsKey) || '[]');
      } catch {
        currentLogs = [];
      }

      const alreadyLoggedForAction = currentLogs.some(
        (l) => l.telegramActionId === act.id
      );

      if (!alreadyLoggedForAction) {
        // Look up today's planned meal from the active weekly plan first (matching actionDate's weekday),
        // then fall back to manual mealPlan items if needed.
        let planned = null;
        try {
          const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          const actionDayIdx = actionDate
            ? new Date(`${actionDate}T12:00:00+08:00`).getDay()
            : new Date().getDay();
          const targetDayName = dayNames[actionDayIdx] || dayNames[new Date().getDay()];

          const autoPlan = JSON.parse(localStorage.getItem(`fitbite_autoPlan_${uid}`) || 'null');
          const matchedDay =
            autoPlan?.days?.find(
              (d) => (d.day || '').toLowerCase() === targetDayName.toLowerCase()
            ) || autoPlan?.days?.[0];
          const todayMeals = matchedDay?.meals;
          if (todayMeals) {
            const matchedKey = Object.keys(todayMeals).find(
              (k) => k.toLowerCase() === mealType.toLowerCase()
            );
            if (matchedKey) planned = todayMeals[matchedKey];
          }

          if (!planned) {
            const planItems = JSON.parse(localStorage.getItem(`fitbite_mealPlan_${uid}`) || '[]');
            planned =
              planItems.find(
                (item) =>
                  (item.day || '').toLowerCase() === targetDayName.toLowerCase() &&
                  (item.mealType || '').toLowerCase() === mealType.toLowerCase()
              ) ||
              planItems.find(
                (item) => (item.mealType || '').toLowerCase() === mealType.toLowerCase()
              );
          }
        } catch {
          planned = null;
        }

        const scale = multiplier || 1;
        const baseName = planned?.foodName || planned?.name || `${mealType} (Telegram Check-In)`;
        const newLog = {
          id: `tg_log_${act.id}`,
          telegramActionId: act.id,
          clientId: uid,
          date: actionDate,
          mealType: mealType.toLowerCase(),
          foodName: scale !== 1 ? `${baseName} (${scale}×)` : baseName,
          foodId: planned?.foodId || planned?.id || null,
          calories: Math.round((planned?.calories || 0) * scale),
          protein: Math.round((parseFloat(planned?.protein || 0) * scale) * 10) / 10,
          carbs: Math.round((parseFloat(planned?.carbs || 0) * scale) * 10) / 10,
          fat: Math.round((parseFloat(planned?.fat || 0) * scale) * 10) / 10,
          servingSize: `${scale}× serving (Telegram)`,
          createdAt: act.timestamp || new Date().toISOString(),
        };

        localStorage.setItem(logsKey, JSON.stringify([...currentLogs, newLog]));
      }
    }

    newlySynced.push({ ...act, date: actionDate });
  }

  if (newlySynced.length > 0) {
    // Keep up to 100 synced IDs to avoid unbounded localStorage growth
    const trimmed = Array.from(syncedSet).slice(-100);
    localStorage.setItem(syncedKey, JSON.stringify(trimmed));

    window.dispatchEvent(
      new CustomEvent('fitbite:adherence-updated', {
        detail: { uid, actions: newlySynced, source: 'telegram' },
      })
    );
  }

  return newlySynced;
}
