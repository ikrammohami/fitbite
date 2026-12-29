import { Bell } from 'lucide-react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  doc,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { getActiveMealWindow, getTodayMYT, isMealVerifiedToday } from '../utils/mealSchedule';
import { getWeekBoundsMYT, isWeeklyReassessmentDue } from '../utils/weeklyMealPlanService';

function timeAgo(ts) {
  if (!ts) return '';
  const date = ts.toDate ? ts.toDate() : new Date(ts);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function getNotificationTarget(notif, role) {
  if (notif?.link) return notif.link;
  if (notif?.path) return notif.path;

  const type = (notif?.type || '').toLowerCase();
  const text = `${notif?.title || ''} ${notif?.message || ''}`.toLowerCase();

  if (role === 'admin') {
    if (type.includes('report') || text.includes('report') || text.includes('analysis')) {
      return '/admin/reports';
    }
    return '/admin';
  }

  if (role === 'nutritionist') {
    if (notif?.clientId) return `/clients/${notif.clientId}`;
    if (type.includes('food') || text.includes('verify food') || text.includes('food database')) {
      return '/foods';
    }
    return '/nutritionist';
  }

  // Client routes
  if (
    type === 'weekly_reassessment' ||
    type === 'meal_checkin' ||
    type.includes('meal') ||
    type.includes('plan') ||
    text.includes('meal plan') ||
    text.includes('meal check-in') ||
    text.includes('weekly health') ||
    text.includes('planner')
  ) {
    return '/meal-plan';
  }

  if (type.includes('profile') || text.includes('health profile') || text.includes('profile') || text.includes('bmi')) {
    return '/health-profile';
  }

  if (type.includes('log') || type.includes('dietary') || text.includes('dietary log') || text.includes('food log')) {
    return '/dietary-log';
  }

  if (type.includes('recommend') || text.includes('recommend')) {
    return '/recommendations';
  }

  if (type.includes('food') || text.includes('food database')) {
    return '/food-database';
  }

  return '/dashboard';
}

export default function NotificationBell() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const role = userProfile?.role || 'client';
  const [notifs, setNotifs] = useState([]);
  const [open, setOpen] = useState(false);
  const dropRef = useRef(null);

  useEffect(() => {
    if (!currentUser) {
      setNotifs([]);
      return;
    }

    // 1. Initial load from localStorage (user-specific + role-specific for admin/nutritionist)
    const userLocal = JSON.parse(localStorage.getItem(`fitbite_notifications_${currentUser.uid}`) || '[]');
    const roleLocal = role !== 'client'
      ? JSON.parse(localStorage.getItem(`fitbite_notifications_${role}`) || '[]')
      : [];
    const local = [...roleLocal, ...userLocal];

    // 2. Check for active meal window and inject a check-in notification (clients only)
    function buildMergedNotifs(base) {
      if (role !== 'client') return base;
      const today = getTodayMYT();
      const healthProfileRaw = localStorage.getItem(`fitbite_healthProfile_${currentUser.uid}`);
      let parsedProfile = null;
      let mealTimes;
      try {
        parsedProfile = healthProfileRaw ? JSON.parse(healthProfileRaw) : null;
        mealTimes = parsedProfile?.mealTimes;
      } catch (e) { }

      let list = [...base];

      // Weekly Monday Health Reassessment notification (clients with existing profile)
      const { weekStartDate } = getWeekBoundsMYT(today);
      if (parsedProfile && isWeeklyReassessmentDue(parsedProfile, weekStartDate)) {
        const weeklyNotif = {
          id: `weekly_reassess_${weekStartDate}`,
          title: 'Weekly Health Update Due',
          message: 'New week started! Update your latest weight & review your health profile in Meal Planner before generating this week’s plan.',
          type: 'weekly_reassessment',
          read: false,
          createdAt: new Date().toISOString(),
        };
        if (!list.some((n) => n.id === weeklyNotif.id)) {
          list = [weeklyNotif, ...list];
        }
      }

      const window = getActiveMealWindow(mealTimes);
      if (!window) return list;

      const alreadyVerified = isMealVerifiedToday(currentUser.uid, today, window.mealType);
      if (alreadyVerified) return list;

      // Build a transient check-in notification (not stored to localStorage)
      const mealEmoji = { Breakfast: '', Lunch: '', Snack: '', Dinner: '' }[window.mealType] || '';
      const checkInNotif = {
        id: `meal_checkin_${window.mealType}_${today}`,
        title: `Meal Check-In Due`,
        message: `${mealEmoji} It's time for your ${window.mealType} (${window.scheduledTime}). Tap Meal Planner to verify.`,
        type: 'meal_checkin',
        read: false,
        createdAt: new Date().toISOString(),
      };

      // Prepend only if not already there
      const alreadyIn = list.some(n => n.id === checkInNotif.id);
      return alreadyIn ? list : [checkInNotif, ...list];
    }

    setNotifs(buildMergedNotifs(local));

    function onAdherenceUpdated() {
      const latestLocal = JSON.parse(localStorage.getItem(`fitbite_notifications_${currentUser.uid}`) || '[]');
      setNotifs(buildMergedNotifs(latestLocal));
    }
    window.addEventListener('fitbite:adherence-updated', onAdherenceUpdated);
    window.addEventListener('fitbite:health-profile-updated', onAdherenceUpdated);

    // Re-check active meal window every 30s so notifications appear live at meal time
    const mealTimer = setInterval(onAdherenceUpdated, 30_000);

    // 3. Listen to Firestore
    try {
      const q = query(
        collection(db, 'notifications'),
        where('userId', '==', currentUser.uid),
        orderBy('createdAt', 'desc')
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          if (!snap.empty) {
            const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            const map = new Map();
            local.forEach((n) => map.set(n.id, n));
            remote.forEach((n) => map.set(n.id, n));
            const merged = Array.from(map.values()).sort(
              (a, b) => new Date(b.createdAt?.toDate ? b.createdAt.toDate() : b.createdAt || 0) -
                new Date(a.createdAt?.toDate ? a.createdAt.toDate() : a.createdAt || 0)
            );
            setNotifs(buildMergedNotifs(merged));
            localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify(merged));
          }
        },
        (err) => {
          console.warn('Firestore notifications unconfigured or offline:', err.message);
        }
      );
      return () => {
        clearInterval(mealTimer);
        window.removeEventListener('fitbite:adherence-updated', onAdherenceUpdated);
        window.removeEventListener('fitbite:health-profile-updated', onAdherenceUpdated);
        unsub();
      };
    } catch (e) {
      console.warn('Notification snapshot setup skipped:', e);
      return () => {
        clearInterval(mealTimer);
        window.removeEventListener('fitbite:adherence-updated', onAdherenceUpdated);
        window.removeEventListener('fitbite:health-profile-updated', onAdherenceUpdated);
      };
    }
  }, [currentUser]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handle(e) {
      if (dropRef.current && !dropRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const unread = notifs.filter((n) => !n.read).length;

  async function markRead(notif) {
    if (notif.read) return;
    const updated = notifs.map(n => n.id === notif.id ? { ...n, read: true } : n);
    setNotifs(updated);
    if (currentUser?.uid) {
      localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify(updated));
    }
    if (!notif.id.startsWith('notif_')) {
      try {
        await updateDoc(doc(db, 'notifications', notif.id), { read: true });
      } catch (e) { }
    }
  }

  async function handleNotificationClick(notif) {
    await markRead(notif);
    setOpen(false);
    const target = getNotificationTarget(notif, role);
    if (target) {
      navigate(target);
    }
  }

  async function markAllRead() {
    const updated = notifs.map(n => ({ ...n, read: true }));
    setNotifs(updated);
    if (currentUser?.uid) {
      localStorage.setItem(`fitbite_notifications_${currentUser.uid}`, JSON.stringify(updated));
    }
    const unreadOnes = notifs.filter((n) => !n.read && !n.id.startsWith('notif_'));
    try {
      await Promise.all(
        unreadOnes.map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true }))
      );
    } catch (e) { }
  }

  return (
    <div className="notif-bell-wrap" ref={dropRef}>
      <button
        className="btn btn-ghost btn-icon"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
      >
        <Bell size={18} />
        {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="card-header" style={{ padding: '1rem 1.25rem 0.75rem', borderBottom: '1px solid var(--color-border)' }}>
            <span className="card-title" style={{ fontSize: 'var(--font-size-sm)' }}>
              Notifications
            </span>
            {unread > 0 && (
              <button
                className="btn btn-ghost"
                style={{ fontSize: 'var(--font-size-xs)', padding: '0.25rem 0.5rem' }}
                onClick={markAllRead}
              >
                Mark all read
              </button>
            )}
          </div>
          {notifs.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
              No notifications yet
            </div>
          ) : (
            notifs.slice(0, 10).map((n) => (
              <div
                key={n.id}
                className={`notif-item${!n.read ? ' unread' : ''}`}
                onClick={() => handleNotificationClick(n)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNotificationClick(n);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="notif-title">{n.title}</div>
                <div className="notif-body">{n.message}</div>
                <div className="notif-time" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{timeAgo(n.createdAt)}</span>
                  <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Open →</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
