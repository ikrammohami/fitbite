import { useEffect, useRef } from 'react';
import { claimTelegramLink } from '../services/telegramService';
import { getStoredTelegramChatId, saveLinkedChat } from '../utils/telegramLink';

/**
 * Watches the backend for a Telegram deep-link the user just confirmed in the bot
 * (/start <uid>) and saves it to their profile. Stops doing work once a chat ID is stored.
 * Re-checks immediately when the tab becomes visible again (user returns from Telegram).
 */
export default function useTelegramLinkWatcher({ uid, enabled = true, name, onLinked, intervalMs = 4000 }) {
  const onLinkedRef = useRef(onLinked);
  onLinkedRef.current = onLinked;

  useEffect(() => {
    if (!uid || !enabled) return undefined;

    let stopped = false;
    let busy = false;

    async function check() {
      if (stopped || busy || document.visibilityState === 'hidden') return;
      if (getStoredTelegramChatId(uid)) return;
      busy = true;
      try {
        const chatId = await claimTelegramLink(uid);
        if (chatId && !stopped) {
          await saveLinkedChat({ uid, chatId, name });
          onLinkedRef.current?.(chatId);
        }
      } finally {
        busy = false;
      }
    }

    check();
    const timer = setInterval(check, intervalMs);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [uid, enabled, name, intervalMs]);
}
