import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { AlertCircle, BookOpen, Calendar, Check, CheckCircle, Plus, Search, Sparkles, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { rankFoods } from '../../utils/recommendationEngine';
import { explainRecommendation } from '../../services/geminiService';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { getTodayMYT } from '../../utils/mealSchedule';
import LoginPromptBanner from '../../components/LoginPromptBanner';
import Pagination from '../../components/Pagination';

const STATUS_CONFIG = {
  recommended: { label: 'Recommended', icon: CheckCircle, iconColor: 'var(--color-primary)', badgeClass: 'badge-success' },
  caution: { label: 'Caution', icon: AlertCircle, iconColor: 'var(--color-warning)', badgeClass: 'badge-warning' },
  avoid: { label: 'Avoid', icon: XCircle, iconColor: 'var(--color-danger)', badgeClass: 'badge-danger' },
};

function ScoreBar({ score, status }) {
  return (
    <div className="score-bar-wrap">
      <div className="score-bar-track">
        <div className={`score-bar-fill ${status}`} style={{ width: `${score}%` }} />
      </div>
      <span className="score-value" style={{ color: status === 'recommended' ? 'var(--color-primary)' : status === 'caution' ? 'var(--color-warning)' : 'var(--color-danger)' }}>
        {score}
      </span>
    </div>
  );
}

function FoodResultCard({ food, evaluation, currentUser, healthProfile, onLogMeal, onAddToPlan }) {
  const config = STATUS_CONFIG[evaluation.status] || STATUS_CONFIG.recommended;
  const Icon = config.icon;
  const [explanation, setExplanation] = useState('');
  const [loadingExpl, setLoadingExpl] = useState(false);

  async function fetchExplanation() {
    if (!currentUser) {
      setExplanation('Please log in first to use personalized AI explanations.');
      return;
    }
    if (explanation) return;
    setLoadingExpl(true);
    try {
      const res = await explainRecommendation(food, healthProfile || {}, evaluation);
      setExplanation(res.explanation);
    } catch {
      setExplanation('AI explanation unavailable (proxy not running).');
    } finally {
      setLoadingExpl(false);
    }
  }

  return (
    <div className="food-card" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="food-card-header">
        <div>
          <div className="food-card-name">{food.name}</div>
          <ScoreBar score={evaluation.score} status={evaluation.status} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Icon size={18} color={config.iconColor} />
          <span className={`badge ${config.badgeClass}`}>{config.label}</span>
        </div>
      </div>

      {/* Macros */}
      <div className="macro-row">
        <div className="macro-item">
          <span className="macro-label">Calories</span>
          <span className="macro-value">{food.calories} kcal</span>
        </div>
        <div className="macro-item">
          <span className="macro-label">Protein</span>
          <span className="macro-value">{food.macronutrients?.protein ?? food.protein ?? 0}g</span>
        </div>
        <div className="macro-item">
          <span className="macro-label">Carbs</span>
          <span className="macro-value">{food.macronutrients?.carbs ?? food.carbs ?? 0}g</span>
        </div>
        <div className="macro-item">
          <span className="macro-label">Fat</span>
          <span className="macro-value">{food.macronutrients?.fat ?? food.fat ?? 0}g</span>
        </div>
      </div>

      {/* Reasons */}
      {evaluation.reasons.length > 0 && (
        <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
          {evaluation.reasons.map((r, i) => (
            <li key={i} style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '0.25rem' }}>{r}</li>
          ))}
        </ul>
      )}

      {/* Tags */}
      <div className="tag-row">
        {(food.allergens || []).map((a) => <span key={a} className="tag tag-allergen">{a}</span>)}
        {(food.dietaryTags || []).map((t) => <span key={t} className="tag">{t}</span>)}
      </div>

      {/* AI Explanation */}
      {explanation && (
        <div className="alert alert-info" style={{ margin: '0.5rem 0' }}>
          <span style={{ fontSize: 'var(--font-size-xs)' }}>{explanation}</span>
        </div>
      )}

      {/* Action Pipeline: Log Meal + Plan Meal + AI Explanation */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center', marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid var(--color-border-light)' }}>
        <button
          type="button"
          className="btn btn-primary btn-xs"
          onClick={() => onLogMeal(food)}
          id={`log-meal-btn-${food.id}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          title="Record this food in today's Dietary Log"
        >
          <BookOpen size={12} /> Log Food
        </button>

        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => onAddToPlan(food)}
          id={`plan-meal-btn-${food.id}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          title="Schedule this food into your Weekly Meal Planner"
        >
          <Calendar size={12} /> Add to Plan
        </button>

        {!explanation && (
          <button
            type="button"
            className="btn btn-ai btn-xs"
            onClick={fetchExplanation}
            disabled={loadingExpl}
            id={`explain-ai-btn-${food.id}`}
            style={{ marginLeft: 'auto' }}
          >
            {loadingExpl ? <><span className="spinner" /> Explaining...</> : 'AI Explain'}
          </button>
        )}
      </div>
    </div>
  );
}

const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

export default function RecommendationsPage() {
  const { currentUser } = useAuth();
  const [foods, setFoods] = useState([]);
  const [healthProfile, setHealthProfile] = useState(null);
  const [ranked, setRanked] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 6; // 2x3 grid layout on desktop
  const [loading, setLoading] = useState(true);
  const [noProfile, setNoProfile] = useState(false);

  // Quick Log & Add to Plan Pipeline States
  const [logModalFood, setLogModalFood] = useState(null);
  const [logMealType, setLogMealType] = useState('lunch');
  const [logServing, setLogServing] = useState('1 serving');

  const [planModalFood, setPlanModalFood] = useState(null);
  const [planDay, setPlanDay] = useState('Monday');
  const [planMealType, setPlanMealType] = useState('Lunch');

  const [feedbackToast, setFeedbackToast] = useState('');

  function triggerLogModal(food) {
    const h = new Date().getHours();
    const defaultType = h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
    setLogMealType(defaultType);
    setLogServing('1 serving');
    setLogModalFood(food);
  }

  async function confirmLogMeal() {
    if (!logModalFood || !currentUser?.uid) return;
    const today = getTodayMYT();
    const userKey = currentUser.uid;
    const currentLogs = JSON.parse(localStorage.getItem(`fitbite_logs_${userKey}_${today}`) || '[]');

    const newLog = {
      id: 'log_' + Date.now(),
      clientId: userKey,
      date: today,
      mealType: logMealType,
      foodName: logModalFood.name,
      foodId: logModalFood.id,
      calories: logModalFood.calories || 0,
      protein: logModalFood.macronutrients?.protein ?? logModalFood.protein ?? 0,
      carbs: logModalFood.macronutrients?.carbs ?? logModalFood.carbs ?? 0,
      fat: logModalFood.macronutrients?.fat ?? logModalFood.fat ?? 0,
      servingSize: logServing,
      createdAt: new Date().toISOString(),
    };

    const updated = [...currentLogs, newLog];
    localStorage.setItem(`fitbite_logs_${userKey}_${today}`, JSON.stringify(updated));

    try {
      await addDoc(collection(db, 'dietaryLogs'), { ...newLog, createdAt: serverTimestamp() });
    } catch (e) {
      console.warn('Firestore log save skipped, stored locally.');
    }

    setFeedbackToast(`✓ Logged "${logModalFood.name}" to today's ${logMealType}!`);
    setTimeout(() => setFeedbackToast(''), 4500);
    setLogModalFood(null);
  }

  function triggerPlanModal(food) {
    setPlanModalFood(food);
  }

  async function confirmAddToPlan() {
    if (!planModalFood || !currentUser?.uid) return;
    const userKey = currentUser.uid;
    const currentItems = JSON.parse(localStorage.getItem(`fitbite_mealPlan_${userKey}`) || '[]');

    const newItem = {
      id: 'item_' + Date.now(),
      mealPlanId: 'local_plan',
      dayOfWeek: planDay,
      mealType: planMealType.toLowerCase(),
      foodId: planModalFood.id,
      foodName: planModalFood.name,
      calories: planModalFood.calories || 0,
      quantity: 1,
      createdAt: new Date().toISOString(),
    };

    const updated = [...currentItems, newItem];
    localStorage.setItem(`fitbite_mealPlan_${userKey}`, JSON.stringify(updated));

    try {
      await addDoc(collection(db, 'mealPlanItems'), { ...newItem, createdAt: serverTimestamp() });
    } catch (e) {
      console.warn('Firestore meal item save skipped, stored locally.');
    }

    setFeedbackToast(`✓ Scheduled "${planModalFood.name}" for ${planDay} ${planMealType}!`);
    setTimeout(() => setFeedbackToast(''), 4500);
    setPlanModalFood(null);
  }

  useEffect(() => {
    let active = true;

    async function load() {
      if (!currentUser) {
        if (active) setLoading(false);
        return;
      }

      setLoading(true);
      let foodList = syncAndGetFoodCatalog();

      // Check local profile cache first
      let profile = null;
      const cachedProf = localStorage.getItem(`fitbite_healthProfile_${currentUser?.uid}`);
      if (cachedProf) {
        try { profile = JSON.parse(cachedProf); } catch (e) {}
      }

      try {
        const fetchPromise = Promise.all([
          getDoc(doc(db, 'healthProfiles', currentUser.uid)),
          getDocs(query(collection(db, 'foods'), where('verified', '==', true))),
        ]);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Firestore timeout')), 1000)
        );

        const [profileSnap, foodsSnap] = await Promise.race([fetchPromise, timeoutPromise]);
        if (profileSnap?.exists()) profile = profileSnap.data();
        if (foodsSnap?.docs && foodsSnap.docs.length > 0) {
          const remoteFoods = foodsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
          foodList = syncAndGetFoodCatalog(remoteFoods);
        }
      } catch (err) {
        console.warn("Firestore recommendations fetch skipped/timed out, using local fallback:", err.message);
      }

      if (active) {
        if (!profile) {
          setNoProfile(true);
          setLoading(false);
        } else {
          setNoProfile(false);
          setHealthProfile(profile);
          setFoods(foodList);
          const rankedResults = rankFoods(foodList, profile);
          setRanked(rankedResults);
          setLoading(false);

          // Persist top recommendations to Firestore once per session/day (non-blocking)
          try {
            const today = getTodayMYT();
            const syncKey = `fitbite_recs_synced_${currentUser.uid}_${today}`;
            if (!sessionStorage.getItem(syncKey)) {
              sessionStorage.setItem(syncKey, '1');
              const topRecs = rankedResults.filter(r => r.evaluation.status === 'recommended').slice(0, 10);
              topRecs.forEach(({ food, evaluation }) => {
                const savePromise = addDoc(collection(db, 'foodRecommendations'), {
                  userID: currentUser.uid,
                  foodID: food.id,
                  foodName: food.name,
                  recommend_date: today,
                  status: evaluation.status,
                  score: evaluation.score,
                  createdAt: new Date().toISOString(),
                });
                const timeoutPromise = new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('timeout')), 1000)
                );
                Promise.race([savePromise, timeoutPromise]).catch(() => {});
              });
            }
          } catch (e) {
            console.warn('Could not persist recommendations to Firestore:', e.message);
          }
        }
      }
    }

    load();

    return () => { active = false; };
  }, [currentUser]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter]);

  const displayed = ranked
    .filter(({ food, evaluation }) => {
      const matchesSearch = food.name.toLowerCase().includes(search.toLowerCase());
      const matchesFilter = filter === 'all' || evaluation.status === filter;
      return matchesSearch && matchesFilter;
    });

  const totalPages = Math.max(1, Math.ceil(displayed.length / PAGE_SIZE));
  const paginatedDisplayed = displayed.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  // If user is not logged in or registered, immediately show header and login prompt banner
  if (!currentUser) {
    return (
      <div className="page">
        <div className="page-header">
          <span className="page-eyebrow">Personalized Nutrition</span>
          <h1 className="page-title">Food Recommendations</h1>
          <p className="page-subtitle">
            Personalized to your health profile — scored and ranked by our clinical rule engine.
          </p>
        </div>

        <LoginPromptBanner
          title="Login Recommended"
          message="Sign in or register to get food recommendations clinically tailored to your allergies, conditions, and health metrics."
          featureName="Personalized Recommendations"
        />
      </div>
    );
  }

  if (loading) return <div className="loading-overlay"><div className="spinner spinner-lg" /><span>Loading recommendations...</span></div>;

  return (
    <div className="page">
      {/* Phase 3: standardised page header */}
      <div className="page-header">
        <span className="page-eyebrow">Personalized Nutrition</span>
        <h1 className="page-title">Food Recommendations</h1>
        <p className="page-subtitle">
          Personalized to your health profile — scored and ranked by our clinical rule engine.
        </p>
      </div>

      {noProfile && (
        <div className="alert alert-warning">
          <AlertCircle size={16} />
          <span>Please complete your <a href="/health-profile" style={{ fontWeight: 600 }}>Health Profile</a> first to see personalised recommendations.</span>
        </div>
      )}

      {(!noProfile || !currentUser) && (
        <>
          {/* Filters */}
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="search-bar">
              <Search size={14} className="search-bar-icon" />
              <input
                id="food-search"
                type="search"
                placeholder="Search foods..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Phase 2: tab buttons with count badges */}
            <div className="tabs" style={{ marginBottom: 0 }}>
              {['all', 'recommended', 'caution', 'avoid'].map((f) => {
                const count = f === 'all'
                  ? ranked.length
                  : ranked.filter(({ evaluation }) => evaluation.status === f).length;
                return (
                  <button
                    key={f}
                    className={`tab-btn${filter === f ? ' active' : ''}`}
                    onClick={() => setFilter(f)}
                    id={`filter-${f}`}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                    <span className="tab-badge">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Count */}
          <p className="text-sm text-muted mb-4">{displayed.length} food{displayed.length !== 1 ? 's' : ''} found {!currentUser ? '(Preview mode)' : ''}</p>

          {/* Feedback Toast Banner */}
          {feedbackToast && (
            <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <CheckCircle size={18} color="#2D6A4F" />
                <span>{feedbackToast}</span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link to="/dietary-log" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none', color: '#1B4332', fontWeight: 600 }}>
                  View Food Log →
                </Link>
                <Link to="/meal-plan" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none', color: '#1B4332', fontWeight: 600 }}>
                  View Meal Plan →
                </Link>
              </div>
            </div>
          )}

          {/* Results Grid */}
          {displayed.length === 0 ? (
            <div className="empty-state" style={{ padding: '3rem 1rem' }}>
              <Search size={40} className="empty-state-icon" />
              <div className="empty-state-title">No foods in database to evaluate</div>
              <div className="empty-state-text">
                All dummy data has been cleared. Add food items into the database to view personalized clinical recommendations.
              </div>
              <Link to="/food-database" className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}>
                <Plus size={15} /> Add Foods to Database
              </Link>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                {paginatedDisplayed.map(({ food, evaluation }) => (
                  <FoodResultCard
                    key={food.id}
                    food={food}
                    evaluation={evaluation}
                    currentUser={currentUser}
                    healthProfile={healthProfile}
                    onLogMeal={triggerLogModal}
                    onAddToPlan={triggerPlanModal}
                  />
                ))}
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
        </>
      )}

      {/* ── Modal 1: Quick Log to Intake ───────────────────────────── */}
      {logModalFood && (
        <div className="confirm-dialog-overlay" onClick={() => setLogModalFood(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="confirm-dialog-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BookOpen size={20} color="var(--color-primary)" />
              <span>Log to Today's Intake</span>
            </div>
            <div className="confirm-dialog-body" style={{ margin: '1rem 0' }}>
              <p style={{ fontWeight: 700, fontSize: '1rem', color: '#1B4332', margin: '0 0 0.5rem' }}>
                {logModalFood.name}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="log-meal-type">Meal Slot</label>
                  <select
                    id="log-meal-type"
                    className="form-control"
                    value={logMealType}
                    onChange={(e) => setLogMealType(e.target.value)}
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="log-serving-size">Serving Size</label>
                  <input
                    id="log-serving-size"
                    className="form-control"
                    value={logServing}
                    onChange={(e) => setLogServing(e.target.value)}
                    placeholder="e.g. 1 serving / 1 bowl"
                  />
                </div>
              </div>
              <div style={{ background: '#F8F9FA', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem' }}>
                Nutrition: <strong>{logModalFood.calories} kcal</strong> • P: {logModalFood.macronutrients?.protein ?? logModalFood.protein ?? 0}g • C: {logModalFood.macronutrients?.carbs ?? logModalFood.carbs ?? 0}g • F: {logModalFood.macronutrients?.fat ?? logModalFood.fat ?? 0}g
              </div>
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setLogModalFood(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" id="confirm-quick-log-btn" onClick={confirmLogMeal}>
                Confirm &amp; Log Meal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 2: Add to Meal Planner ─────────────────────────── */}
      {planModalFood && (
        <div className="confirm-dialog-overlay" onClick={() => setPlanModalFood(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="confirm-dialog-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={20} color="#2563EB" />
              <span>Schedule into Meal Plan</span>
            </div>
            <div className="confirm-dialog-body" style={{ margin: '1rem 0' }}>
              <p style={{ fontWeight: 700, fontSize: '1rem', color: '#1B4332', margin: '0 0 0.5rem' }}>
                {planModalFood.name}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="plan-day">Day of Week</label>
                  <select
                    id="plan-day"
                    className="form-control"
                    value={planDay}
                    onChange={(e) => setPlanDay(e.target.value)}
                  >
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="plan-meal-slot">Meal Slot</label>
                  <select
                    id="plan-meal-slot"
                    className="form-control"
                    value={planMealType}
                    onChange={(e) => setPlanMealType(e.target.value)}
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Snack">Snack</option>
                  </select>
                </div>
              </div>
              <div style={{ background: '#EFF6FF', border: '1px solid #DBEAFE', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem', color: '#1E40AF' }}>
                Adds this food to your weekly calendar so you can track portions, grocery items, and daily calorie targets.
              </div>
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setPlanModalFood(null)}>Cancel</button>
              <button type="button" className="btn btn-secondary" id="confirm-plan-add-btn" onClick={confirmAddToPlan}>
                Add to Calendar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
