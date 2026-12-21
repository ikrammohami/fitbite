/**
 * mealSchedule.js — Meal schedule time management and adherence tracking utilities.
 * Uses localStorage as primary storage with no Firebase dependency.
 */

/** Returns today's date in YYYY-MM-DD format in Malaysia Time (UTC+8). */
export function getTodayMYT() {
  const now = new Date();
  const myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return myt.toISOString().slice(0, 10);
}

/** Converts any timestamp (ISO string / Date / ms) to a YYYY-MM-DD date in Malaysia Time (UTC+8). */
export function toDateMYT(ts) {
  const t = new Date(ts).getTime();
  if (Number.isNaN(t)) return getTodayMYT();
  return new Date(t + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Default meal times used when the user has not configured custom times */
export const DEFAULT_MEAL_TIMES = {
  Breakfast: '08:00',
  Lunch: '12:30',
  Snack: '16:00',
  Dinner: '19:30',
};

/**
 * Check if a meal window is currently "due".
 * A meal is "due" if the current time is within the range:
 *   [scheduledTime, scheduledTime + 60 minutes)
 *
 * @param {Object} mealTimes — { Breakfast: 'HH:MM', ... }
 * @returns {{ mealType: string, scheduledTime: string, minutesOverdue: number } | null}
 */
export function getActiveMealWindow(mealTimes = DEFAULT_MEAL_TIMES) {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (const [mealType, timeStr] of Object.entries(mealTimes)) {
    if (!timeStr) continue;
    const [hStr, mStr] = timeStr.split(':');
    const scheduledMinutes = parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
    const diff = nowMinutes - scheduledMinutes; // positive = overdue

    // Window: due if within 0–60 minutes after the scheduled time
    if (diff >= 0 && diff < 60) {
      return {
        mealType,
        scheduledTime: timeStr,
        minutesOverdue: diff,
      };
    }
  }
  return null;
}

/**
 * Key for today's adherence record.
 * @param {string} uid
 * @param {string} date — YYYY-MM-DD
 * @returns {string}
 */
function adherenceKey(uid, date) {
  return `fitbite_adherence_${uid}_${date}`;
}

/**
 * Save a single meal-check-in record for today.
 *
 * @param {string} uid
 * @param {string} date — YYYY-MM-DD
 * @param {string} mealType — 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner'
 * @param {'confirmed'|'modified'|'skipped'} action
 * @param {number} portionMultiplier — 0.5, 1, 1.5, 2
 * @param {string} reason — optional skip reason
 */
export function saveAdherenceRecord(uid, date, mealType, action, portionMultiplier = 1, reason = '') {
  if (!uid || !date || !mealType) return;
  const key = adherenceKey(uid, date);
  const existing = JSON.parse(localStorage.getItem(key) || '{}');
  existing[mealType] = {
    action,
    portionMultiplier,
    reason,
    recordedAt: new Date().toISOString(),
  };
  localStorage.setItem(key, JSON.stringify(existing));
}

/**
 * Check whether a specific meal has already been verified today.
 *
 * @param {string} uid
 * @param {string} date
 * @param {string} mealType
 * @returns {boolean}
 */
export function isMealVerifiedToday(uid, date, mealType) {
  if (!uid || !date || !mealType) return false;
  const key = adherenceKey(uid, date);
  const existing = JSON.parse(localStorage.getItem(key) || '{}');
  return Boolean(existing[mealType]);
}

/**
 * Calculate a weekly adherence score from the last 7 days.
 *
 * @param {string} uid
 * @returns {{ score: number, confirmed: number, modified: number, skipped: number, total: number }}
 */
export function getWeeklyAdherenceScore(uid) {
  if (!uid) return { score: 0, confirmed: 0, modified: 0, skipped: 0, total: 0 };

  let confirmed = 0;
  let modified = 0;
  let skipped = 0;

  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.now() + 8 * 60 * 60 * 1000 - i * 24 * 60 * 60 * 1000);
    // d is already shifted to Malaysia time (UTC+8), so its UTC date is the MYT calendar date.
    const dateStr = d.toISOString().slice(0, 10);
    const key = adherenceKey(uid, dateStr);
    const dayRecords = JSON.parse(localStorage.getItem(key) || '{}');
    for (const rec of Object.values(dayRecords)) {
      if (rec.action === 'confirmed') confirmed++;
      else if (rec.action === 'modified') modified++;
      else if (rec.action === 'skipped') skipped++;
    }
  }

  const total = confirmed + modified + skipped;
  // Score: confirmed = 100%, modified = 70%, skipped = 0%
  const score = total === 0 ? 0 : Math.round(((confirmed + modified * 0.7) / total) * 100);
  return { score, confirmed, modified, skipped, total };
}

