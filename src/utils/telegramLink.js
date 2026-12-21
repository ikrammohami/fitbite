import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { registerTelegramSchedule } from '../services/telegramService';
import { DEFAULT_MEAL_TIMES } from './mealSchedule';

/** Fired on `window` after a Telegram chat has been linked to a FitBite account. */
export const TELEGRAM_LINKED_EVENT = 'fitbite:telegram-linked';

function profileKey(uid) {
  return `fitbite_healthProfile_${uid}`;
}

/** Chat ID currently stored on this device for `uid` ('' when not linked). */
export function getStoredTelegramChatId(uid) {
  try {
    return JSON.parse(localStorage.getItem(profileKey(uid)) || 'null')?.telegramChatId || '';
  } catch {
    return '';
  }
}

/**
 * Persist a freshly linked Telegram chat ID: local profile, Firestore profile,
 * the backend reminder schedule, then notify open pages so their UI updates.
 * Never overwrites other profile fields.
 */
export async function saveLinkedChat({ uid, chatId, name }) {
  if (!uid || !chatId) return;

  let profile = {};
  try {
    profile = JSON.parse(localStorage.getItem(profileKey(uid)) || 'null') || {};
  } catch {
    profile = {};
  }
  const next = { ...profile, telegramChatId: chatId };
  localStorage.setItem(profileKey(uid), JSON.stringify(next));

  // Fire-and-forget: Firestore may be slow or offline, local state is already correct.
  setDoc(doc(db, 'healthProfiles', uid), { telegramChatId: chatId }, { merge: true }).catch(() => {});

  registerTelegramSchedule({
    uid,
    chatId,
    name: name || next.displayName || 'FitBite Client',
    mealTimes: next.mealTimes || { ...DEFAULT_MEAL_TIMES },
  });

  window.dispatchEvent(new CustomEvent(TELEGRAM_LINKED_EVENT, { detail: { uid, chatId } }));
}
