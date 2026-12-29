/**
 * FitBite Backend Server
 * 1. Google Gemini AI Proxy (parse logs, clinical explanation, coach tips)
 * 2. Telegram Bot Service (Bank-Style meal check-in, interactive callback polling, nutritionist nudges)
 * 3. Feature 1: Include planned meal in scheduled alerts
 * 4. Feature 2: Free-text AI food parser via Telegram
 * 5. Feature 3: Nightly summary at 21:00 MYT
 * 6. Feature 4: Nutritionist alert when client skips 2+ meals
 *
 * Run: node server/index.js
 */

import cors from 'cors';
import dns from 'dns';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import https from 'https';
import path from 'path';

// Prefer IPv4 globally (prevents ENETUNREACH / "fetch failed" on cloud containers without IPv6)
try {
  dns.setDefaultResultOrder('ipv4first');
} catch { }

dotenv.config({ path: './server/.env' });

const app = express();
const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODELS = [
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
];

// In-memory runtime store for Telegram configuration (can also be saved to .env)
let telegramConfig = {
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',
  botUsername: process.env.TELEGRAM_BOT_USERNAME || 'FitBiteMealReminderBot',
};

// Cached getMe bot metadata so status checks never flap after initial verification
let cachedBotInfo = null;

// Store recent Telegram actions / verified check-ins in memory
const recentTelegramActions = [];

// In-memory map: uid → chatId (populated when user taps Start via deep-link)
const pendingLinks = new Map();

// Persist pending links so a server restart between "tap Start" and "browser claims it" can't lose them.
const PENDING_LINKS_FILE = new URL('../server/pending-links.json', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
try {
  if (fs.existsSync(PENDING_LINKS_FILE)) {
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(PENDING_LINKS_FILE, 'utf8')))) {
      pendingLinks.set(k, String(v));
    }
  }
} catch (e) {
  console.warn('[Telegram] Could not load pending-links.json:', e.message);
}

function savePendingLinks() {
  try {
    fs.writeFileSync(PENDING_LINKS_FILE, JSON.stringify(Object.fromEntries(pendingLinks)), 'utf8');
  } catch (e) {
    console.warn('[Telegram] Could not save pending-links.json:', e.message);
  }
}

// ─── Persistent user schedule registry ────────────────────────────────────────
// Loaded from server/users-schedule.json on startup; saved on every change.
// Shape: { [uid]: { uid, chatId, name, mealTimes, todayMeals } }
const SCHEDULE_FILE = new URL('../server/users-schedule.json', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
let registeredUsers = {};

try {
  if (fs.existsSync(SCHEDULE_FILE)) {
    const rawUsers = JSON.parse(fs.readFileSync(SCHEDULE_FILE, 'utf8'));
    // Deduplicate by chatId on startup, keeping the newest registeredAt entry per Telegram chat
    const newestByChat = new Map();
    for (const [uid, entry] of Object.entries(rawUsers || {})) {
      if (!entry?.chatId) continue;
      const cid = String(entry.chatId);
      const prev = newestByChat.get(cid);
      const prevTs = prev?.entry?.registeredAt ? Date.parse(prev.entry.registeredAt) : 0;
      const curTs = entry.registeredAt ? Date.parse(entry.registeredAt) : 0;
      if (!prev || curTs >= prevTs) {
        newestByChat.set(cid, { uid, entry });
      }
    }
    registeredUsers = {};
    for (const { uid, entry } of newestByChat.values()) {
      registeredUsers[uid] = entry;
    }
    console.log(`[Scheduler] Loaded ${Object.keys(registeredUsers).length} registered user(s) from disk.`);
  }
} catch (e) {
  console.warn('[Scheduler] Could not load users-schedule.json:', e.message);
}

function saveScheduleFile() {
  try {
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(registeredUsers, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Scheduler] Could not save users-schedule.json:', e.message);
  }
}

// ─── Nutritionist Registry (Feature 4) ────────────────────────────────────────
// Shape: { [clientUid]: { nutritionistChatId, nutritionistName } }
const NUTRITIONIST_FILE = new URL('../server/nutritionist-links.json', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
let nutritionistRegistry = {};

try {
  if (fs.existsSync(NUTRITIONIST_FILE)) {
    nutritionistRegistry = JSON.parse(fs.readFileSync(NUTRITIONIST_FILE, 'utf8'));
    console.log(`[Feature4] Loaded ${Object.keys(nutritionistRegistry).length} nutritionist link(s) from disk.`);
  }
} catch (e) {
  console.warn('[Feature4] Could not load nutritionist-links.json:', e.message);
}

function saveNutritionistFile() {
  try {
    fs.writeFileSync(NUTRITIONIST_FILE, JSON.stringify(nutritionistRegistry, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Feature4] Could not save nutritionist-links.json:', e.message);
  }
}

// Track which (uid + mealType + date) combos were already notified today
const sentToday = new Set(); // key: `${uid}:${mealType}:${date}`

// Track verified meals today from either Telegram or Web App
// Shape: { [uid]: { [date]: { [mealType]: { action, multiplier, source, timestamp } } } }
const verifiedMeals = {};

// Track nightly summary already sent per uid per date
const nightlySentToday = new Set(); // key: `${uid}:${date}`

// Track nutritionist skip alerts sent per uid per date (avoid duplicate alerts)
const nutritionistAlertSent = new Set(); // key: `${uid}:${date}`

function recordVerifiedMeal(uid, date, mealType, action, multiplier, source) {
  if (!uid || !date || !mealType) return;
  if (!verifiedMeals[uid]) verifiedMeals[uid] = {};
  if (!verifiedMeals[uid][date]) verifiedMeals[uid][date] = {};
  verifiedMeals[uid][date][mealType] = {
    action,
    multiplier: parseFloat(multiplier) || 0,
    source,
    timestamp: new Date().toISOString(),
  };
  sentToday.add(`${uid}:${mealType}:${date}`);

  // ─── Feature 4: Check for 2+ skips → alert nutritionist ──────────────────
  if (action === 'skipped') {
    checkAndAlertNutritionist(uid, date).catch(() => { });
  }
}

function cleanDisplayName(name) {
  if (!name || typeof name !== 'string') return 'FitBite Client';
  const trimmed = name.trim();
  if (!trimmed) return 'FitBite Client';
  if (trimmed.includes('@')) return trimmed.split('@')[0];
  return trimmed;
}

app.use(cors({ origin: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─────────────────────────────────────────────────────────────────────────────
// Gemini AI Proxy Helpers
// ─────────────────────────────────────────────────────────────────────────────
async function callGemini(prompt, perModelTimeoutMs = 12000) {
  let lastError = null;

  for (const model of MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), perModelTimeoutMs);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error?.message || `HTTP ${res.status}`);
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    } catch (err) {
      lastError = err.name === 'AbortError' ? new Error(`Model ${model} timed out after ${perModelTimeoutMs}ms`) : err;
      console.warn(`Gemini model ${model} attempt failed: ${lastError.message}. Trying fallback...`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('All Gemini models failed');
}

// ── Parse a dietary log entry ──────────────────────────────────────────────
app.post('/api/gemini/parse-log', async (req, res) => {
  try {
    const { text } = req.body;
    const prompt = `
You are an expert clinical nutrition assistant. Parse the following dietary meal entry and return ONLY a valid JSON object with these fields:
- foodName: clean name of the dish/food — preserve authentic Malaysian / Bahasa Melayu dish names as entered by the user (e.g. keep "Capati Gandum Penuh & Kuah Dhal", "Ayam Percik Bakar", "Nasi Lemak", "Teh O Kosong" instead of translating them into English) (string)
- foodCategory: type/kind of food e.g. "Malaysian Rice Dish", "Beverage", "Fast Food", "Salad", "High-Protein Snack" (string)
- calories: estimated total calories (number in kcal)
- protein: protein in grams (number)
- carbs: carbohydrates in grams (number)
- fat: fat in grams (number)
- mealType: one of "breakfast", "lunch", "dinner", "snack" (string)
- ingredients: an array of 3 to 6 key ingredients detected (array of strings, e.g. ["White Rice", "Curry Gravy", "Fried Chicken", "Okra"])
- explanation: a simple, friendly 1-2 sentence breakdown explaining what kind of meal this is and its caloric/macronutrient density (string)
- actionSuggestion: a practical, actionable recommendation for the user (e.g. "Balance this rich meal by drinking plenty of water, pairing with steamed greens, or opting for a lighter dinner with lean protein.") (string)
- notes: short summary string or null

Use your best nutritional estimate for the values. Do not include markdown or explanation outside the JSON — only the JSON object.
Log entry: "${text}"
    `.trim();

    const raw = await callGemini(prompt);
    const cleaned = raw.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
    res.json(parsed);
  } catch (err) {
    console.error('parse-log error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Explain a food recommendation ─────────────────────────────────────────
app.post('/api/gemini/explain', async (req, res) => {
  try {
    const { food, healthProfile, evaluation } = req.body;
    const prompt = `
You are a friendly registered dietitian. Briefly explain (2-3 sentences, plain English, no jargon) why "${food.name}" is ${evaluation.status} for a person with:
- BMI: ${healthProfile.bmi}
- Medical conditions: ${(healthProfile.medicalConditions || []).join(', ') || 'none'}
- Dietary preferences: ${(healthProfile.dietaryPreferences || []).join(', ') || 'none'}
- Allergies: ${(healthProfile.allergies || []).join(', ') || 'none'}
Matched rules: ${evaluation.matchedRules.join(', ')}.
    `.trim();

    const explanation = await callGemini(prompt);
    res.json({ explanation });
  } catch (err) {
    console.error('explain error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Daily nutrition tip ────────────────────────────────────────────────────
app.post('/api/gemini/daily-tip', async (req, res) => {
  try {
    const { summary } = req.body;
    const prompt = `
You are a nutrition coach. Give one short, practical, actionable tip (1-2 sentences) for someone with:
- BMI: ${summary.bmi}
- Today's intake: ${summary.totalCalories} kcal, ${summary.protein}g protein, ${summary.carbs}g carbs, ${summary.fat}g fat
- Medical conditions: ${(summary.conditions || []).join(', ') || 'none'}
Be encouraging and specific. No markdown.
    `.trim();

    const tip = await callGemini(prompt);
    res.json({ tip });
  } catch (err) {
    console.error('daily-tip error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Telegram Bot Endpoints
// ─────────────────────────────────────────────────────────────────────────────

// Low-level IPv4 HTTPS JSON request helper for api.telegram.org
// Avoids Node undici dual-stack IPv6 timeouts ("fetch failed") and long-poll keep-alive collisions on Render
function telegramHttpsJson(urlStr, { method = 'POST', body = null, timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const req = https.request(
      urlStr,
      {
        method,
        family: 4,
        agent: false,
        timeout: timeoutMs,
        headers: payload
          ? {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            resolve(JSON.parse(raw));
          } catch {
            reject(new Error(`Invalid JSON from Telegram (HTTP ${res.statusCode})`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Telegram API request timed out'));
    });
    req.on('error', (err) => reject(err));

    if (payload) req.write(payload);
    req.end();
  });
}

// Helper to make Telegram Bot API requests (IPv4 + automatic retry)
async function callTelegramApi(method, body = {}) {
  const token = telegramConfig.botToken || process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error('Telegram Bot Token is not configured. Admin must set it in Admin Dashboard.');
  }
  const url = `https://api.telegram.org/bot${token}/${method}`;

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const data = await telegramHttpsJson(url, { method: 'POST', body, timeoutMs: 15000 });
      if (!data.ok) {
        throw new Error(data.description || `Telegram API error (${data.error_code})`);
      }
      return data.result;
    } catch (err) {
      lastErr = err;
      // Do not retry logical Telegram API errors (4xx like invalid chat_id or unauthorized token)
      if (/Telegram API error|Unauthorized|Bad Request|chat not found|Forbidden/i.test(err.message)) {
        throw err;
      }
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 350 * attempt));
      }
    }
  }
  throw lastErr;
}

// 1. Get Telegram Status
app.get('/api/telegram/status', async (req, res) => {
  const token = telegramConfig.botToken || process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return res.json({
      configured: false,
      botUsername: telegramConfig.botUsername || 'FitBiteMealReminderBot',
      message: 'Telegram Bot is not configured.',
    });
  }

  if (cachedBotInfo && cachedBotInfo.token === token) {
    return res.json({
      configured: true,
      botUsername: cachedBotInfo.username || telegramConfig.botUsername,
      botName: cachedBotInfo.first_name,
      canJoinGroups: cachedBotInfo.can_join_groups,
    });
  }

  try {
    const me = await callTelegramApi('getMe');
    cachedBotInfo = { token, ...me };
    if (me.username) telegramConfig.botUsername = me.username;
    return res.json({
      configured: true,
      botUsername: me.username || telegramConfig.botUsername,
      botName: me.first_name,
      canJoinGroups: me.can_join_groups,
    });
  } catch (err) {
    return res.json({
      configured: false,
      botUsername: telegramConfig.botUsername,
      error: err.message,
    });
  }
});

// 2. Admin: Update Bot Config
app.post('/api/telegram/config', (req, res) => {
  const { botToken, botUsername } = req.body;
  if (botToken !== undefined && botToken.trim() !== '') {
    telegramConfig.botToken = botToken.trim();
    cachedBotInfo = null;
  }
  if (botUsername !== undefined && botUsername.trim() !== '') {
    telegramConfig.botUsername = botUsername.trim();
  }

  // Try updating server/.env file
  try {
    const envPath = path.resolve('./server/.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    if (telegramConfig.botToken) {
      if (envContent.includes('TELEGRAM_BOT_TOKEN=')) {
        envContent = envContent.replace(/TELEGRAM_BOT_TOKEN=.*(\r?\n|$)/g, `TELEGRAM_BOT_TOKEN=${telegramConfig.botToken}\n`);
      } else {
        envContent += `\nTELEGRAM_BOT_TOKEN=${telegramConfig.botToken}\n`;
      }
    }
    if (envContent.includes('TELEGRAM_BOT_USERNAME=')) {
      envContent = envContent.replace(/TELEGRAM_BOT_USERNAME=.*(\r?\n|$)/g, `TELEGRAM_BOT_USERNAME=${telegramConfig.botUsername}\n`);
    } else {
      envContent += `TELEGRAM_BOT_USERNAME=${telegramConfig.botUsername}\n`;
    }
    fs.writeFileSync(envPath, envContent.trim() + '\n', 'utf8');
  } catch (e) {
    console.warn('Could not persist to server/.env:', e.message);
  }

  res.json({ success: true, config: telegramConfig });
});

// 3. Admin: Test Bot Connection
app.post('/api/telegram/test', async (req, res) => {
  try {
    const { chatId, message } = req.body;
    if (chatId) {
      const msg = message || '🔔 FitBite Notification System: Test connection successful! Your Telegram alerts are linked.';
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: msg,
        parse_mode: 'HTML',
      });
      return res.json({ success: true, message: `Test message sent to Chat ID ${chatId}` });
    }

    // Otherwise test getMe
    const me = await callTelegramApi('getMe');
    res.json({ success: true, bot: me });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 4. Send Interactive Bank-Style Meal Check-In
app.post('/api/telegram/send-meal-checkin', async (req, res) => {
  try {
    const { chatId, clientName, mealType, scheduledTime, plannedMeal, uid } = req.body;

    if (!chatId) {
      return res.status(400).json({ error: 'Client has not connected Telegram (no Chat ID).' });
    }

    const mealEmoji = {
      Breakfast: '🌅',
      Lunch: '🥗',
      Snack: '🍎',
      Dinner: '🍽️',
    }[mealType] || '🍴';

    const foodName = plannedMeal?.name || plannedMeal?.foodName || 'Scheduled Nutritious Meal';
    const calories = plannedMeal?.calories ? `${plannedMeal.calories} kcal` : 'Calorie target active';
    const protein = plannedMeal?.protein ? ` | ${plannedMeal.protein}g protein` : '';

    const text = `
<b>🔐 FitBite Security Alert: Meal Check-In Required</b>
───────────────────────
Hello <b>${cleanDisplayName(clientName)}</b>! It is <b>${scheduledTime || 'now'}</b>, time for your <b>${mealEmoji} ${mealType}</b>.

<b>📋 Planned Meal:</b>
• <b>${foodName}</b> (${calories}${protein})

<i>Please verify your meal intake within 60 minutes to maintain your weekly clinical adherence score.</i>
    `.trim();

    const inline_keyboard = [
      [
        { text: '✅ I Ate This (1×)', callback_data: `checkin:confirm:${uid || 'client'}:${mealType}:1` },
        { text: '✏️ Log Half (0.5×)', callback_data: `checkin:modify:${uid || 'client'}:${mealType}:0.5` },
      ],
      [
        { text: '✏️ Log Large (1.5×)', callback_data: `checkin:modify:${uid || 'client'}:${mealType}:1.5` },
        { text: '❌ I Skipped This', callback_data: `checkin:skip:${uid || 'client'}:${mealType}:0` },
      ],
    ];

    const result = await callTelegramApi('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard },
    });

    // Record action
    recentTelegramActions.unshift({
      id: 'tg_' + Date.now(),
      type: 'meal_checkin_sent',
      chatId,
      mealType,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, result });
  } catch (err) {
    console.error('send-meal-checkin error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 5. Nutritionist: Send Direct Clinical Nudge
app.post('/api/telegram/send-nudge', async (req, res) => {
  try {
    const { chatId, clientName, nutritionistName, message, mealContext } = req.body;

    if (!chatId) {
      return res.status(400).json({ error: 'Client has not connected Telegram (no Chat ID).' });
    }

    const text = `
<b>🩺 FitBite Nutritionist Care Message</b>
───────────────────────
Hello <b>${clientName || 'Client'}</b>,
Your clinical dietitian <b>${nutritionistName || 'FitBite Team'}</b> sent you a reminder:

<blockquote>${message || 'Please remember to stay hydrated and record your planned meals today!'}</blockquote>
${mealContext ? `\n<i>Context: ${mealContext}</i>\n` : ''}
Stay committed to your wellness journey!
    `.trim();

    const result = await callTelegramApi('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    });

    recentTelegramActions.unshift({
      id: 'nudge_' + Date.now(),
      type: 'nutritionist_nudge_sent',
      chatId,
      nutritionistName,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, result });
  } catch (err) {
    console.error('send-nudge error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 6. Webhook / Callback handler for inline buttons
app.post('/api/telegram/webhook', async (req, res) => {
  try {
    const update = req.body;

    // Handle Start command (/start <uid>)
    if (update?.message?.text?.startsWith('/start')) {
      const parts = update.message.text.split(' ');
      const uid = parts[1] || null;
      const chatId = update.message.chat.id;
      const firstName = update.message.chat.first_name || 'there';

      const reply = `
👋 Welcome to <b>FitBite Reminder Bot</b>, ${firstName}!

${uid ? `✅ <b>Account Linked Successfully!</b>\nYour Telegram is now paired with your FitBite account (ID: <code>${uid}</code>).\n\nYour <b>Chat ID is:</b> <code>${chatId}</code>` : `Your Telegram <b>Chat ID is:</b> <code>${chatId}</code>.\nOpen <b>FitBite</b> and tap <b>Connect Telegram Bot</b> on your Dashboard to link this chat to your account.`}

You will receive real-time bank-style verification alerts when it is time to eat!
      `.trim();

      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: reply,
        parse_mode: 'HTML',
      });

      recentTelegramActions.unshift({
        id: 'start_' + Date.now(),
        type: 'user_connected',
        chatId,
        uid,
        timestamp: new Date().toISOString(),
      });

      return res.json({ ok: true });
    }

    // Handle Callback Query (Inline Keyboard Buttons)
    if (update?.callback_query) {
      const cq = update.callback_query;
      const data = cq.data; // e.g. "checkin:confirm:user123:Lunch:1"
      const [action, subAction, uid, mealType, multiplier] = (data || '').split(':');

      let replyAlert = 'Received!';
      if (action === 'checkin') {
        const isConfirm = subAction === 'confirm';
        const isModify = subAction === 'modify';
        const isSkip = subAction === 'skip';

        replyAlert = isConfirm
          ? `✅ Confirmed! Logged 1x ${mealType} to your daily intake.`
          : isModify
            ? `✏️ Logged ${multiplier}x portion for ${mealType}.`
            : `❌ Marked ${mealType} as skipped. Adherence recorded.`;

        // Edit original message to show verified status
        try {
          await callTelegramApi('editMessageText', {
            chat_id: cq.message.chat.id,
            message_id: cq.message.message_id,
            text: `${cq.message.text}\n\n<b>Status:</b> ${replyAlert} (${new Date().toLocaleTimeString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })} MYT)`,
            parse_mode: 'HTML',
          });
        } catch (e) { }
      }

      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: cq.id,
        text: replyAlert,
        show_alert: true,
      });

      return res.json({ ok: true });
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook error:', err.message);
    res.json({ ok: false, error: err.message });
  }
});

// 7. Get Recent Actions / Responses for frontend sync
app.get('/api/telegram/actions', (req, res) => {
  const { uid } = req.query;
  const filtered = uid
    ? recentTelegramActions.filter(a => !a.uid || a.uid === uid)
    : recentTelegramActions;
  res.json({ actions: filtered.slice(0, 20) });
});

// 8. Long-polling worker for Telegram updates (so button clicks work locally without public webhook)
let lastUpdateOffset = 0;
let pollingActive = true;

async function pollTelegramUpdates() {
  const token = telegramConfig.botToken || process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    setTimeout(pollTelegramUpdates, 3000);
    return;
  }

  try {
    const url = `https://api.telegram.org/bot${token}/getUpdates?offset=${lastUpdateOffset}&timeout=20`;
    const data = await telegramHttpsJson(url, { method: 'GET', timeoutMs: 28000 });
    if (data?.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        lastUpdateOffset = update.update_id + 1;

        // Dispatch to internal webhook handler
        try {
          await handleTelegramUpdate(update);
        } catch (e) {
          console.error('Error handling update:', e.message);
        }
      }
    }
  } catch (err) {
    // network or timeout, continue
  }

  if (pollingActive) {
    setTimeout(pollTelegramUpdates, 1000);
  }
}

// ─── Feature 2: Parse food text via Gemini AI ─────────────────────────────────
async function parseFoodTextWithGemini(text) {
  const prompt = `You are a Malaysian nutrition expert. Parse this meal description and return ONLY valid JSON with these fields:
{
  "foodName": "clean food name — preserve Malaysian / Bahasa Melayu dish names as entered without translating to English (string)",
  "calories": estimated_calories_number,
  "protein": protein_grams_number,
  "carbs": carbs_grams_number,
  "fat": fat_grams_number,
  "mealType": "Breakfast or Lunch or Snack or Dinner",
  "servingNote": "e.g. 1 plate, 1 cup, 1 piece"
}
Use accurate nutritional estimates for Malaysian and common foods. Description: "${text}"
Return ONLY the JSON object, no markdown, no explanation.`;

  const raw = await callGemini(prompt);
  const cleaned = raw.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  return JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
}

async function handleTelegramUpdate(update) {
  // Handle Start command (/start <uid>)
  if (update?.message?.text?.startsWith('/start')) {
    const chatId = update.message.chat.id;
    const parts = update.message.text.split(' ');
    const uid = parts[1] || null;

    // ✅ Solution 1: auto-store chatId so frontend can poll and auto-link
    if (uid) {
      pendingLinks.set(uid, String(chatId));
      savePendingLinks();
      console.log(`[Telegram] Linked uid=${uid} → chatId=${chatId}`);
    }

    if (!uid) {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: '👋 <b>Welcome to FitBite!</b>\n\nTo connect your account, open FitBite and tap <b>Connect Telegram Bot</b> on your Dashboard, then tap <b>Start</b> here.',
        parse_mode: 'HTML',
      });
      return;
    }

    // Send a clean success message (no manual copy needed)
    await callTelegramApi('sendMessage', {
      chat_id: chatId,
      text: `✅ <b>FitBite account linked!</b>\n\nYour Telegram is now connected to FitBite.\nReturn to FitBite — your account will update automatically in a few seconds.\n\nYou'll start receiving bank-style meal check-in alerts at your scheduled meal times. Tap to confirm, modify, or skip — directly in Telegram! 🍽️`,
      parse_mode: 'HTML',
    });

    recentTelegramActions.unshift({
      id: 'start_' + Date.now(),
      type: 'user_connected',
      chatId,
      uid,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // ─── Feature 2: Handle plain text messages (free-text food logging) ───────
  if (update?.message?.text && !update.message.text.startsWith('/')) {
    const chatId = update.message.chat.id;
    const text = update.message.text.trim();

    // Find registered user by chatId
    const userEntry = Object.entries(registeredUsers).find(([, u]) => u.chatId === String(chatId));
    if (!userEntry) return; // Unknown user, ignore

    const [uid, user] = userEntry;
    const displayName = cleanDisplayName(user.name);

    console.log(`[Feature2] Received free text from uid=${uid}: "${text}"`);

    // Send "parsing..." acknowledgement quickly
    try {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: `⏳ <b>FitBite AI is analysing your meal...</b>\n\n"${text}"\n\n<i>Please wait a moment.</i>`,
        parse_mode: 'HTML',
      });
    } catch (e) { /* ignore */ }

    try {
      const parsed = await parseFoodTextWithGemini(text);
      const today = getTodayStr();
      const mealType = parsed.mealType || 'Meal';
      const actionId = 'tgfood_' + Date.now();

      // Store as a custom food log action for the frontend to pick up
      recentTelegramActions.unshift({
        id: actionId,
        type: 'free_text_food_log',
        uid,
        date: today,
        mealType,
        foodName: parsed.foodName || text,
        calories: parsed.calories || 0,
        protein: parsed.protein || 0,
        carbs: parsed.carbs || 0,
        fat: parsed.fat || 0,
        servingNote: parsed.servingNote || '',
        rawText: text,
        timestamp: new Date().toISOString(),
      });

      // Record as confirmed meal to prevent duplicate scheduler reminder
      recordVerifiedMeal(uid, today, mealType, 'confirmed', 1, 'telegram_text');

      // Reply with confirmation
      const reply = [
        `<b>✅ FitBite Food Log Recorded</b>`,
        `Hello <b>${displayName}</b>! I've logged your meal:`,
        ``,
        `<b>• ${parsed.foodName || text}</b>`,
        parsed.servingNote ? `• Serving: ${parsed.servingNote}` : '',
        `• Calories: <b>${parsed.calories || 0} kcal</b>`,
        `• Protein: ${parsed.protein || 0}g | Carbs: ${parsed.carbs || 0}g | Fat: ${parsed.fat || 0}g`,
        ``,
        `<i>Added to your ${mealType} dietary log for today (${today}).</i>`,
      ].filter(Boolean).join('\n');

      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: reply,
        parse_mode: 'HTML',
      });

      console.log(`[Feature2] Logged ${parsed.foodName} (${parsed.calories} kcal) for uid=${uid}`);
    } catch (err) {
      console.error('[Feature2] Gemini parse error:', err.message);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: `⚠️ <b>Could not parse your meal.</b>\n\nSorry, I couldn't understand "<i>${text}</i>". Try being more specific, e.g. "nasi goreng kampung 1 plate" or "roti canai 2 pieces with dhal".`,
        parse_mode: 'HTML',
      });
    }
    return;
  }

  // Handle Callback Query (Inline Keyboard Buttons: Ate / Log Half / Skipped)
  if (update?.callback_query) {
    const cq = update.callback_query;
    const data = cq.data; // e.g. "checkin:confirm:user123:Lunch:1"
    const [action, subAction, uid, mealType, multiplier] = (data || '').split(':');

    let replyAlert = 'Received!';
    if (action === 'checkin') {
      const isConfirm = subAction === 'confirm';
      const isModify = subAction === 'modify';

      replyAlert = isConfirm
        ? `✅ Confirmed! Logged 1× ${mealType} to your daily intake.`
        : isModify
          ? `✏️ Logged ${multiplier}× portion for ${mealType}.`
          : `❌ Marked ${mealType} as skipped. Adherence recorded.`;

      const actionVal = isConfirm ? 'confirmed' : isModify ? 'modified' : 'skipped';
      const multVal = isConfirm || isModify ? (parseFloat(multiplier) || 1) : 0;
      const today = getTodayStr();

      recordVerifiedMeal(uid, today, mealType, actionVal, multVal, 'telegram');

      recentTelegramActions.unshift({
        id: 'action_' + Date.now(),
        type: 'meal_checkin_response',
        uid,
        date: today,
        mealType,
        action: actionVal,
        multiplier: multVal,
        timestamp: new Date().toISOString(),
      });

      // Edit original message in Telegram to show verified status stamp
      try {
        await callTelegramApi('editMessageText', {
          chat_id: cq.message.chat.id,
          message_id: cq.message.message_id,
          text: `${cq.message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n<b>⚡ Verification Status:</b> ${replyAlert}\n<i>Recorded at ${new Date().toLocaleTimeString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })} MYT</i>`,
          parse_mode: 'HTML',
        });
      } catch (e) { }
    }

    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: cq.id,
      text: replyAlert,
      show_alert: true,
    });
  }
}

// 9. Polling endpoint: frontend calls this after user clicks deep-link to detect when bot /start received
app.get('/api/telegram/linked-chat/:uid', (req, res) => {
  const { uid } = req.params;
  if (pendingLinks.has(uid)) {
    const chatId = pendingLinks.get(uid);
    pendingLinks.delete(uid);
    savePendingLinks(); // one-time retrieval — consume it
    console.log(`[Telegram] Frontend claimed link uid=${uid} → chatId=${chatId}`);
    return res.json({ linked: true, chatId });
  }
  return res.json({ linked: false });
});

// 10. Register / update a user's meal schedule (called by HealthProfilePage on save)
// Now also accepts todayMeals for Feature 1
app.post('/api/telegram/register-schedule', (req, res) => {
  const { uid, chatId, name, mealTimes, todayMeals } = req.body;
  if (!uid || !chatId) return res.status(400).json({ error: 'uid and chatId required' });

  // Ensure one Telegram chatId is only linked to one active FitBite uid (prevents duplicate reminders)
  for (const [existingUid, existingEntry] of Object.entries(registeredUsers)) {
    if (existingUid !== uid && String(existingEntry?.chatId) === String(chatId)) {
      delete registeredUsers[existingUid];
      console.log(`[Scheduler] Replaced older schedule uid=${existingUid} sharing chatId=${chatId} with uid=${uid}`);
    }
  }

  const prevTimes = registeredUsers[uid]?.mealTimes || {};
  const nextTimes = mealTimes || { Breakfast: '08:00', Lunch: '12:30', Snack: '16:00', Dinner: '19:30' };
  const today = getTodayStr();

  // If a meal's scheduled time was changed, allow it to fire again at the new time
  for (const [mealType, newTime] of Object.entries(nextTimes)) {
    if (prevTimes[mealType] && prevTimes[mealType] !== newTime) {
      sentToday.delete(`${uid}:${mealType}:${today}`);
      if (verifiedMeals[uid]?.[today]?.[mealType]) {
        delete verifiedMeals[uid][today][mealType];
      }
    }
  }

  registeredUsers[uid] = {
    uid,
    chatId: String(chatId),
    name: name || 'FitBite Client',
    mealTimes: nextTimes,
    // ─── Feature 1: store today's planned meals ──────────────────────────────
    todayMeals: todayMeals || registeredUsers[uid]?.todayMeals || {},
    registeredAt: new Date().toISOString(),
  };
  saveScheduleFile();
  console.log(`[Scheduler] Registered uid=${uid} (${name}) chatId=${chatId} mealTimes=`, nextTimes,
    todayMeals ? '(with todayMeals)' : '');
  res.json({ success: true, registered: registeredUsers[uid] });
});

// Send instant confirmed meal plan summary to Telegram
app.post('/api/telegram/send-plan', async (req, res) => {
  const { chatId, name, todayWeekday, todayMeals, targetCalories } = req.body;
  if (!chatId || !todayMeals) {
    return res.status(400).json({ error: 'chatId and todayMeals are required' });
  }

  const lines = [
    `✅ *Meal Plan Confirmed!*`,
    `Hi ${name || 'there'}, here is your confirmed plan for *${todayWeekday || 'Today'}*${targetCalories ? ` (Target: ~${targetCalories} kcal)` : ''}:`,
    '',
  ];

  const order = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
  for (const slot of order) {
    const m = todayMeals[slot];
    if (m?.name) {
      lines.push(`• *${slot}:* ${m.name} (${m.calories || 0} kcal)`);
    }
  }
  lines.push('', '_You will also receive reminders at your scheduled meal times._');

  try {
    await callTelegramApi('sendMessage', {
      chat_id: String(chatId),
      text: lines.join('\n'),
      parse_mode: 'Markdown',
    });
    res.json({ success: true });
  } catch (err) {
    console.warn('[Telegram] send-plan error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Send direct nutritionist nudge to a client's Telegram
app.post('/api/telegram/send-nudge', async (req, res) => {
  const { clientUid, chatId, nutritionistName, message } = req.body;
  const targetChatId = chatId || registeredUsers[clientUid]?.chatId;
  if (!targetChatId || !message?.trim()) {
    return res.status(400).json({ error: 'Client has no registered Telegram chatId or message is empty.' });
  }

  const text = [
    `<b>Message from Your Nutritionist (${nutritionistName || 'FitBite Nutritionist'})</b>`,
    ``,
    message.trim(),
  ].join('\n');

  try {
    await callTelegramApi('sendMessage', {
      chat_id: String(targetChatId),
      text,
      parse_mode: 'HTML',
    });
    res.json({ success: true });
  } catch (err) {
    console.warn('[Telegram] send-nudge error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 11. Unregister (Disconnect Telegram)
app.delete('/api/telegram/register-schedule/:uid', (req, res) => {
  const { uid } = req.params;
  delete registeredUsers[uid];
  saveScheduleFile();
  console.log(`[Scheduler] Unregistered uid=${uid}`);
  res.json({ success: true });
});

// 12. Get all registered schedules (admin view)
app.get('/api/telegram/registered-users', (req, res) => {
  res.json({ users: Object.values(registeredUsers) });
});

// 13. Sync adherence from Web App -> Server (prevents duplicate Telegram reminders)
app.post('/api/telegram/sync-adherence', (req, res) => {
  const { uid, date, mealType, action, multiplier } = req.body;
  if (!uid || !mealType) return res.status(400).json({ error: 'uid and mealType required' });
  const targetDate = date || getTodayStr();
  recordVerifiedMeal(uid, targetDate, mealType, action || 'confirmed', multiplier ?? 1, 'app');
  console.log(`[Sync] App verified ${mealType} (${action}) for uid=${uid} on ${targetDate}`);
  res.json({ success: true });
});

// ─── Feature 4: Register nutritionist link for skip alerts ───────────────────
app.post('/api/telegram/register-nutritionist-link', (req, res) => {
  const { clientUid, nutritionistChatId, nutritionistName } = req.body;
  if (!clientUid || !nutritionistChatId) {
    return res.status(400).json({ error: 'clientUid and nutritionistChatId required' });
  }
  nutritionistRegistry[clientUid] = {
    nutritionistChatId: String(nutritionistChatId),
    nutritionistName: nutritionistName || 'FitBite Nutritionist',
    linkedAt: new Date().toISOString(),
  };
  saveNutritionistFile();
  console.log(`[Feature4] Linked nutritionist for client uid=${clientUid}`);
  res.json({ success: true });
});

// Get nutritionist link for a client
app.get('/api/telegram/nutritionist-link/:clientUid', (req, res) => {
  const { clientUid } = req.params;
  const link = nutritionistRegistry[clientUid] || null;
  res.json({ link });
});

// Get custom food logs (Feature 2) for a user
app.get('/api/telegram/food-logs/:uid', (req, res) => {
  const { uid } = req.params;
  const { date } = req.query;
  const logs = recentTelegramActions.filter(
    a => a.type === 'free_text_food_log' && a.uid === uid && (!date || a.date === date)
  );
  res.json({ logs });
});

// ─── Automatic Meal Reminder Scheduler ────────────────────────────────────────
// Checks every 60s. At HH:MM match it fires Telegram check-in to every registered user.
// Tracks sentToday so it only fires once per meal per user per day.

const DEFAULT_MEAL_TIMES = { Breakfast: '08:00', Lunch: '12:30', Snack: '16:00', Dinner: '19:30' };
const MEAL_EMOJI = { Breakfast: '🌅', Lunch: '🥗', Snack: '🍎', Dinner: '🍽️' };

function getTodayStr() {
  // Returns YYYY-MM-DD in UTC+8 (Malaysia time)
  const now = new Date();
  const myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return myt.toISOString().slice(0, 10);
}

function getMyTHHMM() {
  // Returns HH:MM in Malaysia time (UTC+8)
  const now = new Date();
  const myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return myt.toISOString().slice(11, 16); // "HH:MM"
}

// ─── Feature 1: Build planned meal text block ─────────────────────────────────
function buildPlannedMealBlock(user, mealType) {
  const planned = user.todayMeals?.[mealType];
  if (!planned?.name && !planned?.foodName) return '';
  const name = planned.name || planned.foodName;
  const cal = planned.calories ? `${planned.calories} kcal` : '';
  const prot = planned.protein ? ` | ${planned.protein}g protein` : '';
  return `\n\n<b>📋 Planned Meal:</b>\n• <b>${name}</b>${cal || prot ? ` (${cal}${prot})` : ''}`;
}

async function runMealScheduler() {
  const nowHHMM = getMyTHHMM();
  const today = getTodayStr();
  const users = Object.values(registeredUsers);

  if (users.length === 0) return;

  for (const user of users) {
    const times = user.mealTimes || DEFAULT_MEAL_TIMES;
    for (const [mealType, scheduledTime] of Object.entries(times)) {
      if (!scheduledTime) continue;
      if (nowHHMM !== scheduledTime) continue; // only fire at exact minute

      const sentKey = `${user.uid}:${mealType}:${today}`;
      if (sentToday.has(sentKey)) continue; // already sent today
      if (verifiedMeals[user.uid]?.[today]?.[mealType]) continue; // already verified in app or telegram
      sentToday.add(sentKey);

      console.log(`[Scheduler] Firing ${mealType} reminder → ${cleanDisplayName(user.name)} (chatId=${user.chatId}) at ${scheduledTime}`);

      try {
        const emoji = MEAL_EMOJI[mealType] || '🍴';
        // ─── Feature 1: include planned meal ────────────────────────────────
        const plannedMealBlock = buildPlannedMealBlock(user, mealType);

        const text = `<b>🔐 FitBite Security Alert: Meal Check-In Required</b>
───────────────────────
Hello <b>${cleanDisplayName(user.name)}</b>! It is <b>${scheduledTime}</b>, time for your <b>${emoji} ${mealType}</b>.${plannedMealBlock}

<i>Please verify your meal intake within 60 minutes to maintain your weekly clinical adherence score.</i>`;

        const inline_keyboard = [
          [
            { text: '✅ I Ate This (1×)', callback_data: `checkin:confirm:${user.uid}:${mealType}:1` },
            { text: '✏️ Log Half (0.5×)', callback_data: `checkin:modify:${user.uid}:${mealType}:0.5` },
          ],
          [
            { text: '✏️ Log Large (1.5×)', callback_data: `checkin:modify:${user.uid}:${mealType}:1.5` },
            { text: '❌ I Skipped This', callback_data: `checkin:skip:${user.uid}:${mealType}:0` },
          ],
        ];

        await callTelegramApi('sendMessage', {
          chat_id: user.chatId,
          text,
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard },
        });

        recentTelegramActions.unshift({
          id: 'sched_' + Date.now(),
          type: 'scheduled_reminder',
          uid: user.uid,
          mealType,
          chatId: user.chatId,
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        console.error(`[Scheduler] Failed to send ${mealType} to ${user.uid}:`, err.message);
        sentToday.delete(sentKey); // allow retry on next tick if transient error
      }
    }
  }
}

// ─── Feature 3: Nightly Summary at 21:00 MYT ─────────────────────────────────
async function runNightlySummary() {
  const today = getTodayStr();
  const users = Object.values(registeredUsers);
  if (users.length === 0) return;

  const dateLabel = new Date(new Date().getTime() + 8 * 60 * 60 * 1000)
    .toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });

  for (const user of users) {
    const nightlyKey = `${user.uid}:${today}`;
    if (nightlySentToday.has(nightlyKey)) continue; // already sent tonight
    nightlySentToday.add(nightlyKey);

    try {
      const userMeals = verifiedMeals[user.uid]?.[today] || {};
      const mealKeys = Object.keys(user.mealTimes || DEFAULT_MEAL_TIMES);

      let confirmed = 0, modified = 0, skipped = 0, totalCalories = 0;

      for (const mealType of mealKeys) {
        const vm = userMeals[mealType];
        if (!vm) continue; // not verified at all — treat as unknown
        if (vm.action === 'confirmed') confirmed++;
        else if (vm.action === 'modified') modified++;
        else if (vm.action === 'skipped') skipped++;

        // Estimate calories: planned meal × multiplier
        const planned = user.todayMeals?.[mealType];
        if (planned?.calories && vm.multiplier > 0) {
          totalCalories += Math.round(planned.calories * vm.multiplier);
        }
      }

      const totalMeals = mealKeys.length;
      const verifiedCount = confirmed + modified + skipped;
      const adherencePct = totalMeals > 0
        ? Math.round(((confirmed + modified) / totalMeals) * 100)
        : 0;

      const targetCalories = user.todayMeals?.targetCalories ||
        (Object.values(user.todayMeals || {}).reduce((s, m) => s + (m?.calories || 0), 0)) ||
        2000;

      // Pick an encouraging message
      let encouragement;
      if (adherencePct >= 80) encouragement = '🏆 Excellent consistency today! Keep it up!';
      else if (adherencePct >= 50) encouragement = '👍 Good effort! Aim for all meals tomorrow.';
      else encouragement = '💪 Tomorrow is a fresh start — you can do it!';

      const displayName = cleanDisplayName(user.name);

      const text = [
        `<b>FitBite Daily Summary — ${dateLabel}</b>`,
        `Hello <b>${displayName}</b>! Here's your day at a glance:`,
        ``,
        `• Confirmed: <b>${confirmed}</b> | Modified: <b>${modified}</b> | Skipped: <b>${skipped}</b>`,
        verifiedCount < totalMeals ? `• Unverified: <b>${totalMeals - verifiedCount}</b> meal(s)` : '',
        totalCalories > 0 ? `• Consumed: ~<b>${totalCalories.toLocaleString()}</b> kcal` : '',
        `• Today's Adherence: <b>${adherencePct}%</b>`,
        ``,
        `${encouragement}`,
      ].filter(Boolean).join('\n');

      await callTelegramApi('sendMessage', {
        chat_id: user.chatId,
        text,
        parse_mode: 'HTML',
      });

      console.log(`[Feature3] Sent nightly summary to uid=${user.uid} (${displayName}) adherence=${adherencePct}%`);
    } catch (err) {
      console.error(`[Feature3] Failed nightly summary for uid=${user.uid}:`, err.message);
    }
  }
}

// ─── Feature 4: Alert nutritionist when client skips 2+ meals ────────────────
async function checkAndAlertNutritionist(uid, date) {
  const alertKey = `${uid}:${date}`;
  if (nutritionistAlertSent.has(alertKey)) return; // already alerted today

  const userMeals = verifiedMeals[uid]?.[date] || {};
  const skipCount = Object.values(userMeals).filter(m => m.action === 'skipped').length;

  if (skipCount < 2) return; // not yet 2 skips

  const link = nutritionistRegistry[uid];
  if (!link?.nutritionistChatId) return; // no nutritionist linked

  nutritionistAlertSent.add(alertKey);

  const user = registeredUsers[uid];
  const clientName = cleanDisplayName(user?.name);
  const skippedMeals = Object.entries(userMeals)
    .filter(([, m]) => m.action === 'skipped')
    .map(([mealType]) => mealType)
    .join(' + ');

  const today = new Date(new Date().getTime() + 8 * 60 * 60 * 1000)
    .toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });

  const text = [
    `<b>FitBite Client Alert — ${today}</b>`,
    `Your client <b>${clientName}</b> has skipped <b>${skipCount} meals</b> today.`,
    ``,
    `• Skipped: <b>${skippedMeals}</b>`,
    ``,
    `Consider sending them an encouraging nudge or checking in on their wellness journey!`,
  ].join('\n');

  try {
    await callTelegramApi('sendMessage', {
      chat_id: link.nutritionistChatId,
      text,
      parse_mode: 'HTML',
    });
    console.log(`[Feature4] Alerted nutritionist for client uid=${uid} (${skipCount} skips)`);
  } catch (err) {
    console.error(`[Feature4] Failed to alert nutritionist for uid=${uid}:`, err.message);
    nutritionistAlertSent.delete(alertKey); // allow retry
  }
}

function startMealScheduler() {
  console.log('[Scheduler] Meal reminder scheduler started (checks every 60s, Malaysia time UTC+8).');
  async function runMorningMealPlanSummary() {
    const today = getTodayStr();
    for (const user of Object.values(registeredUsers)) {
      if (!user?.chatId || !user?.todayMeals || Object.keys(user.todayMeals).length === 0) continue;
      const key = `morningPlan:${user.uid}:${today}`;
      if (sentToday.has(key)) continue;

      const lines = [
        `☀️ *Good Morning ${user.name || 'there'}!*`,
        `Here is your planned menu for today:`,
        '',
      ];
      for (const slot of ['Breakfast', 'Lunch', 'Snack', 'Dinner']) {
        const m = user.todayMeals[slot];
        if (m?.name) {
          lines.push(`• *${slot}:* ${m.name} (${m.calories || 0} kcal)`);
        }
      }
      try {
        await callTelegramApi('sendMessage', {
          chat_id: String(user.chatId),
          text: lines.join('\n'),
          parse_mode: 'Markdown',
        });
        sentToday.add(key);
      } catch (e) {
        console.warn(`[MorningPlan] Failed for uid=${user.uid}:`, e.message);
      }
    }
  }

  // Run immediately in case server started at a meal minute
  runMealScheduler().catch(() => { });
  setInterval(() => {
    runMealScheduler().catch(() => { });

    // ─── Morning daily meal plan summary at 07:00 MYT ──────────────────────
    const nowHHMM = getMyTHHMM();
    if (nowHHMM === '07:00') {
      runMorningMealPlanSummary().catch(() => { });
    }

    // ─── Feature 3: Nightly summary at 21:00 MYT ───────────────────────────
    if (nowHHMM === '21:00') {
      runNightlySummary().catch(() => { });
    }
  }, 60 * 1000);
}

app.listen(PORT, () => {
  console.log(`FitBite Gemini Proxy & Telegram Bot Service running on http://localhost:${PORT}`);
  // Start long polling for interactive buttons
  pollTelegramUpdates();
  // Start automatic meal reminder scheduler
  startMealScheduler();
});
