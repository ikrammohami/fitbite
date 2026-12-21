/**
 * AuthContext — global React context for Firebase Authentication state.
 * Provides: currentUser, userProfile (from Firestore), loading, and auth actions.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { syncTelegramActionsToApp } from '../utils/telegramSync';

const AuthContext = createContext(null);

export const PRECONFIGURED_ACCOUNTS = [
  {
    uid: 'user_admin_fitbite',
    id: 'user_admin_fitbite',
    name: 'Admin',
    email: 'admin@fitbite.com',
    password: 'fitbite123',
    role: 'admin',
    accountStatus: 'active',
  },
  {
    uid: 'user_nutri_fitbite',
    id: 'user_nutri_fitbite',
    name: 'Clinical Nutritionist',
    email: 'nutritionist@fitbite.com',
    password: 'fitbite123',
    role: 'nutritionist',
    accountStatus: 'active',
    license: 'RD-7721',
    verifiedFoodsCount: 20,
    clientsAssigned: 10,
  },
];

const MOCK_ACCOUNTS = PRECONFIGURED_ACCOUNTS;

function isDemoUser(user) {
  if (!user) return false;
  const uid = user.uid || user.id || '';
  return uid === 'demo_client' || uid === 'demo_nutritionist' || uid === 'demo_admin';
}

function getStoredUser() {
  try {
    // Purge legacy demo users from stored users list
    const storedUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
    const cleanedUsers = storedUsers.filter(u => !isDemoUser(u));
    if (cleanedUsers.length !== storedUsers.length) {
      localStorage.setItem('fitbite_mock_users', JSON.stringify(cleanedUsers));
    }

    const stored = localStorage.getItem('fitbite_mock_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (isDemoUser(parsed)) {
        localStorage.removeItem('fitbite_mock_user');
        return null;
      }
      return parsed;
    }
  } catch (e) {}
  return null;
}

export function AuthProvider({ children }) {
  const initialUser = getStoredUser();
  const [currentUser, setCurrentUser] = useState(
    initialUser ? { uid: initialUser.uid, email: initialUser.email } : null
  );
  const [userProfile, setUserProfile] = useState(initialUser || null);
  const [loading, setLoading] = useState(false);

  // Subscribe to Firebase Auth state + fallback check
  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!isMounted) return;
      if (user) {
        setCurrentUser(user);
        try {
          const profileSnap = await getDoc(doc(db, 'users', user.uid));
          if (isMounted) setUserProfile(profileSnap.exists() ? profileSnap.data() : null);
        } catch (e) {
          console.warn("Firestore user fetch skipped:", e);
        }
        if (isMounted) setLoading(false);
      } else {
        const storedMockUser = localStorage.getItem('fitbite_mock_user');
        if (storedMockUser) {
          try {
            const parsed = JSON.parse(storedMockUser);
            if (isDemoUser(parsed)) {
              localStorage.removeItem('fitbite_mock_user');
              if (isMounted) {
                setCurrentUser(null);
                setUserProfile(null);
              }
            } else {
              const preconfigured = MOCK_ACCOUNTS.find(
                (a) => a.uid === parsed.uid || a.email.toLowerCase() === (parsed.email || '').toLowerCase()
              );
              if (preconfigured) {
                // Upgrade stale localStorage preconfigured session to a real Firebase Auth session
                login(preconfigured.email, preconfigured.password).catch(() => {
                  if (isMounted) {
                    setCurrentUser({ uid: parsed.uid, email: parsed.email });
                    setUserProfile(parsed);
                  }
                });
              } else if (isMounted) {
                setCurrentUser({ uid: parsed.uid, email: parsed.email });
                setUserProfile(parsed);
              }
            }
          } catch (e) {
            if (isMounted) {
              setCurrentUser(null);
              setUserProfile(null);
            }
          }
        } else {
          // No stored session — show login page
          if (isMounted) {
            setCurrentUser(null);
            setUserProfile(null);
          }
        }
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Register new user (Firebase Auth primary, LocalStorage fallback)
  async function register(name, email, password, role = 'client') {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Try Firebase Auth
    try {
      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const user = credential.user;
      const now = serverTimestamp();
      const userData = {
        uid: user.uid,
        name,
        email: cleanEmail,
        role,
        accountStatus: 'active',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'users', user.uid), userData);
      setUserProfile(userData);
      setCurrentUser(user);
      return user;
    } catch (err) {
      // Re-throw if error is standard Firebase validation (like weak password or email already in use by real Firebase)
      if (err.code === 'auth/email-already-in-use' || err.code === 'auth/weak-password' || err.code === 'auth/invalid-email') {
        throw err;
      }

      console.warn("Firebase Auth unconfigured or unavailable. Using LocalStorage mode:", err.message);

      // 2. LocalStorage / Demo Fallback Mode
      const storedUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
      const allUsers = [...MOCK_ACCOUNTS, ...storedUsers];
      const existing = allUsers.find((u) => u.email.toLowerCase() === cleanEmail);

      if (existing) {
        const dupErr = new Error('An account with this email already exists.');
        dupErr.code = 'auth/email-already-in-use';
        throw dupErr;
      }

      const nowIso = new Date().toISOString();
      const newUserData = {
        uid: 'user_' + Date.now(),
        name,
        email: cleanEmail,
        password,
        role,
        accountStatus: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      storedUsers.push(newUserData);
      localStorage.setItem('fitbite_mock_users', JSON.stringify(storedUsers));
      localStorage.setItem('fitbite_mock_user', JSON.stringify(newUserData));

      const mockAuthUser = { uid: newUserData.uid, email: cleanEmail };
      setCurrentUser(mockAuthUser);
      setUserProfile(newUserData);
      return mockAuthUser;
    }
  }

  // Login (Firebase Auth primary, auto-bootstrap preconfigured accounts, LocalStorage fallback)
  async function login(email, password) {
    const cleanEmail = email.trim().toLowerCase();

    try {
      const res = await signInWithEmailAndPassword(auth, cleanEmail, password);
      let profile = null;
      try {
        const snap = await getDoc(doc(db, 'users', res.user.uid));
        if (snap.exists()) profile = snap.data();
      } catch (e) {}
      if (profile) setUserProfile(profile);
      return { user: res.user, profile };
    } catch (err) {
      const preconfigured = MOCK_ACCOUNTS.find(
        (u) => u.email.toLowerCase() === cleanEmail && u.password === password
      );

      // If this is a preconfigured admin/nutritionist account not yet created in Firebase Auth, bootstrap it now
      if (preconfigured) {
        try {
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
          const now = serverTimestamp();
          const { password: _pw, id: _id, uid: _uid, ...rest } = preconfigured;
          const userData = {
            ...rest,
            uid: cred.user.uid,
            email: cleanEmail,
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(doc(db, 'users', cred.user.uid), userData);
          setUserProfile(userData);
          setCurrentUser(cred.user);
          return { user: cred.user, profile: userData };
        } catch (bootstrapErr) {
          if (bootstrapErr.code === 'auth/email-already-in-use') {
            throw err;
          }
          console.warn('Preconfigured Firebase bootstrap unavailable, using LocalStorage:', bootstrapErr.message);
        }
      } else if (
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/invalid-credential'
      ) {
        throw err;
      }

      console.warn("Firebase Login unconfigured or unavailable. Using LocalStorage mode:", err.message);

      const storedUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
      const allUsers = [...MOCK_ACCOUNTS, ...storedUsers];
      const found = allUsers.find((u) => u.email.toLowerCase() === cleanEmail && u.password === password);

      if (found) {
        const mockAuthUser = { uid: found.uid, email: found.email };
        localStorage.setItem('fitbite_mock_user', JSON.stringify(found));
        setCurrentUser(mockAuthUser);
        setUserProfile(found);
        return { user: mockAuthUser, profile: found };
      }

      const invalidErr = new Error('Invalid email or password.');
      invalidErr.code = 'auth/invalid-credential';
      throw invalidErr;
    }
  }

  // Logout
  async function logout() {
    localStorage.removeItem('fitbite_mock_user');
    setUserProfile(null);
    setCurrentUser(null);
    try {
      await signOut(auth);
    } catch (e) {}
  }

  async function resetPassword(email) {
    try {
      return await sendPasswordResetEmail(auth, email);
    } catch (e) {
      if (e?.code === 'auth/invalid-email' || e?.code === 'auth/user-not-found') {
        throw e;
      }
      return true; // Fallback success in demo mode
    }
  }

  // Switch role seamlessly across demo accounts
  function switchRole(role) {
    const target = MOCK_ACCOUNTS.find((a) => a.role === role) || DEFAULT_ACCOUNT;
    localStorage.setItem('fitbite_mock_user', JSON.stringify(target));
    setCurrentUser({ uid: target.uid, email: target.email });
    setUserProfile(target);
    return target;
  }

  // Update display name / username across session, localStorage, and Firestore
  async function updateDisplayName(newName) {
    const cleanName = (newName || '').trim();
    if (!cleanName) return;

    setUserProfile((prev) => {
      const updated = { ...(prev || {}), name: cleanName };
      try {
        const storedMock = localStorage.getItem('fitbite_mock_user');
        if (storedMock) {
          const parsed = JSON.parse(storedMock);
          localStorage.setItem('fitbite_mock_user', JSON.stringify({ ...parsed, name: cleanName }));
        }
        const storedUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
        if (Array.isArray(storedUsers) && storedUsers.length > 0 && currentUser?.uid) {
          const updatedUsers = storedUsers.map((u) =>
            (u.uid === currentUser.uid || u.id === currentUser.uid) ? { ...u, name: cleanName } : u
          );
          localStorage.setItem('fitbite_mock_users', JSON.stringify(updatedUsers));
        }
      } catch (e) {}
      return updated;
    });

    if (currentUser?.uid) {
      setDoc(doc(db, 'users', currentUser.uid), { name: cleanName }, { merge: true }).catch(() => {});
    }
  }

  // Background poll: sync Telegram button actions (Confirmed / Modified / Skipped) into the web app
  useEffect(() => {
    if (!currentUser?.uid) return;
    syncTelegramActionsToApp(currentUser.uid).catch(() => {});
    const timer = setInterval(() => {
      syncTelegramActionsToApp(currentUser.uid).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [currentUser?.uid]);

  const value = {
    currentUser,
    userProfile,
    loading,
    register,
    login,
    logout,
    resetPassword,
    switchRole,
    updateDisplayName,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

