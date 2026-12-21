import {
  addDoc,
  collection,
  doc,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Apple,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Info,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { getTodayMYT } from '../../utils/mealSchedule';
import { db } from '../../firebase';
import LoginPromptBanner from '../../components/LoginPromptBanner';
import Pagination from '../../components/Pagination';

const CATEGORIES = ['All', 'Protein', 'Carbohydrates', 'Vegetables', 'Fruits', 'Dairy', 'Snacks', 'Beverages', 'Other'];
const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

const EMPTY_MANUAL_FORM = {
  name: '',
  category: 'Protein',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  sodium: '',
  sugar: '',
  servings: '1',
  food_weight: '100',
  pic: '',
  ingredients: '',
  instructions: '',
  dietaryTags: '',
  allergens: '',
  verified: false,
};

export default function NutritionalInfoPage() {
  const { currentUser, userProfile } = useAuth();
  const canManageFoods = userProfile?.role === 'nutritionist' || userProfile?.role === 'admin';
  const navigate = useNavigate();

  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [PAGE_SIZE, setPageSize] = useState(() => (typeof window !== 'undefined' && window.innerWidth <= 768 ? 4 : 9));
  useEffect(() => {
    function onResize() {
      setPageSize(window.innerWidth <= 768 ? 4 : 9);
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [selectedFood, setSelectedFood] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // Manual Add Food Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState(EMPTY_MANUAL_FORM);
  const [addSaving, setAddSaving] = useState(false);

  // Quick Action Modal states
  const [logModalFood, setLogModalFood] = useState(null);
  const [logMealType, setLogMealType] = useState('lunch');
  const [logDate, setLogDate] = useState(getTodayMYT());
  const [logSaving, setLogSaving] = useState(false);

  const [planModalFood, setPlanModalFood] = useState(null);
  const [planDay, setPlanDay] = useState('Monday');
  const [planMealType, setPlanMealType] = useState('lunch');
  const [planSaving, setPlanSaving] = useState(false);

  function withTimeout(promise, ms = 1200) {
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), ms)
    );
    return Promise.race([promise, timeout]);
  }

  async function loadFoods() {
    setLoading(true);
    const localList = syncAndGetFoodCatalog();
    setFoods(localList);
    setLoading(false);

    try {
      const snap = await withTimeout(getDocs(collection(db, 'foods')), 1200);
      if (!snap.empty) {
        const fetched = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(f => f && !DUMMY_IDS.has(f.id));
        if (fetched.length > 0) {
          setFoods(syncAndGetFoodCatalog(fetched));
        }
      }
    } catch (err) {
      console.warn('Firestore foods sync skipped, using clean library:', err.message);
    }
  }

  useEffect(() => {
    loadFoods();
  }, []);

  function showToast(msg) {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  }

  async function handleSaveManualFood(e) {
    e.preventDefault();
    if (!manualForm.name.trim()) return;
    setAddSaving(true);

    const allergensList = manualForm.allergens
      ? manualForm.allergens.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const tagsList = manualForm.dietaryTags
      ? manualForm.dietaryTags.split(',').map(s => s.trim()).filter(Boolean)
      : [];

    const isVerified = canManageFoods ? !!manualForm.verified : false;

    const newFood = {
      id: 'food_' + Date.now(),
      name: manualForm.name.trim(),
      category: manualForm.category || 'Other',
      calories: parseFloat(manualForm.calories) || 0,
      macronutrients: {
        protein: parseFloat(manualForm.protein) || 0,
        carbs: parseFloat(manualForm.carbs) || 0,
        fat: parseFloat(manualForm.fat) || 0,
      },
      sodium: parseFloat(manualForm.sodium) || 0,
      sugar: parseFloat(manualForm.sugar) || 0,
      servings: parseFloat(manualForm.servings) || 1,
      food_weight: parseFloat(manualForm.food_weight) || 100,
      pic: manualForm.pic || '',
      ingredients: manualForm.ingredients || '',
      instructions: manualForm.instructions || '',
      allergens: allergensList,
      dietaryTags: tagsList,
      verified: isVerified,
      createdBy: currentUser?.uid || 'user',
      createdAt: new Date().toISOString(),
    };

    const updated = [newFood, ...foods];
    setFoods(updated);
    localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));

    try {
      await withTimeout(addDoc(collection(db, 'foods'), { ...newFood, createdAt: serverTimestamp() }), 1200);
    } catch (e) {
      console.warn('Firestore food save skipped, stored locally.');
    }

    setAddSaving(false);
    setAddModalOpen(false);
    setManualForm(EMPTY_MANUAL_FORM);
    showToast(
      isVerified
        ? `✓ "${newFood.name}" added and clinically certified!`
        : `✓ "${newFood.name}" submitted! It will appear in the nutritionist verification queue.`
    );
  }

  // Quick Log to Dietary Log
  async function handleQuickLog(e) {
    e.preventDefault();
    if (!logModalFood) return;
    setLogSaving(true);

    const userKey = currentUser?.uid || 'guest';
    const p = logModalFood.macronutrients?.protein ?? logModalFood.protein ?? 0;
    const c = logModalFood.macronutrients?.carbs ?? logModalFood.carbs ?? 0;
    const f = logModalFood.macronutrients?.fat ?? logModalFood.fat ?? 0;

    const newLog = {
      id: 'log_' + Date.now(),
      clientId: currentUser?.uid || 'guest',
      date: logDate,
      mealType: logMealType,
      foodName: logModalFood.name,
      foodId: logModalFood.id || null,
      calories: parseFloat(logModalFood.calories) || 0,
      protein: parseFloat(p) || 0,
      carbs: parseFloat(c) || 0,
      fat: parseFloat(f) || 0,
      servingSize: logModalFood.servings ? `${logModalFood.servings} serving (${logModalFood.food_weight || 100}g)` : '1 serving',
      createdAt: new Date().toISOString(),
    };

    const existingLogs = JSON.parse(localStorage.getItem(`fitbite_logs_${userKey}_${logDate}`) || '[]');
    const updatedLogs = [...existingLogs, newLog];
    localStorage.setItem(`fitbite_logs_${userKey}_${logDate}`, JSON.stringify(updatedLogs));

    if (currentUser?.uid) {
      try {
        await withTimeout(addDoc(collection(db, 'dietaryLogs'), { ...newLog, createdAt: serverTimestamp() }), 1000);
      } catch (err) {
        console.warn('Firestore log save skipped, stored locally.');
      }
    }

    setLogSaving(false);
    setLogModalFood(null);
    showToast(`✓ "${logModalFood.name}" added to your Dietary Log for ${logDate}!`);
  }

  // Quick Add to Meal Plan
  async function handleQuickAddToPlan(e) {
    e.preventDefault();
    if (!planModalFood) return;
    setPlanSaving(true);

    const userKey = currentUser?.uid || 'guest';
    const planItems = JSON.parse(localStorage.getItem(`fitbite_mealPlan_${userKey}`) || '[]');

    const newItem = {
      id: 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      mealPlanId: 'plan_' + userKey,
      dayOfWeek: planDay,
      mealType: planMealType.toLowerCase(),
      foodId: planModalFood.id,
      foodName: planModalFood.name,
      calories: planModalFood.calories || 0,
      quantity: 1,
      createdAt: new Date().toISOString(),
    };

    const updated = [...planItems, newItem];
    localStorage.setItem(`fitbite_mealPlan_${userKey}`, JSON.stringify(updated));

    if (currentUser?.uid) {
      try {
        await withTimeout(addDoc(collection(db, 'mealPlanItems'), {
          ...newItem,
          clientId: currentUser.uid,
          createdAt: serverTimestamp(),
        }), 1000);
      } catch (err) {
        console.warn('Firestore meal plan item skipped, saved locally.');
      }
    }

    setPlanSaving(false);
    setPlanModalFood(null);
    showToast(`✓ "${planModalFood.name}" scheduled for ${planDay} (${planMealType})!`);
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [search, category, onlyVerified]);

  const displayed = foods.filter((f) => {
    const searchLower = search.toLowerCase();
    const matchSearch =
      f.name?.toLowerCase().includes(searchLower) ||
      (f.category || '').toLowerCase().includes(searchLower) ||
      (f.dietaryTags || []).some(t => t.toLowerCase().includes(searchLower)) ||
      (f.ingredients || '').toLowerCase().includes(searchLower);

    const matchCat = category === 'All' || (f.category || 'Other') === category;
    const matchVerified = !onlyVerified || f.verified;

    return matchSearch && matchCat && matchVerified;
  });

  const totalPages = Math.max(1, Math.ceil(displayed.length / PAGE_SIZE));
  const paginatedDisplayed = displayed.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="page" style={{ paddingBottom: '3rem' }}>
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: '1.25rem' }}>
        <span className="page-eyebrow">Nutritional Library</span>
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span>Food Database &amp; Nutrition Directory</span>
        </h1>
        <p className="page-subtitle">
          Explore the official clinical food database — inspect verified calorie targets, macronutrient breakdowns, allergens, and recipes.
        </p>
      </div>

      {/* Guest notice */}
      {!currentUser && (
        <LoginPromptBanner
          title="Personalize Your Experience"
          message="Sign in or register to log meals directly into your daily tracker and customize your weekly nutrition schedule."
          featureName="Food Database"
        />
      )}

      {/* Toast alert */}
      {toastMessage && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <CheckCircle2 size={18} color="#2D6A4F" />
            <span>{toastMessage}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setToastMessage('')}>
            ✕
          </button>
        </div>
      )}

      {/* ── Search & Filter Controls ─────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search-bar" style={{ flex: '1 1 280px', maxWidth: 420 }}>
          <Search size={14} className="search-bar-icon" />
          <input
            id="nutri-search"
            type="search"
            placeholder="Search foods, ingredients, dietary tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {canManageFoods && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAddModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <PlusCircle size={15} /> Add Food Record
          </button>
        )}

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', cursor: 'pointer', userSelect: 'none', background: 'var(--color-bg)', border: '1px solid var(--color-border)', padding: '0.45rem 0.85rem', borderRadius: 8 }}>
          <input
            type="checkbox"
            checked={onlyVerified}
            onChange={(e) => setOnlyVerified(e.target.checked)}
            style={{ cursor: 'pointer' }}
          />
          <ShieldCheck size={14} color="#059669" />
          <span style={{ fontWeight: 600 }}>Clinically Verified Only</span>
        </label>
      </div>

      {/* Category Tabs */}
      <div className="tabs-scrollable" style={{ marginBottom: '1.25rem', display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`tab-btn${category === cat ? ' active' : ''}`}
            onClick={() => setCategory(cat)}
            id={`cat-${cat.toLowerCase().replace(' ', '_')}`}
            style={{ fontSize: '0.82rem', padding: '0.35rem 0.8rem', whiteSpace: 'nowrap' }}
          >
            {cat}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <p className="text-sm text-muted" style={{ margin: 0 }}>
          Showing <strong>{displayed.length}</strong> of {foods.length} items from database
        </p>
        <Link to="/recommendations" className="text-sm" style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <Sparkles size={13} /> View AI Recommendations →
        </Link>
      </div>

      {/* ── Food Cards Grid ─────────────────────────────────────────── */}
      {loading ? (
        <div className="loading-overlay">
          <div className="spinner spinner-lg" />
          <span>Syncing nutritional database...</span>
        </div>
      ) : displayed.length === 0 ? (
        <div className="empty-state" style={{ padding: '3.5rem 1rem' }}>
          <Apple size={44} className="empty-state-icon" />
          <div className="empty-state-title" style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.5rem' }}>
            No food records found
          </div>
          <div className="empty-state-text" style={{ maxWidth: 420, margin: '0.5rem auto 1.5rem' }}>
            {canManageFoods
              ? 'No food items currently match your criteria. You can add new verified items to the database.'
              : 'No foods currently match your search or filter. Try clearing filters or searching for another ingredient.'}
          </div>
          {canManageFoods && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setAddModalOpen(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <PlusCircle size={15} /> Add First Food Record
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 310px), 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
            {paginatedDisplayed.map((food) => {
            const p = food.macronutrients?.protein ?? food.protein ?? 0;
            const c = food.macronutrients?.carbs ?? food.carbs ?? 0;
            const fat = food.macronutrients?.fat ?? food.fat ?? 0;

            return (
              <div
                key={food.id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  cursor: 'pointer',
                  transition: 'transform 0.15s, box-shadow 0.15s',
                  border: selectedFood?.id === food.id ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                }}
                onClick={() => setSelectedFood(food)}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = '';
                  e.currentTarget.style.transform = '';
                }}
              >
                {/* Header info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
                  <div style={{ flex: 1, paddingRight: '0.5rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)', marginBottom: '0.2rem' }}>
                      {food.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                      {food.category || 'Other'} {food.food_weight ? `· ${food.food_weight}g` : ''} {food.servings ? `· ${food.servings} serving` : ''}
                    </div>
                  </div>
                  <span
                    className={`badge ${food.verified ? 'badge-success' : 'badge-warning'}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem' }}
                  >
                    {food.verified ? <ShieldCheck size={11} /> : <Clock size={11} />}
                    {food.verified ? 'Certified' : 'Pending'}
                  </span>
                </div>

                {/* Macro Pills Grid */}
                <div className="grid-macro-4" style={{ gap: '0.4rem', marginBottom: '0.75rem' }}>
                  {[
                    { label: 'Calories', value: food.calories, unit: 'kcal', color: 'var(--color-primary)' },
                    { label: 'Protein', value: p, unit: 'g', color: '#6B46C1' },
                    { label: 'Carbs', value: c, unit: 'g', color: '#D69E2E' },
                    { label: 'Fat', value: fat, unit: 'g', color: '#E53E3E' },
                  ].map(({ label, value, unit, color }) => (
                    <div key={label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', padding: '0.4rem 0.2rem', borderRadius: 6, textAlign: 'center' }}>
                      <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>{label}</div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem', color }}>
                        {value}<span style={{ fontSize: '0.62rem', fontWeight: 500 }}>{unit}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Micro info */}
                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: '0.6rem' }}>
                  <span>Sodium: <strong>{food.sodium ?? 0}mg</strong></span>
                  <span>Sugar: <strong>{food.sugar ?? 0}g</strong></span>
                </div>

                {/* Dietary Tags & Allergens */}
                <div className="tag-row" style={{ marginBottom: '1rem', flex: 1 }}>
                  {(food.allergens || []).map((a) => (
                    <span key={a} className="tag tag-allergen" style={{ fontSize: '0.7rem' }}>
                      {a}
                    </span>
                  ))}
                  {(food.dietaryTags || []).map((t) => (
                    <span key={t} className="tag" style={{ fontSize: '0.7rem' }}>
                      {t}
                    </span>
                  ))}
                </div>

                {/* Action footer */}
                <div
                  style={{
                    display: 'flex',
                    gap: '0.5rem',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid var(--color-border)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                    onClick={() => setLogModalFood(food)}
                    title="Log this food to your daily tracker"
                  >
                    <BookOpen size={12} /> Log Meal
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                    onClick={() => setPlanModalFood(food)}
                    title="Schedule this food in your weekly meal plan"
                  >
                    <Calendar size={12} /> Add to Plan
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => setSelectedFood(food)}
                    title="View full recipe and nutrition specs"
                  >
                    <Info size={13} />
                  </button>
                </div>
              </div>
            );
          })}
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={displayed.length}
              pageSize={PAGE_SIZE}
              onPageChange={(page) => {
                setCurrentPage(page);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              itemLabel="foods"
            />
          </div>
        </>
      )}

      {/* ── Manual Add Food Modal ───────────────────────────────────── */}
      {addModalOpen && (
        <div className="modal-overlay" onClick={() => setAddModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <span className="modal-title">Add Food Record</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setAddModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveManualFood}>
              <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
                <div className="form-row">
                  <div className="form-group" style={{ flex: 2 }}>
                    <label className="form-label" htmlFor="manual-name">Food Name *</label>
                    <input
                      id="manual-name"
                      type="text"
                      required
                      className="form-input"
                      placeholder="e.g. Ayam Percik Bakar"
                      value={manualForm.name}
                      onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="manual-cat">Category</label>
                    <select
                      id="manual-cat"
                      className="form-select"
                      value={manualForm.category}
                      onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
                    >
                      {CATEGORIES.filter(c => c !== 'All').map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="nutri-grid" style={{ marginBottom: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="manual-cal">Calories (kcal) *</label>
                    <input
                      id="manual-cal"
                      type="number"
                      required
                      min="0"
                      step="1"
                      className="form-input"
                      placeholder="200"
                      value={manualForm.calories}
                      onChange={(e) => setManualForm({ ...manualForm, calories: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="manual-prot">Protein (g)</label>
                    <input
                      id="manual-prot"
                      type="number"
                      min="0"
                      step="0.1"
                      className="form-input"
                      placeholder="25"
                      value={manualForm.protein}
                      onChange={(e) => setManualForm({ ...manualForm, protein: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="manual-carb">Carbs (g)</label>
                    <input
                      id="manual-carb"
                      type="number"
                      min="0"
                      step="0.1"
                      className="form-input"
                      placeholder="10"
                      value={manualForm.carbs}
                      onChange={(e) => setManualForm({ ...manualForm, carbs: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="manual-fat">Fat (g)</label>
                    <input
                      id="manual-fat"
                      type="number"
                      min="0"
                      step="0.1"
                      className="form-input"
                      placeholder="5"
                      value={manualForm.fat}
                      onChange={(e) => setManualForm({ ...manualForm, fat: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="manual-sod">Sodium (mg)</label>
                    <input
                      id="manual-sod"
                      type="number"
                      min="0"
                      className="form-input"
                      placeholder="50"
                      value={manualForm.sodium}
                      onChange={(e) => setManualForm({ ...manualForm, sodium: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="manual-sug">Sugar (g)</label>
                    <input
                      id="manual-sug"
                      type="number"
                      min="0"
                      step="0.1"
                      className="form-input"
                      placeholder="2"
                      value={manualForm.sugar}
                      onChange={(e) => setManualForm({ ...manualForm, sugar: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="manual-weight">Serving Weight (g)</label>
                    <input
                      id="manual-weight"
                      type="number"
                      min="1"
                      className="form-input"
                      placeholder="100"
                      value={manualForm.food_weight}
                      onChange={(e) => setManualForm({ ...manualForm, food_weight: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="manual-tags">Dietary Tags (comma separated)</label>
                    <input
                      id="manual-tags"
                      type="text"
                      className="form-input"
                      placeholder="e.g. Halal, High Protein, Gluten-Free"
                      value={manualForm.dietaryTags}
                      onChange={(e) => setManualForm({ ...manualForm, dietaryTags: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="manual-allergens">Allergens (comma separated)</label>
                  <input
                    id="manual-allergens"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Peanuts, Dairy, Gluten"
                    value={manualForm.allergens}
                    onChange={(e) => setManualForm({ ...manualForm, allergens: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" htmlFor="manual-servings">Servings</label>
                    <input
                      id="manual-servings"
                      type="text"
                      className="form-input"
                      placeholder="e.g. 1"
                      value={manualForm.servings}
                      onChange={(e) => setManualForm({ ...manualForm, servings: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ flex: 2 }}>
                    <label className="form-label" htmlFor="manual-pic">Image URL (optional)</label>
                    <input
                      id="manual-pic"
                      type="url"
                      className="form-input"
                      placeholder="https://..."
                      value={manualForm.pic}
                      onChange={(e) => setManualForm({ ...manualForm, pic: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="manual-ingr">Ingredients</label>
                  <textarea
                    id="manual-ingr"
                    rows={2}
                    className="form-control"
                    placeholder="e.g. Dada ayam, serai, halia, kunyit, santan cair"
                    value={manualForm.ingredients}
                    onChange={(e) => setManualForm({ ...manualForm, ingredients: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="manual-inst">Preparation / Recipe Instructions</label>
                  <textarea
                    id="manual-inst"
                    rows={2}
                    className="form-control"
                    placeholder="e.g. Grill over medium-high heat for 6-8 minutes each side."
                    value={manualForm.instructions}
                    onChange={(e) => setManualForm({ ...manualForm, instructions: e.target.value })}
                  />
                </div>

                {canManageFoods ? (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      checked={manualForm.verified}
                      onChange={(e) => setManualForm({ ...manualForm, verified: e.target.checked })}
                    />
                    <span>Mark as Certified &amp; Verified</span>
                  </label>
                ) : (
                  <div className="alert alert-info" style={{ fontSize: '0.8rem', padding: '0.5rem 0.75rem', margin: '0.5rem 0 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Info size={14} />
                    <span>Your submitted food will be reviewed and certified by our clinical nutritionists.</span>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setAddModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={addSaving}>
                  {addSaving ? <span className="spinner" /> : 'Save Food to Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Detail Modal ────────────────────────────────────────────── */}
      {selectedFood && (
        <div className="modal-overlay" onClick={() => setSelectedFood(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <span className="modal-title">Nutritional Specifications</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setSelectedFood(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
              {selectedFood.pic && (
                <div style={{ margin: '0 -1.5rem 1.25rem', overflow: 'hidden', maxHeight: 220 }}>
                  <img
                    src={selectedFood.pic}
                    alt={selectedFood.name}
                    style={{ width: '100%', height: 220, objectFit: 'cover' }}
                    onError={(e) => { e.target.parentElement.style.display = 'none'; }}
                  />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>{selectedFood.name}</h2>
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-neutral">{selectedFood.category || 'Other'}</span>
                    <span className={`badge ${selectedFood.verified ? 'badge-success' : 'badge-warning'}`}>
                      {selectedFood.verified ? '✓ Clinically Certified' : 'Verification Pending'}
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--color-primary)', lineHeight: 1 }}>
                    {selectedFood.calories}
                  </div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>kcal / serving</div>
                </div>
              </div>

              {/* Detailed Macros */}
              <div className="grid-macro-3" style={{ marginBottom: '1rem' }}>
                {[
                  { label: 'Protein', value: selectedFood.macronutrients?.protein ?? selectedFood.protein ?? 0, unit: 'g', color: '#3b82f6' },
                  { label: 'Carbohydrates', value: selectedFood.macronutrients?.carbs ?? selectedFood.carbs ?? 0, unit: 'g', color: '#f59e0b' },
                  { label: 'Healthy Fats', value: selectedFood.macronutrients?.fat ?? selectedFood.fat ?? 0, unit: 'g', color: '#ef4444' },
                ].map((m) => (
                  <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '0.6rem 0.75rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: m.color }}>{m.value}{m.unit}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{m.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid-macro-4" style={{ marginBottom: '1rem' }}>
                {[
                  { label: 'Sodium', value: selectedFood.sodium ? `${selectedFood.sodium}mg` : '0mg' },
                  { label: 'Sugar', value: selectedFood.sugar ? `${selectedFood.sugar}g` : '0g' },
                  { label: 'Serving Weight', value: selectedFood.food_weight ? `${selectedFood.food_weight}g` : '100g' },
                  { label: 'Servings', value: selectedFood.servings || 1 },
                ].map((item) => (
                  <div key={item.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '0.5rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.value}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{item.label}</div>
                  </div>
                ))}
              </div>

              {(selectedFood.dietaryTags?.length > 0 || selectedFood.allergens?.length > 0) && (
                <div style={{ marginBottom: '1rem' }}>
                  {selectedFood.dietaryTags?.length > 0 && (
                    <div style={{ marginBottom: '0.5rem' }}>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>DIETARY CERTIFICATIONS</div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {selectedFood.dietaryTags.map((t) => <span key={t} className="diet-tag" style={{ fontSize: '0.72rem' }}>{t}</span>)}
                      </div>
                    </div>
                  )}
                  {selectedFood.allergens?.length > 0 && (
                    <div>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-danger)', marginBottom: '0.3rem' }}>ALLERGEN NOTICE</div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {selectedFood.allergens.map((a) => <span key={a} className="tag tag-allergen" style={{ fontSize: '0.72rem' }}>{a}</span>)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Recipe & Cooking Instructions */}
              {(selectedFood.ingredients || selectedFood.instructions) && (
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem', marginTop: '0.5rem' }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--color-primary)' }}>
                    <BookOpen size={14} /> Recipe &amp; Preparation Instructions
                  </div>
                  {selectedFood.ingredients && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.2rem' }}>INGREDIENTS</div>
                      <p style={{ margin: 0, fontSize: '0.85rem', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{selectedFood.ingredients}</p>
                    </div>
                  )}
                  {selectedFood.instructions && (
                    <div>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.2rem' }}>METHOD / INSTRUCTIONS</div>
                      <p style={{ margin: 0, fontSize: '0.85rem', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{selectedFood.instructions}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button className="btn btn-ghost" onClick={() => setSelectedFood(null)}>Close</button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    const f = selectedFood;
                    setSelectedFood(null);
                    setLogModalFood(f);
                  }}
                >
                  <BookOpen size={14} style={{ marginRight: 4 }} /> Log to Tracker
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    const f = selectedFood;
                    setSelectedFood(null);
                    setPlanModalFood(f);
                  }}
                >
                  <Calendar size={14} style={{ marginRight: 4 }} /> Add to Meal Plan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Quick Log Modal ─────────────────────────────────────────── */}
      {logModalFood && (
        <div className="modal-overlay" onClick={() => setLogModalFood(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <span className="modal-title">Log "{logModalFood.name}"</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setLogModalFood(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleQuickLog}>
              <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
                <p className="text-sm text-muted" style={{ marginBottom: '1rem' }}>
                  Log nutritional data ({logModalFood.calories} kcal · {logModalFood.macronutrients?.protein ?? logModalFood.protein ?? 0}g protein) into your daily intake.
                </p>
                <div className="form-group">
                  <label className="form-label" htmlFor="quick-log-meal">Meal Slot</label>
                  <select
                    id="quick-log-meal"
                    className="form-select"
                    value={logMealType}
                    onChange={(e) => setLogMealType(e.target.value)}
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="quick-log-date">Log Date</label>
                  <input
                    id="quick-log-date"
                    type="date"
                    className="form-input"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setLogModalFood(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={logSaving}>
                  {logSaving ? <span className="spinner" /> : 'Confirm & Log Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Quick Meal Plan Modal ───────────────────────────────────── */}
      {planModalFood && (
        <div className="modal-overlay" onClick={() => setPlanModalFood(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <span className="modal-title">Add to Weekly Meal Plan</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setPlanModalFood(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleQuickAddToPlan}>
              <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
                <p className="text-sm text-muted" style={{ marginBottom: '1rem' }}>
                  Schedule <strong>{planModalFood.name}</strong> ({planModalFood.calories} kcal) into your weekly timetable.
                </p>
                <div className="form-group">
                  <label className="form-label" htmlFor="quick-plan-day">Day of Week</label>
                  <select
                    id="quick-plan-day"
                    className="form-select"
                    value={planDay}
                    onChange={(e) => setPlanDay(e.target.value)}
                  >
                    {DAYS_OF_WEEK.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="quick-plan-meal">Meal Slot</label>
                  <select
                    id="quick-plan-meal"
                    className="form-select"
                    value={planMealType}
                    onChange={(e) => setPlanMealType(e.target.value)}
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setPlanModalFood(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={planSaving}>
                  {planSaving ? <span className="spinner" /> : 'Save to Meal Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
