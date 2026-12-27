// Telegram Bot Service for FitBite
// Provides client-side helpers to communicate with the Telegram Bot backend proxy

const PROXY_URL = import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001';

/**
 * Get Telegram Bot status and config from backend
 */
export async function getTelegramStatus() {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${PROXY_URL}/api/telegram/status`);
      if (!res.ok) throw new Error('Status fetch failed');
      const data = await res.json();
      if (data.configured || !data.error || attempt === 2) {
        return data;
      }
    } catch (e) {
      if (attempt === 2) {
        return { configured: false, botUsername: null, error: e.message };
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { configured: false, botUsername: null };
}

/**
 * Admin: Update Telegram Bot token and bot username
 */
export async function updateTelegramConfig({ botToken, botUsername }) {
  const res = await fetch(`${PROXY_URL}/api/telegram/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ botToken, botUsername }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update configuration');
  }
  return await res.json();
}

/**
 * Admin: Test bot connection (sends test message or tests getMe)
 */
export async function testTelegramConnection({ chatId, message }) {
  const res = await fetch(`${PROXY_URL}/api/telegram/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, message }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Connection test failed');
  }
  return await res.json();
}

/**
 * Send interactive Bank-Style meal check-in push via Telegram
 * @param {Object} payload { chatId, clientName, mealType, scheduledTime, plannedMeal }
 */
export async function sendTelegramMealCheckIn(payload) {
  const res = await fetch(`${PROXY_URL}/api/telegram/send-meal-checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to send meal check-in alert');
  }
  return await res.json();
}

/**
 * Nutritionist: Send personalized dietary nudge to client
 * @param {Object} payload { chatId, clientName, nutritionistName, message, mealContext }
 */
export async function sendNutritionistNudge(payload) {
  const res = await fetch(`${PROXY_URL}/api/telegram/send-nudge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to send nudge');
  }
  return await res.json();
}

/**
 * Poll recent Telegram callback responses / sync adherence
 */
export async function getRecentTelegramActions(uid) {
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/actions?uid=${encodeURIComponent(uid || '')}`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.actions || [];
  } catch (e) {
    return [];
  }
}

/**
 * Register or update user's meal reminder schedule on the backend.
 * @param {Object} options
 * @param {string} options.uid
 * @param {string} options.chatId
 * @param {string} options.name
 * @param {Object} options.mealTimes - { Breakfast, Lunch, Snack, Dinner }
 * @param {Object} [options.todayMeals] - Feature 1: today's planned meals keyed by mealType
 *   e.g. { Breakfast: { name, calories, protein }, Lunch: { ... }, ... }
 */
export async function registerTelegramSchedule({ uid, chatId, name, mealTimes, todayMeals }) {
  if (!uid || !chatId) return null;
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/register-schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, chatId, name, mealTimes, todayMeals }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Claim a pending Telegram deep-link for `uid` (set by the bot when the user taps Start).
 * Returns the chatId string, or null if nothing is pending / server unreachable.
 */
export async function claimTelegramLink(uid) {
  if (!uid) return null;
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/linked-chat/${encodeURIComponent(uid)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.linked && data.chatId ? String(data.chatId) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Unregister user's meal reminder schedule on the backend
 */
export async function unregisterTelegramSchedule(uid) {
  if (!uid) return null;
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/register-schedule/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Notify backend that a meal check-in was verified/skipped in the web app
 */
export async function syncAdherenceToServer({ uid, date, mealType, action, multiplier }) {
  if (!uid || !mealType) return null;
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/sync-adherence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, date, mealType, action, multiplier }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Feature 4: Register a nutritionist Telegram link for skip alerts
 * @param {Object} payload { clientUid, nutritionistChatId, nutritionistName }
 */
export async function registerNutritionistLink({ clientUid, nutritionistChatId, nutritionistName }) {
  if (!clientUid || !nutritionistChatId) return null;
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/register-nutritionist-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientUid, nutritionistChatId, nutritionistName }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Feature 4: Get the nutritionist link for a client
 */
export async function getNutritionistLink(clientUid) {
  try {
    const res = await fetch(`${PROXY_URL}/api/telegram/nutritionist-link/${encodeURIComponent(clientUid)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.link || null;
  } catch (e) {
    return null;
  }
}

/**
 * Feature 2: Get free-text food logs parsed from Telegram for a user
 */
export async function getTelegramFoodLogs(uid, date) {
  try {
    const params = new URLSearchParams({ ...(date ? { date } : {}) });
    const res = await fetch(`${PROXY_URL}/api/telegram/food-logs/${encodeURIComponent(uid)}?${params}`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.logs || [];
  } catch (e) {
    return [];
  }
}
