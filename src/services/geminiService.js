/**
 * Gemini Service — proxied via local Express server (dev) or Cloud Function (prod).
 * Never calls Gemini directly with an API key from the browser.
 */

import { localParseDietaryLog } from '../utils/localMealParser';

const BASE_URL = import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001';

async function callProxy(endpoint, payload, timeoutMs = 65000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(err.error || `Request failed with status ${res.status}`);
    }
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parse a natural-language dietary log entry into structured nutritional data.
 * Falls back to local Malaysian food parser when AI proxy is offline.
 * @param {string} text - e.g. "1 roti canai 1 teh tarik"
 * @returns {{ foodName, calories, protein, carbs, fat, mealType, notes }}
 */
export async function parseDietaryLog(text) {
  try {
    return await callProxy('/api/gemini/parse-log', { text });
  } catch (err) {
    console.warn('AI proxy unavailable, using local meal parser:', err.message);
    return localParseDietaryLog(text);
  }
}

/**
 * Generate a human-friendly explanation of a food recommendation result.
 * @param {Object} food - Food document
 * @param {Object} healthProfile - Client health profile
 * @param {Object} evaluation - Result from evaluateFood()
 * @returns {{ explanation: string }}
 */
export async function explainRecommendation(food, healthProfile, evaluation) {
  return callProxy('/api/gemini/explain', { food, healthProfile, evaluation });
}

/**
 * Ask Gemini for a personalised tip about the user's daily nutrition.
 * @param {Object} summary - { totalCalories, protein, carbs, fat, bmi, conditions }
 * @returns {{ tip: string }}
 */
export async function getDailyTip(summary) {
  return callProxy('/api/gemini/daily-tip', { summary });
}
