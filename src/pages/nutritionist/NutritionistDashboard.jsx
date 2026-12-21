import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Apple,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit,
  Eye,
  Flame,
  PlusCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { db } from '../../firebase';
import NotificationBell from '../../components/NotificationBell';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import Pagination from '../../components/Pagination';

const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

export default function NutritionistDashboard() {
  const [foods, setFoods] = useState([]);
  const [clients, setClients] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusToast, setStatusToast] = useState('');
  const [detailModalFood, setDetailModalFood] = useState(null);

  // Client list pagination & filter state
  const [clientSearch, setClientSearch] = useState('');
  const [clientPage, setClientPage] = useState(1);
  const [assignedOnly, setAssignedOnly] = useState(false);
  const location = useLocation();
  const [dashboardTab, setDashboardTab] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get('tab') || 'overview';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setDashboardTab(params.get('tab') || 'overview');
  }, [location.search]);
  const CLIENTS_PER_PAGE = 5;
  const [foodPage, setFoodPage] = useState(1);
  const FOODS_PER_PAGE = 9;

function withTimeout(promise, ms = 1000) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Firestore timeout')), ms)
  );
  return Promise.race([promise, timeout]);
}

  async function loadFoods() {
    const localList = syncAndGetFoodCatalog();
    setFoods(localList);
    setLoading(false);

    try {
      const snap = await withTimeout(getDocs(collection(db, 'foods')), 1000);
      if (!snap.empty) {
        const fetched = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const unified = syncAndGetFoodCatalog(fetched);
        setFoods(unified);
      }
    } catch (err) {
      console.warn('Firestore foods fetch skipped/timed out, using local catalog:', err.message);
    }
  }

  async function loadClients() {
    const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
    const localClients = mockUsers.filter(u => u.role === 'client' && u.uid !== 'demo_client' && u.id !== 'demo_client');
    setClients(localClients);

    try {
      const snap = await withTimeout(getDocs(collection(db, 'users')), 1000);
      if (!snap.empty) {
        const remote = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(u => (u.role === 'client' || !u.role) && u.id !== 'demo_client' && u.uid !== 'demo_client');
        if (remote.length > 0) setClients(remote);
      }
    } catch (e) {}
  }

  async function loadRequests() {
    let allLocalReqs = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('fitbite_mealPlanRequests_')) {
          const parsed = JSON.parse(localStorage.getItem(key) || '[]');
          if (Array.isArray(parsed)) allLocalReqs.push(...parsed);
        }
      }
    } catch (e) {}
    setRequests(allLocalReqs);

    try {
      const snap = await withTimeout(getDocs(collection(db, 'mealPlanRequests')), 1200);
      if (!snap.empty) {
        const remote = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const map = new Map();
        allLocalReqs.forEach(r => map.set(r.id, r));
        remote.forEach(r => map.set(r.id, r));
        setRequests(Array.from(map.values()));
      }
    } catch (e) {
      console.warn('Firestore requests fetch skipped/timed out:', e.message);
    }
  }

  useEffect(() => {
    loadFoods();
    loadClients();
    loadRequests();
  }, []);

  async function handleVerify(food, approve = true) {
    const updated = foods.map(f => f.id === food.id ? { ...f, verified: approve } : f);
    setFoods(updated);
    localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));

    withTimeout(
      updateDoc(doc(db, 'foods', food.id), {
        verified: approve,
        verifiedAt: serverTimestamp(),
      }),
      1200
    ).catch(() => console.warn('Firestore verify update skipped, updated locally.'));

    setStatusToast(
      approve
        ? `✓ "${food.name}" verified and certified for clinical recommendations!`
        : `"${food.name}" marked as unverified.`
    );
    setTimeout(() => setStatusToast(''), 4000);
  }

  // Real-time computed metrics
  const totalFoods = foods.length;
  const verifiedFoods = foods.filter(f => f.verified);
  const pendingFoods = foods.filter(f => !f.verified);
  const pendingRequests = requests.filter(r => r.status === 'pending');
  const verifiedRate = totalFoods > 0 ? Math.round((verifiedFoods.length / totalFoods) * 100) : 100;

  // Filtered food catalog
  const filtered = foods.filter(f => {
    const matchSearch = f.name?.toLowerCase().includes(search.toLowerCase()) ||
      (f.category || '').toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'All' || f.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const categories = ['All', 'Protein', 'Carbohydrates', 'Vegetables', 'Fruits', 'Dairy', 'Snacks'];

  return (
    <div className="page">
      {dashboardTab !== 'requests' && (
        <>
      {/* ── Top Bar ─────────────────────────────────────────────────── */}
      <div className="top-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span>Clinical Food &amp; Quality Control</span>
          </h1>
          <p className="page-subtitle">
            Manage the master nutritional database, inspect macro accuracy, and verify client food submissions.
          </p>
        </div>
        <div className="top-bar-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link
            to="/foods"
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
          >
            <PlusCircle size={15} /> Add Food Record
          </Link>
          <Link
            to="/nutritionist?tab=pending"
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
          >
            <ShieldCheck size={15} /> Verification Queue ({pendingFoods.length})
          </Link>
          <NotificationBell />
        </div>
      </div>

      {/* ── Notification Feedback Toast ─────────────────────────────── */}
      {statusToast && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <CheckCircle2 size={18} color="#2D6A4F" />
            <span>{statusToast}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setStatusToast('')}>
            ✕
          </button>
        </div>
      )}

      {/* ── 4 Stat Metric Cards ──────────────────────────────────────── */}
      <div className="stat-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="stat-card" style={{ borderLeft: '4px solid var(--color-primary)' }}>
          <div className="stat-label">Total Foods in Database</div>
          <div className="stat-value">{totalFoods}</div>
          <div className="stat-change" style={{ color: 'var(--color-text-muted)' }}>Across all food groups</div>
        </div>

        <div className="stat-card" style={{ borderLeft: '4px solid #10B981' }}>
          <div className="stat-label">Clinically Certified</div>
          <div className="stat-value" style={{ color: '#059669' }}>{verifiedFoods.length}</div>
          <div className="stat-change" style={{ color: '#059669', fontWeight: 600 }}>{verifiedRate}% database certification rate</div>
        </div>

        <div className="stat-card" style={{ borderLeft: `4px solid ${pendingFoods.length > 0 ? '#F59E0B' : '#10B981'}` }}>
          <div className="stat-label">Pending Verification Queue</div>
          <div className="stat-value" style={{ color: pendingFoods.length > 0 ? '#D97706' : '#059669' }}>
            {pendingFoods.length}
          </div>
          <div className="stat-change" style={{ color: pendingFoods.length > 0 ? '#D97706' : 'var(--color-text-muted)' }}>
            {pendingFoods.length > 0 ? 'Requires nutritionist approval' : 'All food items certified'}
          </div>
        </div>

        <div className="stat-card" style={{ borderLeft: '4px solid #8B5CF6' }}>
          <div className="stat-label">Dietary Safety Coverage</div>
          <div className="stat-value" style={{ color: '#7C3AED' }}>
            {foods.filter(f => (f.dietaryTags || []).length > 0).length}
          </div>
          <div className="stat-change" style={{ color: 'var(--color-text-muted)' }}>Halal, Vegan, Keto, GF tagged</div>
        </div>
      </div>

      {/* ── Dashboard Tabs (No Long Scrolling) ───────────────────────── */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.75rem' }}>
        {[
          { id: 'overview', label: `Assigned Clients (${clients.length})` },
          { id: 'requests', label: `Meal Plan Requests (${pendingRequests.length})` },
          { id: 'pending', label: `Pending Verification (${pendingFoods.length})` },
          { id: 'catalog', label: `Food Catalog (${foods.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm ${dashboardTab === t.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDashboardTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Client Consultation Requests Queue ───────────────────────── */}
        </>
      )}
      {dashboardTab === 'requests' && (
        <div className="card" style={{ marginBottom: '1.5rem', borderLeft: `4px solid ${pendingRequests.length > 0 ? '#D97706' : 'var(--color-primary)'}` }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={18} color={pendingRequests.length > 0 ? '#D97706' : 'var(--color-primary)'} />
              <span>Incoming Meal Plan Requests</span>
            </h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Consultation and customized 7-day meal plan requests submitted by clients.
            </p>
          </div>
          <span className={`badge ${pendingRequests.length > 0 ? 'badge-warning' : 'badge-neutral'}`}>
            {pendingRequests.length} Pending Request{pendingRequests.length !== 1 ? 's' : ''}
          </span>
        </div>

        {pendingRequests.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
            ✓ No pending meal plan requests at this time. All client requests are fulfilled!
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Goal &amp; Duration</th>
                  <th>Activity Level</th>
                  <th>Client Notes</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{req.clientName || 'Client'}</div>
                      <div className="text-xs text-muted">{req.clientEmail}</div>
                    </td>
                    <td>
                      <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>{req.goal}</span>
                      <div className="text-xs text-muted" style={{ marginTop: '0.2rem' }}>Duration: {req.duration || '1 Week'}</div>
                    </td>
                    <td className="text-sm">{req.activity || 'Moderate'}</td>
                    <td className="text-xs text-muted" style={{ maxWidth: 220, whiteSpace: 'normal' }}>
                      {req.notes ? `"${req.notes}"` : '—'}
                    </td>
                    <td>
                      <Link
                        to={`/clients/${req.clientId}`}
                        className="btn btn-primary btn-xs"
                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', whiteSpace: 'nowrap' }}
                      >
                        <Utensils size={12} /> Prescribe Plan →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* ── Client Management & Meal Schedule Links ─────────────────── */}
      {dashboardTab === 'overview' && (
      <div className="card" style={{ marginBottom: '1.5rem', borderLeft: '4px solid var(--color-primary)' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Users size={18} color="var(--color-primary)" />
              <span>Assigned Clients &amp; Meal Plans</span>
            </h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Open a client's clinical profile to review dietary intake, assign database foods, and prescribe 7-day meal plans.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div className="search-bar" style={{ minWidth: '200px' }}>
              <Search size={14} className="search-bar-icon" />
              <input
                type="search"
                placeholder="Search clients..."
                value={clientSearch}
                onChange={(e) => {
                  setClientSearch(e.target.value);
                  setClientPage(1);
                }}
              />
            </div>
            <button
              type="button"
              className={`btn btn-sm ${assignedOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setAssignedOnly((v) => !v);
                setClientPage(1);
              }}
            >
              {assignedOnly ? 'Showing Assigned to Me' : 'Assigned to Me'}
            </button>
            <span className="badge badge-neutral">{clients.length} Active Client{clients.length !== 1 ? 's' : ''}</span>
          </div>
        </div>

        {(() => {
          const filteredClients = clients.filter((c) => {
            if (assignedOnly && c.assignedNutritionistId !== currentUser?.uid) return false;
            const q = clientSearch.toLowerCase();
            return (
              (c.name || '').toLowerCase().includes(q) ||
              (c.email || '').toLowerCase().includes(q) ||
              (c.goal || '').toLowerCase().includes(q)
            );
          });
          const totalClientPages = Math.ceil(filteredClients.length / CLIENTS_PER_PAGE) || 1;
          const paginatedClients = filteredClients.slice(
            (clientPage - 1) * CLIENTS_PER_PAGE,
            clientPage * CLIENTS_PER_PAGE
          );

          return (
            <>
              <div className="table-container food-mgmt-desktop-table">
                <table>
                  <thead>
                    <tr>
                      <th>Client Name</th>
                      <th>Email</th>
                      <th>BMI / Goal</th>
                      <th>Conditions</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedClients.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '2rem' }}>
                          <Users size={24} className="text-muted" style={{ margin: '0 auto 0.4rem' }} />
                          <div className="text-muted">No clients found matching "{clientSearch}".</div>
                        </td>
                      </tr>
                    ) : (
                      paginatedClients.map((c) => (
                        <tr key={c.id || c.uid}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.name || 'Client'}</div>
                          </td>
                          <td className="text-muted">{c.email}</td>
                          <td>
                            {c.bmi ? <span><strong>{c.bmi}</strong> BMI</span> : <span className="text-muted">—</span>}
                            {c.goal && <span className="text-muted"> · {c.goal}</span>}
                          </td>
                          <td>
                            {(c.conditions || []).length === 0 ? (
                              <span className="text-muted" style={{ fontSize: '0.8rem' }}>None declared</span>
                            ) : (
                              c.conditions.map((cond) => (
                                <span key={cond} className="badge badge-neutral" style={{ fontSize: '0.7rem', marginRight: '0.25rem' }}>{cond}</span>
                              ))
                            )}
                          </td>
                          <td>
                            <Link
                              to={`/clients/${c.id || c.uid}`}
                              className="btn btn-primary btn-xs"
                              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                            >
                              <Utensils size={12} /> Open Profile &amp; Link Foods
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={clientPage}
                totalPages={totalClientPages}
                totalItems={filteredClients.length}
                pageSize={CLIENTS_PER_PAGE}
                onPageChange={(p) => setClientPage(p)}
                itemLabel="clients"
              />
            </>
          );
        })()}
      </div>

      )}

      {/* ── Pending Verification Queue Card ─────────────────────────── */}
      {dashboardTab === 'pending' && pendingFoods.length > 0 && (
      <div className="card" style={{ marginBottom: '1.5rem', border: pendingFoods.length > 0 ? '1px solid #FCD34D' : '1px solid var(--color-border)' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldAlert size={18} color={pendingFoods.length > 0 ? '#D97706' : '#059669'} />
              <span>Pending Food Verification Queue</span>
              {pendingFoods.length > 0 && (
                <span className="badge badge-warning" style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}>
                  {pendingFoods.length} Need Review
                </span>
              )}
            </h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Newly submitted items requiring clinical nutritionist approval before being recommended to clients.
            </p>
          </div>
          <Link to="/verify-foods" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
            Open Dedicated Queue →
          </Link>
        </div>

        {pendingFoods.length === 0 ? (
          <div className="empty-state" style={{ padding: '2rem 1rem' }}>
            <ShieldCheck size={36} color="#059669" style={{ margin: '0 auto 0.5rem' }} />
            <div className="empty-state-title" style={{ color: '#065F46' }}>Queue is Clear!</div>
            <div className="empty-state-text">
              All foods in the FitBite library are clinically certified and active in client meal plans.
            </div>
          </div>
        ) : (
          <>
          <div className="table-container food-mgmt-desktop-table">
            <table>
              <thead>
                <tr>
                  <th>Food Item</th>
                  <th>Category</th>
                  <th>Calories</th>
                  <th>Macronutrients (P / C / F)</th>
                  <th>Allergens / Flags</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingFoods.map((food) => (
                  <tr key={food.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{food.name}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>ID: {food.id}</div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">{food.category || 'Other'}</span>
                    </td>
                    <td>
                      <strong>{food.calories}</strong> kcal
                    </td>
                    <td>
                      <span style={{ fontSize: '0.85rem' }}>
                        P: {food.macronutrients?.protein ?? food.protein ?? 0}g • C: {food.macronutrients?.carbs ?? food.carbs ?? 0}g • F: {food.macronutrients?.fat ?? food.fat ?? 0}g
                      </span>
                    </td>
                    <td>
                      {(food.allergens || []).length === 0 ? (
                        <span className="text-muted" style={{ fontSize: '0.8rem' }}>None declared</span>
                      ) : (
                        (food.allergens || []).map(a => (
                          <span key={a} className="tag tag-allergen" style={{ marginRight: '0.25rem', fontSize: '0.7rem' }}>
                            {a}
                          </span>
                        ))
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setDetailModalFood(food)}
                          title="View full details"
                        >
                          <Eye size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => handleVerify(food, true)}
                          title="Certify and verify this food"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: '#059669', borderColor: '#059669' }}
                        >
                          <ShieldCheck size={12} /> Certify
                        </button>
                        <Link
                          to={`/foods`}
                          className="btn btn-ghost btn-xs"
                          title="Inspect full details & recipe"
                          style={{ textDecoration: 'none' }}
                        >
                          <Edit size={12} /> Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="food-mgmt-mobile-cards">
            {pendingFoods.map((food) => (
              <div key={food.id} className="card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-text)' }}>{food.name}</div>
                    <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>{food.category || 'Other'}</span>
                      <span className="badge badge-warning" style={{ fontSize: '0.72rem' }}>Pending</span>
                    </div>
                  </div>
                </div>
                <div className="grid-macro-4" style={{ gap: '0.4rem', marginBottom: '0.6rem' }}>
                  {[
                    { label: 'Calories', value: `${food.calories} kcal`, color: 'var(--color-primary)' },
                    { label: 'Protein', value: `${food.macronutrients?.protein ?? food.protein ?? 0}g`, color: '#6B46C1' },
                    { label: 'Carbs', value: `${food.macronutrients?.carbs ?? food.carbs ?? 0}g`, color: '#D69E2E' },
                    { label: 'Fat', value: `${food.macronutrients?.fat ?? food.fat ?? 0}g`, color: '#E53E3E' },
                  ].map((m) => (
                    <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '0.35rem 0.25rem', textAlign: 'center' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: m.color }}>{m.value}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{m.label}</div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', borderTop: '1px solid var(--color-border)', paddingTop: '0.55rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDetailModalFood(food)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Eye size={13} /> View
                  </button>
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => handleVerify(food, true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: '#059669', borderColor: '#059669' }}>
                    <ShieldCheck size={13} /> Certify
                  </button>
                  <Link to="/foods" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Edit size={13} /> Edit
                  </Link>
                </div>
              </div>
            ))}
          </div>
          </>
        )}
      </div>

      )}

      {dashboardTab === 'pending' && pendingFoods.length === 0 && (
        <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          All foods in the database are verified!
        </div>
      )}

      {/* ── Master Food Database Catalog ────────────────────────────── */}
      {dashboardTab === 'catalog' && (
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 className="card-title">Food Database Catalog</h2>
            <p className="text-sm text-muted" style={{ margin: '0.2rem 0 0' }}>
              Search and manage calorie targets, clinical dietary tags, and macro breakdowns.
            </p>
          </div>
          <div className="search-bar" style={{ maxWidth: 280 }}>
            <Search size={14} className="search-bar-icon" />
            <input
              id="food-search"
              type="search"
              placeholder="Search foods..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div style={{ display: 'flex', gap: '0.4rem', padding: '0 1.25rem 1rem', flexWrap: 'wrap', borderBottom: '1px solid var(--color-border)' }}>
          {categories.map(c => (
            <button
              key={c}
              type="button"
              className={`tab-btn${categoryFilter === c ? ' active' : ''}`}
              onClick={() => setCategoryFilter(c)}
              style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem' }}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="table-container food-mgmt-desktop-table">
          <table>
            <thead>
              <tr>
                <th>Food Name</th>
                <th>Category</th>
                <th>Calories</th>
                <th>Protein</th>
                <th>Carbs</th>
                <th>Fat</th>
                <th>Sodium / Sugar</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2rem' }}>
                    <span className="spinner" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className="empty-state" style={{ padding: '2rem' }}>
                      <Apple size={28} className="empty-state-icon" />
                      <div className="empty-state-text">No matching foods found in database</div>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered
                  .slice((foodPage - 1) * FOODS_PER_PAGE, foodPage * FOODS_PER_PAGE)
                  .map((food) => (
                  <tr key={food.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{food.name}</div>
                      <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                        {(food.dietaryTags || []).slice(0, 2).map((t, i) => (
                          <span key={i} className="diet-tag" style={{ fontSize: '0.68rem', padding: '0.1rem 0.35rem' }}>{t}</span>
                        ))}
                      </div>
                    </td>
                    <td><span className="badge badge-neutral">{food.category || 'Other'}</span></td>
                    <td><strong>{food.calories}</strong> kcal</td>
                    <td>{food.macronutrients?.protein ?? food.protein ?? 0}g</td>
                    <td>{food.macronutrients?.carbs ?? food.carbs ?? 0}g</td>
                    <td>{food.macronutrients?.fat ?? food.fat ?? 0}g</td>
                    <td className="text-muted" style={{ fontSize: '0.8rem' }}>
                      {food.sodium ? `${food.sodium}mg Na` : '—'} • {food.sugar ? `${food.sugar}g Sug` : '—'}
                    </td>
                    <td>
                      {food.verified ? (
                        <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <CheckCircle2 size={11} /> Verified
                        </span>
                      ) : (
                        <span className="badge badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Clock size={11} /> Pending
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setDetailModalFood(food)}
                          title="View full details"
                        >
                          <Eye size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => handleVerify(food, !food.verified)}
                          title={food.verified ? 'Revoke verification' : 'Certify this food'}
                        >
                          {food.verified ? 'Revoke' : 'Certify'}
                        </button>
                        <Link
                          to={`/foods`}
                          className="btn btn-ghost btn-xs"
                          title="Edit full food specs"
                          style={{ textDecoration: 'none' }}
                        >
                          <Edit size={12} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="food-mgmt-mobile-cards">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}><span className="spinner" /></div>
          ) : filtered.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem' }}>
              <Apple size={28} className="empty-state-icon" />
              <div className="empty-state-text">No matching foods found in database</div>
            </div>
          ) : (
            filtered
              .slice((foodPage - 1) * FOODS_PER_PAGE, foodPage * FOODS_PER_PAGE)
              .map((food) => (
                <div key={food.id} className="card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-text)' }}>{food.name}</div>
                      <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                        <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>{food.category || 'Other'}</span>
                        <span className={`badge ${food.verified ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.72rem' }}>
                          {food.verified ? 'Verified' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="grid-macro-4" style={{ gap: '0.4rem', marginBottom: '0.6rem' }}>
                    {[
                      { label: 'Calories', value: `${food.calories} kcal`, color: 'var(--color-primary)' },
                      { label: 'Protein', value: `${food.macronutrients?.protein ?? food.protein ?? 0}g`, color: '#6B46C1' },
                      { label: 'Carbs', value: `${food.macronutrients?.carbs ?? food.carbs ?? 0}g`, color: '#D69E2E' },
                      { label: 'Fat', value: `${food.macronutrients?.fat ?? food.fat ?? 0}g`, color: '#E53E3E' },
                    ].map((m) => (
                      <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '0.35rem 0.25rem', textAlign: 'center' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.82rem', color: m.color }}>{m.value}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{m.label}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', borderTop: '1px solid var(--color-border)', paddingTop: '0.55rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDetailModalFood(food)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Eye size={13} /> View
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleVerify(food, !food.verified)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <ShieldCheck size={13} color={food.verified ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
                      {food.verified ? 'Revoke' : 'Certify'}
                    </button>
                    <Link to="/foods" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Edit size={13} /> Edit
                    </Link>
                  </div>
                </div>
              ))
          )}
        </div>
        {filtered.length > FOODS_PER_PAGE && (
          <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--color-border)' }}>
            <Pagination
              currentPage={foodPage}
              totalItems={filtered.length}
              pageSize={FOODS_PER_PAGE}
              onPageChange={setFoodPage}
              itemLabel="foods"
            />
          </div>
        )}
      </div>

      )}

      {/* ── Direct Workspace Shortcuts ──────────────────────────────── */}
      <div style={{ marginTop: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <Link to="/foods" style={{ textDecoration: 'none' }}>
          <div className="card" style={{ cursor: 'pointer', transition: 'transform 0.15s, box-shadow 0.15s' }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', color: 'var(--color-primary)' }}>
              <Apple size={18} />
              <span>Full Food Database Catalog</span>
            </h3>
            <p className="text-sm text-muted" style={{ margin: 0 }}>
              Search, filter, edit macros, serving sizes, and step-by-step cooking preparation instructions.
            </p>
          </div>
        </Link>
        <Link to="/verify-foods" style={{ textDecoration: 'none' }}>
          <div className="card" style={{ cursor: 'pointer', transition: 'transform 0.15s, box-shadow 0.15s' }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', color: '#059669' }}>
              <ShieldCheck size={18} />
              <span>Food Verification Desk</span>
            </h3>
            <p className="text-sm text-muted" style={{ margin: 0 }}>
              Audit unverified submissions, review allergen warnings, and grant clinical safety certification badges.
            </p>
          </div>
        </Link>
      </div>

      {/* ── Full Food Details Modal ─────────────────────────────────── */}
      {detailModalFood && (
        <div className="modal-overlay" onClick={() => setDetailModalFood(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <span className="modal-title">Food Details</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setDetailModalFood(null)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
              {detailModalFood.pic && (
                <div style={{ margin: '0 -1.5rem 1.25rem', overflow: 'hidden', maxHeight: 220 }}>
                  <img src={detailModalFood.pic} alt={detailModalFood.name}
                    style={{ width: '100%', height: 220, objectFit: 'cover' }}
                    onError={e => { e.target.parentElement.style.display = 'none'; }} />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>{detailModalFood.name}</h2>
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-neutral">{detailModalFood.category || 'Other'}</span>
                    <span className={`badge ${detailModalFood.verified ? 'badge-success' : 'badge-warning'}`}>
                      {detailModalFood.verified ? '✓ Verified' : 'Pending'}
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--color-primary)', lineHeight: 1 }}>{detailModalFood.calories}</div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>kcal / serving</div>
                </div>
              </div>

              <div className="grid-macro-3" style={{ marginBottom: '1rem' }}>
                {[
                  { label: 'Protein', value: detailModalFood.macronutrients?.protein ?? 0, unit: 'g', color: '#3b82f6' },
                  { label: 'Carbs', value: detailModalFood.macronutrients?.carbs ?? 0, unit: 'g', color: '#f59e0b' },
                  { label: 'Fat', value: detailModalFood.macronutrients?.fat ?? 0, unit: 'g', color: '#ef4444' },
                ].map(m => (
                  <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '0.6rem 0.75rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: m.color }}>{m.value}{m.unit}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{m.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid-macro-4" style={{ marginBottom: '1rem' }}>
                {[
                  { label: 'Sodium', value: detailModalFood.sodium ? `${detailModalFood.sodium}mg` : '—' },
                  { label: 'Sugar', value: detailModalFood.sugar ? `${detailModalFood.sugar}g` : '—' },
                  { label: 'Weight', value: detailModalFood.food_weight ? `${detailModalFood.food_weight}g` : '—' },
                  { label: 'Servings', value: detailModalFood.servings || 1 },
                ].map(item => (
                  <div key={item.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '0.6rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.value}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{item.label}</div>
                  </div>
                ))}
              </div>

              {(detailModalFood.dietaryTags?.length > 0 || detailModalFood.allergens?.length > 0) && (
                <div style={{ marginBottom: '1rem' }}>
                  {detailModalFood.dietaryTags?.length > 0 && (
                    <div style={{ marginBottom: '0.5rem' }}>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>DIETARY TAGS</div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {detailModalFood.dietaryTags.map(t => <span key={t} className="diet-tag" style={{ fontSize: '0.72rem' }}>{t}</span>)}
                      </div>
                    </div>
                  )}
                  {detailModalFood.allergens?.length > 0 && (
                    <div>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>ALLERGENS</div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {detailModalFood.allergens.map(a => <span key={a} className="tag tag-allergen" style={{ fontSize: '0.72rem' }}>{a}</span>)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(detailModalFood.ingredients || detailModalFood.instructions) && (
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <BookOpen size={14} color="var(--color-primary)" /> Recipe Information
                  </div>
                  {detailModalFood.ingredients && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>INGREDIENTS</div>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', whiteSpace: 'pre-wrap' }}>{detailModalFood.ingredients}</p>
                    </div>
                  )}
                  {detailModalFood.instructions && (
                    <div>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>INSTRUCTIONS</div>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', whiteSpace: 'pre-wrap' }}>{detailModalFood.instructions}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setDetailModalFood(null)}>Close</button>
              <button className="btn btn-ghost"
                onClick={() => { handleVerify(detailModalFood, !detailModalFood.verified); setDetailModalFood(null); }}
                style={{ color: detailModalFood.verified ? 'var(--color-danger)' : '#059669' }}>
                <ShieldCheck size={14} style={{ marginRight: 4 }} />
                {detailModalFood.verified ? 'Revoke Verification' : 'Certify Food'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
