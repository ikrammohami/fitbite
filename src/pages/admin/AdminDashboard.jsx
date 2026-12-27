import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  Activity,
  ChefHat,
  Eye,
  PlusCircle,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import NotificationBell from '../../components/NotificationBell';
import Pagination from '../../components/Pagination';
import { PRECONFIGURED_ACCOUNTS, useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import {
  getTelegramStatus,
  updateTelegramConfig,
  testTelegramConnection,
} from '../../services/telegramService';

const DUMMY_ACCOUNT_IDS = new Set(['demo_client', 'demo_nutritionist', 'demo_admin']);

function isDemoAccount(u) {
  if (!u) return false;
  const uid = u.id || u.uid || '';
  return DUMMY_ACCOUNT_IDS.has(uid) || uid.startsWith('demo_');
}

export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'clients' | 'nutritionists' | 'admins'
  const [selectedUser, setSelectedUser] = useState(null);

  // Manual User Creation Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState({
    name: '',
    email: '',
    role: 'client',
    conditions: '',
    goal: 'Weight Maintenance',
    calorieTarget: 2000,
    bmi: 22.5,
    license: '',
  });

  // Telegram Bot System Config Modal (Admin In Charge)
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [tgConfig, setTgConfig] = useState({ botToken: '', botUsername: 'FitBiteMealReminderBot' });
  const [tgStatus, setTgStatus] = useState(null);
  const [tgSaving, setTgSaving] = useState(false);
  const [tgTesting, setTgTesting] = useState(false);
  const [tgFeedback, setTgFeedback] = useState('');
  const [testChatId, setTestChatId] = useState('');

  async function fetchUsers() {
    setLoading(true);
    let mockUsers = [];
    try {
      const raw = localStorage.getItem('fitbite_mock_users');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Purge any dummy accounts
          mockUsers = parsed.filter(u => !isDemoAccount(u));
          if (mockUsers.length !== parsed.length) {
            localStorage.setItem('fitbite_mock_users', JSON.stringify(mockUsers));
          }
        }
      }
    } catch (e) {}

    const allLocalUsers = [
      ...PRECONFIGURED_ACCOUNTS,
      ...mockUsers.filter((m) => !PRECONFIGURED_ACCOUNTS.some((p) => p.email.toLowerCase() === (m.email || '').toLowerCase())),
    ];

    try {
      const fetchPromise = getDocs(collection(db, 'users'));
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore timeout')), 6000)
      );
      const snap = await Promise.race([fetchPromise, timeoutPromise]);
      const fetched = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter(u => !isDemoAccount(u));
      setUsers(fetched.length > 0 ? fetched : allLocalUsers);
    } catch (err) {
      console.warn('Firestore user fetch skipped, using local:', err.message);
      setUsers(allLocalUsers);
    } finally {
      setLoading(false);
    }
  }

  async function refreshTelegramStatus() {
    const st = await getTelegramStatus();
    setTgStatus(st);
    if (st?.botUsername) setTgConfig((c) => ({ ...c, botUsername: st.botUsername }));
  }

  useEffect(() => {
    fetchUsers();
    refreshTelegramStatus();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (telegramModalOpen) {
      refreshTelegramStatus();
    }
  }, [telegramModalOpen]);

  async function handleSaveTelegramConfig(e) {
    e.preventDefault();
    setTgSaving(true);
    setTgFeedback('');
    try {
      await updateTelegramConfig(tgConfig);
      const updatedStatus = await getTelegramStatus();
      setTgStatus(updatedStatus);
      setTgFeedback(updatedStatus.configured ? 'Telegram Bot configured and operational!' : 'Token saved, but Telegram verification failed. Check the token.');
    } catch (err) {
      setTgFeedback(`Error saving config: ${err.message}`);
    } finally {
      setTgSaving(false);
    }
  }

  async function handleAdminTestTelegram() {
    setTgTesting(true);
    setTgFeedback('');
    try {
      const res = await testTelegramConnection({
        chatId: testChatId.trim() || undefined,
        message: '<b>FitBite Admin Test Alert</b>\nSystem administrator verified that Telegram Bot notification services are healthy and active!',
      });
      setTgStatus((prev) => ({
        ...(prev || {}),
        configured: true,
        botUsername: res.bot?.username || prev?.botUsername || tgConfig.botUsername || 'FitBiteMealReminderBot',
      }));
      if (res.bot?.username) {
        setTgConfig((c) => ({ ...c, botUsername: res.bot.username }));
      }
      setTgFeedback(testChatId ? 'Test alert successfully delivered to Chat ID!' : `Bot verified: ${res.bot?.first_name || 'FitBite Bot'} (@${res.bot?.username || 'Bot'})`);
    } catch (err) {
      setTgFeedback(`Test failed: ${err.message}`);
    } finally {
      setTgTesting(false);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    if (!newForm.name || !newForm.email) return;
    setCreating(true);

    const uid = 'user_' + Date.now();
    const newUser = {
      id: uid,
      uid,
      name: newForm.name.trim(),
      email: newForm.email.trim().toLowerCase(),
      password: 'fitbite123',
      role: newForm.role,
      accountStatus: 'active',
      joinedAt: new Date().toISOString().split('T')[0],
      ...(newForm.role === 'client' ? {
        conditions: newForm.conditions ? newForm.conditions.split(',').map(c => c.trim()).filter(Boolean) : [],
        goal: newForm.goal || 'General Health',
        calorieTarget: Number(newForm.calorieTarget) || 2000,
        bmi: Number(newForm.bmi) || 22.0,
      } : {}),
      ...(newForm.role === 'nutritionist' ? {
        verifiedFoodsCount: 0,
        clientsAssigned: 0,
        license: newForm.license || 'Certified Dietitian',
      } : {}),
    };

    try {
      await setDoc(doc(db, 'users', uid), {
        ...newUser,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn("Firestore user creation fallback to local:", err.message);
    }

    // Persist to local storage
    const currentMocks = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
    const updated = [newUser, ...currentMocks.filter(u => u.uid !== uid && u.id !== uid && !isDemoAccount(u))];
    localStorage.setItem('fitbite_mock_users', JSON.stringify(updated));

    setUsers(prev => [newUser, ...prev]);
    setCreateModalOpen(false);
    setNewForm({
      name: '',
      email: '',
      role: 'client',
      conditions: '',
      goal: 'Weight Maintenance',
      calorieTarget: 2000,
      bmi: 22.5,
      license: '',
    });
    setCreating(false);
  }

  async function setRole(userId, role) {
    try {
      await updateDoc(doc(db, 'users', userId), { role });
    } catch (e) {
      // Local fallback
      const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
      const updated = mockUsers.map(u => u.uid === userId || u.id === userId ? { ...u, role } : u);
      localStorage.setItem('fitbite_mock_users', JSON.stringify(updated));
    }
    fetchUsers();
  }

  async function setStatus(userId, accountStatus) {
    try {
      await updateDoc(doc(db, 'users', userId), { accountStatus });
    } catch (e) {
      // Local fallback
      const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
      const updated = mockUsers.map(u => u.uid === userId || u.id === userId ? { ...u, accountStatus } : u);
      localStorage.setItem('fitbite_mock_users', JSON.stringify(updated));
    }
    fetchUsers();
  }

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [selectedHealthProfile, setSelectedHealthProfile] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const USER_PAGE_SIZE = 10;

  useEffect(() => {
    setUserPage(1);
  }, [activeTab, search]);

  useEffect(() => {
    let active = true;
    async function loadSelectedProfile() {
      if (!selectedUser) {
        setSelectedHealthProfile(null);
        return;
      }
      const uid = selectedUser.uid || selectedUser.id;
      let localHp = null;
      try {
        localHp = JSON.parse(localStorage.getItem(`fitbite_healthProfile_${uid}`) || 'null');
      } catch {}
      if (localHp && active) setSelectedHealthProfile(localHp);

      try {
        const snap = await getDoc(doc(db, 'healthProfiles', uid));
        if (snap.exists() && active) {
          setSelectedHealthProfile(snap.data());
        }
      } catch {}
    }
    loadSelectedProfile();
    return () => { active = false; };
  }, [selectedUser]);

  function deleteUser(userId) {
    setConfirmDeleteId(userId);
  }

  async function executeDeleteUser(userId) {
    if (!userId) return;
    setConfirmDeleteId(null);
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (e) {
      console.warn("Firestore delete user failed, using local storage fallback:", e.message);
    }
    const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
    const updated = mockUsers.filter(u => u.uid !== userId && u.id !== userId);
    localStorage.setItem('fitbite_mock_users', JSON.stringify(updated));
    setUsers(prev => prev.filter(u => u.id !== userId && u.uid !== userId));
  }

  const filtered = users
    .filter((u) => {
      if (activeTab === 'clients') return u.role === 'client';
      if (activeTab === 'nutritionists') return u.role === 'nutritionist';
      if (activeTab === 'admins') return u.role === 'admin';
      return true;
    })
    .filter(
      (u) =>
        u.name?.toLowerCase().includes(search.toLowerCase()) ||
        u.email?.toLowerCase().includes(search.toLowerCase())
    );

  const stats = {
    total: users.length,
    clients: users.filter((u) => u.role === 'client').length,
    nutritionists: users.filter((u) => u.role === 'nutritionist').length,
    admins: users.filter((u) => u.role === 'admin').length,
    suspended: users.filter((u) => u.accountStatus === 'suspended').length,
  };

  const TABS = [
    { id: 'all', label: 'All Users', icon: Users, count: stats.total },
    { id: 'clients', label: 'Clients', icon: Activity, count: stats.clients },
    { id: 'nutritionists', label: 'Nutritionists', icon: ChefHat, count: stats.nutritionists },
    { id: 'admins', label: 'Admins', icon: ShieldCheck, count: stats.admins },
  ];

  const tabBarStyle = (id) => ({
    padding: '0.5rem 1rem',
    fontWeight: activeTab === id ? 600 : 400,
    color: activeTab === id ? 'var(--color-primary)' : 'var(--color-text-muted)',
    borderBottom: activeTab === id ? '2px solid var(--color-primary)' : '2px solid transparent',
    background: 'none',
    borderTop: 'none', borderLeft: 'none', borderRight: 'none',
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', gap: '0.4rem',
    fontSize: 'var(--font-size-sm)',
    whiteSpace: 'nowrap',
  });

  const pillStyle = (id) => ({
    background: activeTab === id ? 'var(--color-primary)' : 'var(--color-border)',
    color: activeTab === id ? '#fff' : 'var(--color-text-muted)',
    borderRadius: '999px',
    padding: '0 6px',
    fontSize: '0.7rem',
    fontWeight: 600,
  });

  return (
    <div className="page">
      {/* Top Bar */}
      <div className="top-bar">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">Manage accounts, roles, and access permissions across the platform.</p>
        </div>
        <div className="top-bar-actions" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setTelegramModalOpen(true)}
            id="admin-telegram-config-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', border: '1.5px solid #229ED9', color: '#0369A1' }}
          >
            <Send size={14} color="#229ED9" />
            <span>Telegram Bot</span>
            {tgStatus?.configured ? (
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16A34A' }} title="Bot Active" />
            ) : (
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444' }} title="Not Configured" />
            )}
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setCreateModalOpen(true)}
            id="admin-add-user-btn"
          >
            <UserPlus size={15} style={{ marginRight: 6 }} /> Add User Account
          </button>
          <NotificationBell />
        </div>
      </div>

      {/* Stats Row */}
      <div className="stat-grid">
        {[
          { tab: 'all', label: 'Total Users', value: stats.total, color: 'var(--color-primary)' },
          { tab: 'clients', label: 'Clients', value: stats.clients, color: '#2B6CB0' },
          { tab: 'nutritionists', label: 'Nutritionists', value: stats.nutritionists, color: '#D69E2E' },
          { tab: 'admins', label: 'Admins & Staff', value: stats.admins, color: '#319795' },
        ].map(({ tab, label, value, color }) => (
          <div
            key={tab}
            className="stat-card"
            style={{ cursor: 'pointer', borderLeft: activeTab === tab ? `3px solid ${color}` : undefined, transition: 'border-left 0.2s' }}
            onClick={() => setActiveTab(tab)}
          >
            <div className="stat-label">{label}</div>
            <div className="stat-value" style={{ color }}>{value}</div>
          </div>
        ))}
        <div className="stat-card" style={{ borderLeft: stats.suspended > 0 ? '3px solid var(--color-danger)' : undefined }}>
          <div className="stat-label">Suspended Accounts</div>
          <div className="stat-value" style={{ color: stats.suspended > 0 ? 'var(--color-danger)' : 'var(--color-text-muted)' }}>
            {stats.suspended}
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="card">
        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.25rem', borderBottom: '1px solid var(--color-border)', marginBottom: '1.25rem', paddingBottom: '0.25rem' }}>
          {TABS.map(({ id, label, icon: Icon, count }) => (
            <button key={id} onClick={() => setActiveTab(id)} style={tabBarStyle(id)}>
              <Icon size={14} />
              {label}
              <span style={pillStyle(id)}>{count}</span>
            </button>
          ))}
        </div>

        {/* Search Header */}
        <div className="card-header" style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="card-title">
            {TABS.find(t => t.id === activeTab)?.label} Directory
          </h2>
          <div className="search-bar" style={{ maxWidth: 280 }}>
            <Search size={14} className="search-bar-icon" />
            <input
              id="admin-user-search"
              type="search"
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                {activeTab === 'nutritionists' && <th>Performance</th>}
                <th>Change Role</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>
                    <span className="spinner" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: 'var(--color-text-muted)' }}>
                    <div style={{ maxWidth: 380, margin: '0 auto' }}>
                      <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(45,106,79,0.1)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem', color: 'var(--color-primary)' }}>
                        <Users size={24} />
                      </div>
                      <p style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--color-text-main)', marginBottom: '0.25rem' }}>No Accounts Found</p>
                      <p style={{ fontSize: '0.85rem', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                        All dummy accounts have been purged from the database and system. You can manually register client, nutritionist, or admin accounts now.
                      </p>
                      <button className="btn btn-primary btn-sm" onClick={() => setCreateModalOpen(true)}>
                        <UserPlus size={14} style={{ marginRight: 6 }} /> + Add User Account
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered
                  .slice((userPage - 1) * USER_PAGE_SIZE, userPage * USER_PAGE_SIZE)
                  .map((user) => (
                  <tr key={user.id || user.uid}>
                    {/* Name */}
                    <td style={{ fontWeight: 500 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: '50%',
                          background: user.role === 'nutritionist' ? 'rgba(214,158,46,0.15)'
                            : user.role === 'admin' ? 'rgba(49,151,149,0.15)'
                            : 'rgba(27,67,50,0.1)',
                          color: user.role === 'nutritionist' ? '#D69E2E'
                            : user.role === 'admin' ? '#319795'
                            : 'var(--color-primary)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 700, fontSize: '0.85rem', flexShrink: 0,
                        }}>
                          {(user.name || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div>{user.name || 'Unnamed'}</div>
                          {user.joinedAt && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                              Joined {user.joinedAt}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td style={{ color: 'var(--color-text-muted)' }}>{user.email}</td>

                    {/* Role badge */}
                    <td>
                      <span className={`role-badge role-badge-${user.role}`}>
                        {user.role}
                      </span>
                    </td>

                    {/* Account Status badge */}
                    <td>
                      <span className={`badge ${user.accountStatus === 'suspended' ? 'badge-danger' : 'badge-success'}`}>
                        {user.accountStatus || 'active'}
                      </span>
                    </td>

                    {/* Nutritionist stats column */}
                    {activeTab === 'nutritionists' && (
                      <td style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                        <div>{user.verifiedFoodsCount ?? 0} foods verified</div>
                        <div>{user.clientsAssigned ?? 0} clients assigned</div>
                      </td>
                    )}

                    {/* Role switch dropdown */}
                    <td>
                      <select
                        aria-label={`Change role for ${user.name}`}
                        className="form-control"
                        style={{ padding: '0.25rem 0.5rem', fontSize: 'var(--font-size-xs)', width: 'auto' }}
                        value={user.role}
                        onChange={(e) => setRole(user.id || user.uid, e.target.value)}
                      >
                        <option value="client">Client</option>
                        <option value="nutritionist">Nutritionist</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>

                    {/* Actions */}
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.25rem 0.5rem' }}
                          title="View user details"
                          onClick={() => setSelectedUser(user)}
                        >
                          <Eye size={14} />
                        </button>
                        {user.accountStatus !== 'suspended' ? (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '0.25rem 0.5rem', color: 'var(--color-warning)' }}
                            title="Suspend account"
                            onClick={() => setStatus(user.id || user.uid, 'suspended')}
                          >
                            <UserX size={14} />
                          </button>
                        ) : (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '0.25rem 0.5rem', color: 'var(--color-primary)' }}
                            title="Activate account"
                            onClick={() => setStatus(user.id || user.uid, 'active')}
                          >
                            <UserCheck size={14} />
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)' }}
                          title="Delete account permanently"
                          onClick={() => deleteUser(user.id || user.uid)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > USER_PAGE_SIZE && (
          <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--color-border)' }}>
            <Pagination
              currentPage={userPage}
              totalItems={filtered.length}
              pageSize={USER_PAGE_SIZE}
              onPageChange={setUserPage}
              itemLabel="users"
            />
          </div>
        )}
      </div>

      {/* Manual Add User Modal */}
      {createModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: 520, width: '100%', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button
              onClick={() => setCreateModalOpen(false)}
              style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}
            >
              <X size={20} />
            </button>

            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 700 }}>Add New User Account</h3>
            <p style={{ margin: '0 0 1.25rem', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Manually register a verified client, clinical nutritionist, or admin staff member.
            </p>

            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sarah Jenkins"
                  className="form-control"
                  value={newForm.name}
                  onChange={e => setNewForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. sarah@example.com"
                  className="form-control"
                  value={newForm.email}
                  onChange={e => setNewForm(f => ({ ...f, email: e.target.value }))}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>System Role</label>
                <select
                  className="form-control"
                  value={newForm.role}
                  onChange={e => setNewForm(f => ({ ...f, role: e.target.value }))}
                >
                  <option value="client">Client / Patient</option>
                  <option value="nutritionist">Nutritionist / Dietitian</option>
                  <option value="admin">System Administrator</option>
                </select>
              </div>

              {newForm.role === 'client' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>BMI (kg/m²)</label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="22.5"
                        className="form-control"
                        value={newForm.bmi}
                        onChange={e => setNewForm(f => ({ ...f, bmi: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Daily Calorie Goal</label>
                      <input
                        type="number"
                        placeholder="2000"
                        className="form-control"
                        value={newForm.calorieTarget}
                        onChange={e => setNewForm(f => ({ ...f, calorieTarget: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Health Goal</label>
                    <select
                      className="form-control"
                      value={newForm.goal}
                      onChange={e => setNewForm(f => ({ ...f, goal: e.target.value }))}
                    >
                      <option value="Weight Loss">Weight Loss</option>
                      <option value="Weight Maintenance">Weight Maintenance</option>
                      <option value="Muscle Gain">Muscle Gain</option>
                      <option value="Manage Hypertension">Manage Hypertension</option>
                      <option value="Manage Diabetes">Manage Diabetes</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>Medical Conditions (Comma-separated)</label>
                    <input
                      type="text"
                      placeholder="e.g. Hypertension, Type 2 Diabetes"
                      className="form-control"
                      value={newForm.conditions}
                      onChange={e => setNewForm(f => ({ ...f, conditions: e.target.value }))}
                    />
                  </div>
                </>
              )}

              {newForm.role === 'nutritionist' && (
                <div>
                  <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>License / Specialization</label>
                  <input
                    type="text"
                    placeholder="e.g. RD, Clinical Nutrition Specialist"
                    className="form-control"
                    value={newForm.license}
                    onChange={e => setNewForm(f => ({ ...f, license: e.target.value }))}
                  />
                </div>
              )}

              <div className="alert alert-info" style={{ fontSize: '0.8rem', padding: '0.55rem 0.75rem', margin: '0.35rem 0 0' }}>
                <span>ℹ️ Default initial password will be <strong>fitbite123</strong>.</span>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setCreateModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={creating}
                >
                  {creating ? 'Saving User...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Telegram Bot Setup Modal (Admin Control) */}
      {telegramModalOpen && (
        <div className="modal-overlay" onClick={() => setTelegramModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header" style={{ borderBottom: '1px solid #BAE6FD', background: '#F0F9FF', padding: '1.25rem 1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{ background: '#229ED9', borderRadius: '50%', width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Send size={18} color="#fff" />
                </div>
                <div>
                  <h2 className="modal-title" style={{ margin: 0, color: '#0369A1' }}>Telegram Bot Configuration</h2>
                  <span style={{ fontSize: '0.78rem', color: '#0284C7' }}>Administrator Infrastructure Controls</span>
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setTelegramModalOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTelegramConfig}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.25rem 1.5rem' }}>
                {/* Live Status Pill */}
                <div style={{ padding: '0.75rem 1rem', borderRadius: 10, background: tgStatus?.configured ? '#F0FDF4' : '#FEF2F2', border: `1px solid ${tgStatus?.configured ? '#86EFAC' : '#FCA5A5'}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShieldCheck size={18} color={tgStatus?.configured ? '#16A34A' : '#DC2626'} />
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', color: tgStatus?.configured ? '#15803D' : '#991B1B' }}>
                      {tgStatus?.configured ? `Bot Connected: @${tgStatus.botUsername || 'FitBite'}` : 'Bot Status: Disconnected / Offline'}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: tgStatus?.configured ? '#166534' : '#991B1B' }}>
                    {tgStatus?.configured ? 'Active' : 'Unconfigured'}
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="botToken" style={{ fontWeight: 700 }}>
                    Telegram Bot Token (from @BotFather)
                  </label>
                  <input
                    id="botToken"
                    type="password"
                    className="form-input"
                    placeholder="e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                    value={tgConfig.botToken}
                    onChange={(e) => setTgConfig((c) => ({ ...c, botToken: e.target.value }))}
                  />
                  <span className="text-xs text-muted" style={{ display: 'block', marginTop: '0.25rem' }}>
                    Create a bot with <strong>@BotFather</strong> on Telegram and paste the HTTP API token here.
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="botUsername" style={{ fontWeight: 700 }}>
                    Bot Username
                  </label>
                  <input
                    id="botUsername"
                    type="text"
                    className="form-input"
                    placeholder="FitBiteReminderBot"
                    value={tgConfig.botUsername}
                    onChange={(e) => setTgConfig((c) => ({ ...c, botUsername: e.target.value }))}
                  />
                </div>

                {/* Test Connection Strip */}
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem' }}>
                  <label className="form-label" style={{ fontWeight: 700 }}>
                    Test Direct Delivery (Optional Chat ID)
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter Admin Chat ID to test push"
                      value={testChatId}
                      onChange={(e) => setTestChatId(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={handleAdminTestTelegram}
                      disabled={tgTesting}
                      className="btn btn-secondary btn-sm"
                      style={{ flexShrink: 0 }}
                    >
                      {tgTesting ? 'Testing...' : 'Test Connection'}
                    </button>
                  </div>
                </div>

                {tgFeedback && (
                  <div style={{ padding: '0.6rem 0.85rem', borderRadius: 8, fontSize: '0.82rem', fontWeight: 600, background: tgFeedback.startsWith('') ? '#ECFDF5' : '#FFF1F2', color: tgFeedback.startsWith('') ? '#047857' : '#BE123C' }}>
                    {tgFeedback}
                  </div>
                )}
              </div>

              <div className="modal-footer" style={{ borderTop: '1px solid var(--color-border)', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setTelegramModalOpen(false)}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={tgSaving}>
                  {tgSaving ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUser && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div className="card" style={{ maxWidth: 500, width: '100%', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button
              onClick={() => setSelectedUser(null)}
              style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}
              id="close-user-modal"
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.25rem' }}>
              <div style={{
                width: 50, height: 50, borderRadius: '50%',
                background: selectedUser.role === 'nutritionist' ? '#D69E2E'
                  : selectedUser.role === 'admin' ? '#319795'
                  : 'var(--color-primary)',
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: '1.2rem',
              }}>
                {(selectedUser.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{selectedUser.name || 'User Account'}</h3>
                <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{selectedUser.email}</p>
                <div style={{ marginTop: '0.3rem', display: 'flex', gap: '0.4rem' }}>
                  <span className={`role-badge role-badge-${selectedUser.role}`}>{selectedUser.role}</span>
                  <span className={`badge ${selectedUser.accountStatus === 'suspended' ? 'badge-danger' : 'badge-success'}`}>
                    {selectedUser.accountStatus || 'active'}
                  </span>
                </div>
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: '0.75rem 0 1rem' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              <InfoTile label="Role" value={selectedUser.role} />
              <InfoTile label="Account Status" value={selectedUser.accountStatus || 'active'} />
              <InfoTile
                label="Joined"
                value={(() => {
                  const raw = selectedUser.joinedAt || selectedUser.createdAt;
                  if (!raw) return 'N/A';
                  const d = typeof raw?.toDate === 'function' ? raw.toDate() : new Date(raw);
                  return Number.isNaN(d.getTime()) ? String(raw) : d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
                })()}
              />
              {selectedUser.role === 'client' && (() => {
                const hp = selectedHealthProfile || {};
                const bmiVal = hp.bmi ?? selectedUser.bmi;
                const calVal = hp.calorieTarget ?? selectedUser.calorieTarget;
                const goalVal = hp.goal || selectedUser.goal || 'General Health';
                return (
                  <>
                    <InfoTile label="BMI" value={bmiVal ? `${bmiVal} kg/m²` : 'N/A'} />
                    <InfoTile label="Calorie Goal" value={calVal ? `${calVal} kcal` : 'N/A'} />
                    <InfoTile label="Goal" value={goalVal} />
                  </>
                );
              })()}
              {selectedUser.role === 'nutritionist' && (
                <>
                  <InfoTile label="Foods Verified" value={selectedUser.verifiedFoodsCount ?? '—'} />
                  <InfoTile label="Clients Assigned" value={selectedUser.clientsAssigned ?? '—'} />
                </>
              )}
            </div>

            {selectedUser.role === 'client' && (
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label" htmlFor="assign-nutritionist-select" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Assigned Nutritionist
                </label>
                <select
                  id="assign-nutritionist-select"
                  className="form-control"
                  value={selectedUser.assignedNutritionistId || ''}
                  onChange={async (e) => {
                    const nutId = e.target.value;
                    const nut = users.find((u) => (u.uid || u.id) === nutId);
                    const uid = selectedUser.uid || selectedUser.id;
                    const patch = {
                      assignedNutritionistId: nutId || null,
                      assignedNutritionistName: nut?.name || nut?.email || null,
                    };
                    setSelectedUser((prev) => ({ ...prev, ...patch }));
                    setUsers((prev) => prev.map((u) => ((u.uid || u.id) === uid ? { ...u, ...patch } : u)));
                    try {
                      await updateDoc(doc(db, 'users', uid), patch);
                    } catch {}
                    try {
                      const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
                      const updated = mockUsers.map((u) => ((u.uid || u.id) === uid ? { ...u, ...patch } : u));
                      localStorage.setItem('fitbite_mock_users', JSON.stringify(updated));
                    } catch {}
                  }}
                >
                  <option value="">-- Unassigned --</option>
                  {users
                    .filter((u) => u.role === 'nutritionist')
                    .map((n) => (
                      <option key={n.uid || n.id} value={n.uid || n.id}>
                        {n.name || n.email}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {selectedUser.role === 'client' && (() => {
              const uid = selectedUser.uid || selectedUser.id;
              const tgChatId = selectedHealthProfile?.telegramChatId || selectedUser.telegramChatId;
              return (
                <div style={{ marginBottom: '1.25rem', padding: '0.85rem', borderRadius: '0.5rem', background: '#F0F9FF', border: '1px solid #BAE6FD' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem', color: '#0369A1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Telegram Connection
                  </div>
                  {tgChatId ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.85rem', color: '#166534', fontWeight: 600 }}>
                        Connected (Chat ID: <code>{tgChatId}</code>)
                      </span>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={async () => {
                            try {
                              await fetch(`${import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001'}/api/telegram/send-nudge`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  clientUid: uid,
                                  chatId: tgChatId,
                                  nutritionistName: 'FitBite Admin',
                                  message: 'Test alert from FitBite Admin — your Telegram connection is active!',
                                }),
                              });
                            } catch {}
                          }}
                        >
                          Test Alert
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ color: 'var(--color-danger)' }}
                          onClick={async () => {
                            setSelectedHealthProfile((prev) => ({ ...(prev || {}), telegramChatId: '' }));
                            try {
                              const raw = localStorage.getItem(`fitbite_healthProfile_${uid}`);
                              if (raw) {
                                const parsed = JSON.parse(raw);
                                delete parsed.telegramChatId;
                                localStorage.setItem(`fitbite_healthProfile_${uid}`, JSON.stringify(parsed));
                              }
                            } catch {}
                            try {
                              await updateDoc(doc(db, 'healthProfiles', uid), { telegramChatId: '' });
                            } catch {}
                            try {
                              await fetch(`${import.meta.env.VITE_GEMINI_PROXY_URL || 'http://localhost:3001'}/api/telegram/register-schedule/${uid}`, { method: 'DELETE' });
                            } catch {}
                          }}
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: '#64748B' }}>Not connected to Telegram yet.</div>
                  )}
                </div>
              );
            })()}

            {selectedUser.role === 'client' && selectedUser.conditions?.length > 0 && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Medical Conditions
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {selectedUser.conditions.map((c, i) => (
                    <span key={i} className="badge" style={{ background: 'rgba(27,67,50,0.1)', color: 'var(--color-primary)', border: 'none' }}>
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
              {selectedUser.accountStatus !== 'suspended' ? (
                <button
                  className="btn btn-outline btn-sm"
                  style={{ flex: 1, color: 'var(--color-warning)', borderColor: 'var(--color-warning)' }}
                  onClick={() => { setStatus(selectedUser.id || selectedUser.uid, 'suspended'); setSelectedUser(null); }}
                >
                  <UserX size={14} style={{ marginRight: 6 }} /> Suspend Account
                </button>
              ) : (
                <button
                  className="btn btn-outline btn-sm"
                  style={{ flex: 1, color: 'var(--color-primary)', borderColor: 'var(--color-primary)' }}
                  onClick={() => { setStatus(selectedUser.id || selectedUser.uid, 'active'); setSelectedUser(null); }}
                >
                  <UserCheck size={14} style={{ marginRight: 6 }} /> Activate Account
                </button>
              )}
              <button
                className="btn btn-ghost btn-sm"
                style={{ flex: 1, color: 'var(--color-danger)' }}
                onClick={() => { deleteUser(selectedUser.id || selectedUser.uid); setSelectedUser(null); }}
              >
                <Trash2 size={14} style={{ marginRight: 6 }} /> Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmDeleteId && (
        <div className="confirm-dialog-overlay" onClick={() => setConfirmDeleteId(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="confirm-dialog-title">Delete User?</div>
            <div className="confirm-dialog-body">
              Are you sure you want to permanently delete this user? This cannot be undone.
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDeleteId(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={() => executeDeleteUser(confirmDeleteId)}>
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoTile({ label, value }) {
  return (
    <div style={{ background: 'var(--color-bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem' }}>
      <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginBottom: '0.2rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {label}
      </div>
      <div style={{ fontWeight: 600, fontSize: '0.9rem', textTransform: 'capitalize' }}>{value}</div>
    </div>
  );
}
