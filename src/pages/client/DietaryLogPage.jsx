import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  deleteDoc,
} from 'firebase/firestore';
import { BookOpen, Mic, PlusCircle, Trash2, AlertTriangle, Sparkles, CheckCircle, Info, Lightbulb, ChefHat, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../firebase';
import { parseDietaryLog } from '../../services/geminiService';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { getTodayMYT } from '../../utils/mealSchedule';
import LoginPromptBanner from '../../components/LoginPromptBanner';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

function today() {
  return getTodayMYT();
}

/** Phase 1: Reusable confirm dialog — prevents accidental deletes */
function ConfirmDialog({ title, body, onConfirm, onCancel }) {
  return (
    <div className="confirm-dialog-overlay" onClick={onCancel}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-dialog-icon">
          <AlertTriangle size={22} color="#D62828" />
        </div>
        <div className="confirm-dialog-title">{title}</div>
        <div className="confirm-dialog-body">{body}</div>
        <div className="confirm-dialog-actions">
          <button className="btn btn-ghost" onClick={onCancel}>Keep it</button>
          <button className="btn btn-danger" id="confirm-delete-btn" onClick={onConfirm}>
            Yes, delete
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DietaryLogPage() {
  const { currentUser } = useAuth();
  const [logs, setLogs] = useState([]);
  const [date, setDate] = useState(today());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ foodName: '', foodId: '', mealType: 'breakfast', calories: '', protein: '', carbs: '', fat: '', servingSize: '' });
  const [nlText, setNlText] = useState('');
  const [nlLoading, setNlLoading] = useState(false);
  const [nlError, setNlError] = useState('');
  const [aiInsight, setAiInsight] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dbFoods, setDbFoods] = useState([]);

  // Phase 1: confirm dialog state
  const [confirmTarget, setConfirmTarget] = useState(null); // { id, name }

  useEffect(() => {
    // Load foods library for quick autocomplete using unified synchronizer
    const localFoods = syncAndGetFoodCatalog();
    setDbFoods(localFoods);

    getDocs(collection(db, 'foods'))
      .then((snap) => {
        if (!snap.empty) {
          const remoteList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setDbFoods(syncAndGetFoodCatalog(remoteList));
        }
      })
      .catch(() => {});
  }, []);

  function handleSelectDbFood(e) {
    const selectedId = e.target.value;
    if (!selectedId) return;
    const food = dbFoods.find((f) => f.id === selectedId);
    if (!food) return;

    const p = food.macronutrients?.protein ?? food.protein ?? 0;
    const c = food.macronutrients?.carbs ?? food.carbs ?? 0;
    const f = food.macronutrients?.fat ?? food.fat ?? 0;

    setForm((prev) => ({
      ...prev,
      foodName: food.name,
      foodId: food.id,
      calories: food.calories?.toString() || '0',
      protein: p?.toString() || '0',
      carbs: c?.toString() || '0',
      fat: f?.toString() || '0',
      servingSize: food.servings ? `${food.servings} serving (${food.food_weight || 100}g)` : (prev.servingSize || '1 serving'),
    }));
  }

  async function fetchLogs() {
    setLoading(true);
    const userKey = currentUser?.uid || 'guest';
    const localLogs = JSON.parse(localStorage.getItem(`fitbite_logs_${userKey}_${date}`) || '[]');
    setLogs(localLogs);

    if (!currentUser?.uid) {
      setLoading(false);
      return;
    }

    try {
      const q = query(
        collection(db, 'dietaryLogs'),
        where('clientId', '==', currentUser.uid),
        where('date', '==', date)
      );
      const fetchPromise = getDocs(q);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore timeout')), 6000)
      );

      const snap = await Promise.race([fetchPromise, timeoutPromise]);
      if (snap?.docs) {
        const fetched = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setLogs(fetched.length > 0 ? fetched : localLogs);
      }
    } catch (err) {
      console.warn("Firestore logs fetch skipped/timed out, using local logs:", err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs();
    function onSync() {
      fetchLogs();
    }
    window.addEventListener('fitbite:adherence-updated', onSync);
    return () => window.removeEventListener('fitbite:adherence-updated', onSync);
  }, [currentUser, date]);

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!currentUser?.uid) return;
    setSaving(true);
    const userKey = currentUser?.uid || 'guest';
    const newLog = {
      id: 'log_' + Date.now(),
      clientId: currentUser?.uid || 'guest',
      date,
      mealType: form.mealType,
      foodName: form.foodName,
      foodId: form.foodId || null,
      calories: parseFloat(form.calories) || 0,
      protein: parseFloat(form.protein) || 0,
      carbs: parseFloat(form.carbs) || 0,
      fat: parseFloat(form.fat) || 0,
      servingSize: form.servingSize || '',
      createdAt: new Date().toISOString(),
    };

    const updated = [...logs, newLog];
    setLogs(updated);
    localStorage.setItem(`fitbite_logs_${userKey}_${date}`, JSON.stringify(updated));

    if (currentUser?.uid) {
      try {
        const addPromise = addDoc(collection(db, 'dietaryLogs'), { ...newLog, createdAt: serverTimestamp() });
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
        const docRef = await Promise.race([addPromise, timeoutPromise]);
        if (docRef?.id) {
          const synced = updated.map((l) => (l.id === newLog.id ? { ...l, id: docRef.id } : l));
          setLogs(synced);
          localStorage.setItem(`fitbite_logs_${userKey}_${date}`, JSON.stringify(synced));
        }
      } catch (err) {
        console.warn("Firestore save log skipped, saved locally.");
      }
    }
    setForm({ foodName: '', foodId: '', mealType: 'breakfast', calories: '', protein: '', carbs: '', fat: '', servingSize: '' });
    setShowForm(false);
    setSaving(false);
  }

  /** Phase 1: two-step delete — show confirm dialog first */
  function requestDelete(log) {
    setConfirmTarget({ id: log.id, name: log.foodName });
  }

  async function handleDelete() {
    if (!confirmTarget) return;
    const logId = confirmTarget.id;
    setConfirmTarget(null);

    const userKey = currentUser?.uid || 'guest';
    const updated = logs.filter((l) => l.id !== logId);
    setLogs(updated);
    localStorage.setItem(`fitbite_logs_${userKey}_${date}`, JSON.stringify(updated));

    if (currentUser?.uid) {
      try {
        const delPromise = deleteDoc(doc(db, 'dietaryLogs', logId));
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
        await Promise.race([delPromise, timeoutPromise]);
      } catch (e) {
        console.warn("Firestore delete log skipped, deleted locally.");
      }
    }
  }

  async function handleNLParse() {
    if (!nlText.trim()) return;
    setNlLoading(true);
    setNlError('');
    setAiInsight(null);
    try {
      const parsed = await parseDietaryLog(nlText);
      setForm({
        foodName: parsed.foodName || '',
        mealType: parsed.mealType || 'lunch',
        calories: parsed.calories?.toString() || '',
        protein: parsed.protein?.toString() || '',
        carbs: parsed.carbs?.toString() || '',
        fat: parsed.fat?.toString() || '',
        servingSize: parsed.servingSize || '1 serving',
        foodId: '',
      });
      // Store rich AI breakdown
      setAiInsight({
        foodName: parsed.foodName || nlText,
        foodCategory: parsed.foodCategory || 'Identified Dish',
        calories: parsed.calories || 0,
        protein: parsed.protein || 0,
        carbs: parsed.carbs || 0,
        fat: parsed.fat || 0,
        ingredients: parsed.ingredients || [],
        explanation: parsed.explanation || '',
        actionSuggestion: parsed.actionSuggestion || '',
        mealType: parsed.mealType || 'lunch',
      });
      // Only open the Add Log Entry form for signed-in users (guests see AI Breakdown preview only)
      if (currentUser?.uid) {
        setShowForm(true);
      }
    } catch {
      setNlError('AI service is temporarily busy or unreachable. Please try again in a few seconds, or enter your meal manually below.');
    } finally {
      setNlLoading(false);
    }
  }

  // Daily totals
  const totals = logs.reduce(
    (acc, l) => ({
      calories: acc.calories + (l.calories || 0),
      protein: acc.protein + (l.protein || 0),
      carbs: acc.carbs + (l.carbs || 0),
      fat: acc.fat + (l.fat || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  // Group by meal type
  const grouped = MEAL_TYPES.reduce((acc, m) => {
    acc[m] = logs.filter((l) => l.mealType === m);
    return acc;
  }, {});

  return (
    <div className="page glass-inputs-page">
      {/* Phase 1: Confirm dialog */}
      {confirmTarget && (
        <ConfirmDialog
          title="Delete this entry?"
          body={`"${confirmTarget.name}" will be permanently removed from your log. This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setConfirmTarget(null)}
        />
      )}

      {/* Phase 3: Standardised page header */}
      <div className="page-header">
        <span className="page-eyebrow">Daily Tracking</span>
        <h1 className="page-title">Dietary Log</h1>
        <p className="page-subtitle">
          Track and log everything you eat today — manual entries or smart dietary estimation.
        </p>
      </div>

      {/* Login recommendation banner for visitors not logged in */}
      {!currentUser && (
        <LoginPromptBanner
          title="Login Recommended"
          message="Sign in or register to sync your food logs across devices, save your dietary history permanently, and customize calorie goals."
          featureName="Daily Food Log"
        />
      )}

      {/* Date + Actions & Daily Totals (Signed-in users only) */}
      {currentUser && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
            <input
              type="date"
              id="log-date"
              className="form-input"
              style={{ width: 'auto' }}
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
            />
            <button id="add-log-btn" className="btn btn-primary" onClick={() => setShowForm(true)}>
              <PlusCircle size={15} aria-hidden="true" />Add Entry
            </button>
          </div>

          {/* Daily Totals */}
          <div className="stat-grid" style={{ marginBottom: '1.5rem' }}>
            {[
              { label: 'Calories', value: Math.round(totals.calories), unit: 'kcal' },
              { label: 'Protein', value: totals.protein.toFixed(1), unit: 'g' },
              { label: 'Carbs', value: totals.carbs.toFixed(1), unit: 'g' },
              { label: 'Fat', value: totals.fat.toFixed(1), unit: 'g' },
            ].map((s) => (
              <div key={s.label} className="stat-card">
                <div className="stat-label">{s.label}</div>
                <div className="stat-value">{s.value}<span className="stat-unit">{s.unit}</span></div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* AI NL Input */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Mic size={16} aria-hidden="true" />Log with Natural Language
          </h3>
        </div>
        <p className="text-sm text-muted mb-4">Describe what you ate and AI will extract the nutritional values.</p>
        <div className="nl-parse-row">
          <input
            id="nl-input"
            type="text"
            className="form-input"
            placeholder='e.g. "1 nasi kandar kuah campur" or "sup sayur bayam dengan telur"'
            value={nlText}
            onChange={(e) => setNlText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleNLParse()}
          />
          <button className="btn btn-primary" onClick={handleNLParse} disabled={nlLoading} id="nl-parse-btn"
            title="Parse with AI" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            {nlLoading ? <><span className="spinner" /> Analyzing meal...</> : <><Sparkles size={15} /> Parse Meal</>}
          </button>
        </div>

        {nlError && (
          <div className="alert alert-warning" style={{ marginTop: '0.85rem', fontSize: '0.85rem' }}>
            {nlError}
          </div>
        )}

        {/* ── AI Nutritional Insight & Action Suggestion Box ────── */}
        {aiInsight && (
          <div style={{
            marginTop: '1.25rem',
            background: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)',
            border: '1.5px solid #86EFAC',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
            boxShadow: '0 4px 15px rgba(22, 101, 52, 0.05)',
            animation: 'slideUpFade 0.25s ease',
          }}>
            {/* Header: Food Name & Category */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  
                  <h4 style={{ margin: 0, fontWeight: 800, fontSize: '1.15rem', color: '#14532D' }}>
                    {aiInsight.foodName}
                  </h4>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#166534', fontWeight: 600, marginTop: '0.15rem' }}>
                  Category: <span style={{ textTransform: 'capitalize' }}>{aiInsight.foodCategory}</span> · Suggested for: <span style={{ textTransform: 'capitalize' }}>{aiInsight.mealType}</span>
                </div>
              </div>
              <span style={{ background: '#DCFCE7', color: '#15803D', padding: '0.25rem 0.75rem', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700, border: '1px solid #86EFAC', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <CheckCircle size={13} /> AI Breakdown Ready
              </span>
            </div>

            {/* Quick Macro Strip */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))',
              gap: '0.6rem',
              marginBottom: '1rem',
            }}>
              <div style={{ background: '#fff', padding: '0.6rem', borderRadius: '10px', border: '1px solid #BBF7D0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: '#166534', fontWeight: 700, textTransform: 'uppercase' }}>Calories</div>
                <div style={{ fontWeight: 800, fontSize: '1.25rem', color: '#15803D' }}>{aiInsight.calories} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>kcal</span></div>
              </div>
              <div style={{ background: '#fff', padding: '0.6rem', borderRadius: '10px', border: '1px solid #BBF7D0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: '#166534', fontWeight: 700, textTransform: 'uppercase' }}>Protein</div>
                <div style={{ fontWeight: 800, fontSize: '1.25rem', color: '#15803D' }}>{aiInsight.protein} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>g</span></div>
              </div>
              <div style={{ background: '#fff', padding: '0.6rem', borderRadius: '10px', border: '1px solid #BBF7D0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: '#166534', fontWeight: 700, textTransform: 'uppercase' }}>Carbs</div>
                <div style={{ fontWeight: 800, fontSize: '1.25rem', color: '#15803D' }}>{aiInsight.carbs} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>g</span></div>
              </div>
              <div style={{ background: '#fff', padding: '0.6rem', borderRadius: '10px', border: '1px solid #BBF7D0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: '#166534', fontWeight: 700, textTransform: 'uppercase' }}>Fat</div>
                <div style={{ fontWeight: 800, fontSize: '1.25rem', color: '#15803D' }}>{aiInsight.fat} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>g</span></div>
              </div>
            </div>

            {/* Ingredients Detected */}
            {aiInsight.ingredients && aiInsight.ingredients.length > 0 && (
              <div style={{ marginBottom: '0.85rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ChefHat size={14} /> Key Ingredients Detected:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {aiInsight.ingredients.map((ing, idx) => (
                    <span key={idx} style={{
                      background: '#fff',
                      border: '1px solid #A7F3D0',
                      color: '#065F46',
                      borderRadius: '8px',
                      padding: '0.25rem 0.6rem',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                    }}>
                      • {typeof ing === 'string' ? ing : ing?.name || ''}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Simple Food Explanation */}
            {aiInsight.explanation && (
              <div style={{
                background: '#fff',
                borderRadius: '10px',
                padding: '0.75rem 1rem',
                border: '1px solid #BBF7D0',
                marginBottom: '0.75rem',
                fontSize: '0.85rem',
                color: '#166534',
                lineHeight: 1.5,
              }}>
                <div style={{ fontWeight: 700, color: '#14532D', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Info size={14} /> Nutrition Overview:
                </div>
                {aiInsight.explanation}
              </div>
            )}

            {/* Action Suggestion */}
            {aiInsight.actionSuggestion && (
              <div style={{
                background: '#FEF3C7',
                borderRadius: '10px',
                padding: '0.75rem 1rem',
                border: '1px solid #FDE68A',
                fontSize: '0.85rem',
                color: '#92400E',
                lineHeight: 1.5,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
              }}>
                <Lightbulb size={18} color="#D97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, color: '#78350F', marginBottom: '0.2rem' }}>
                    Dietary Action Suggestion:
                  </div>
                  {aiInsight.actionSuggestion}
                </div>
              </div>
            )}
            {/* Guest CTA inside AI Breakdown Ready card */}
            {!currentUser && (
              <div style={{
                marginTop: '0.85rem',
                paddingTop: '0.85rem',
                borderTop: '1px solid #BBF7D0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.6rem',
              }}>
                <span style={{ fontSize: '0.84rem', color: '#14532D', fontWeight: 600 }}>
                  Sign in to save this meal to your daily food log.
                </span>
                <Link to="/login" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                  Sign In to Save Log →
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Manual Add Form (Signed-in users only) */}
      {currentUser && showForm && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="card-header">
            <h3 className="card-title">
              <BookOpen size={16} style={{ display: 'inline', marginRight: '0.5rem' }} aria-hidden="true" />
              Add Log Entry
            </h3>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setForm({ foodName: '', foodId: '', mealType: 'breakfast', calories: '', protein: '', carbs: '', fat: '', servingSize: '' });
                setShowForm(false);
              }}
            >
              Cancel
            </button>
          </div>
          <form onSubmit={handleSave}>
            {/* Quick Picker from Food Database */}
            {dbFoods.length > 0 && (
              <div style={{ background: 'var(--color-bg-secondary)', padding: '0.75rem 1rem', borderRadius: 8, marginBottom: '1.25rem', border: '1px solid var(--color-border)' }}>
                <label className="form-label" htmlFor="dbFoodSelect" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
                  <span>Autofill from Food Database:</span>
                </label>
                <select
                  id="dbFoodSelect"
                  className="form-select"
                  onChange={handleSelectDbFood}
                  defaultValue=""
                  style={{ background: '#fff' }}
                >
                  <option value="" disabled>-- Select a food from database (autofills calories &amp; macros) --</option>
                  {dbFoods.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.calories} kcal · {f.category || 'Other'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="foodName">Food Name</label>
                <input id="foodName" name="foodName" type="text" required
                  className="form-input" value={form.foodName} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="mealType">Meal Type</label>
                <select id="mealType" name="mealType" className="form-select" value={form.mealType} onChange={handleChange}>
                  {MEAL_TYPES.map((m) => <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="servingSize">Serving Size</label>
                <input id="servingSize" name="servingSize" type="text"
                  className="form-input" placeholder="e.g. 1 cup, 100g, 2 pieces"
                  value={form.servingSize} onChange={handleChange} />
              </div>
            </div>
            {/* Phase 1: responsive nutri-grid replaces forced 4-column inline style */}
            <div className="nutri-grid" style={{ marginBottom: '1.25rem' }}>
              {[
                { name: 'calories', label: 'Calories (kcal)', placeholder: '200' },
                { name: 'protein', label: 'Protein (g)', placeholder: '15' },
                { name: 'carbs', label: 'Carbs (g)', placeholder: '30' },
                { name: 'fat', label: 'Fat (g)', placeholder: '5' },
              ].map((f) => (
                <div key={f.name} className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor={f.name}>{f.label}</label>
                  <input id={f.name} name={f.name} type="number" min="0" step="0.1"
                    className="form-input" placeholder={f.placeholder}
                    value={form[f.name]} onChange={handleChange} />
                </div>
              ))}
            </div>
            <button type="submit" id="save-log-btn" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : 'Save Entry'}
            </button>
          </form>
        </div>
      )}

      {/* Logs by Meal Type (Signed-in users only) */}
      {currentUser && (loading ? (
        <div className="loading-overlay"><div className="spinner" /></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {MEAL_TYPES.map((mealType) => (
            grouped[mealType].length > 0 && (
              <div key={mealType} className="card">
                <div className="card-header">
                  <h3 className="card-title" style={{ textTransform: 'capitalize' }}>{mealType}</h3>
                  <span className="text-xs text-muted">
                    {Math.round(grouped[mealType].reduce((s, l) => s + l.calories, 0))} kcal
                  </span>
                </div>
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Food</th>
                        <th>Calories</th>
                        <th>Protein</th>
                        <th>Carbs</th>
                        <th>Fat</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {grouped[mealType].map((log) => (
                        <tr key={log.id}>
                          <td style={{ fontWeight: 500 }}>{log.foodName}</td>
                          <td>{log.calories} kcal</td>
                          <td>{log.protein}g</td>
                          <td>{log.carbs}g</td>
                          <td>{log.fat}g</td>
                          <td>
                            {/* Phase 1: requestDelete instead of immediate delete */}
                            <button
                              className="btn btn-ghost btn-icon"
                              onClick={() => requestDelete(log)}
                              title={`Delete "${log.foodName}"`}
                              aria-label={`Delete ${log.foodName}`}
                            >
                              <Trash2 size={14} color="var(--color-danger)" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ))}

          {/* Planned vs. Actual Comparison */}
          {(() => {
            try {
              const userKey = currentUser?.uid || 'guest';
              const savedPlan = JSON.parse(localStorage.getItem(`fitbite_autoPlan_${userKey}`) || 'null');
              if (!savedPlan?.days?.length) return null;
              const dayName = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
              const dayPlan = savedPlan.days.find((d) => d.day === dayName);
              if (!dayPlan?.meals) return null;

              function normalizeFoodTokens(name = '') {
                let s = String(name || '')
                  .toLowerCase()
                  .replace(/\([^)]*\)/g, ' ') // strip portion/modifier notes like (1 keping), (Tanpa Kulit)
                  .replace(/[^a-z0-9\s]/g, ' ');

                // Normalize multi-word & single-word BM <-> English food equivalents
                const phraseMap = [
                  [/\b(gandum penuh|whole\s*wheat|wholemeal)\b/g, ' wholewheat '],
                  [/\b(beras perang|brown rice)\b/g, ' brownrice '],
                  [/\b(mee hoon|meehoon|bihun|rice vermicelli)\b/g, ' bihun '],
                  [/\b(ubi keledek|sweet potato)\b/g, ' sweetpotato '],
                  [/\b(kacang kuda|chickpeas?|garbanzo)\b/g, ' chickpea '],
                  [/\b(kacang soya|soy\s*milk|soya\s*bean)\b/g, ' soya '],
                  [/\b(jambu batu|guava)\b/g, ' jambu '],
                  [/\b(air kelapa|coconut water)\b/g, ' kelapa '],
                  [/\b(air barli|barley(?:\s+water|\s+drink)?)\b/g, ' barli '],
                  [/\b(lobak merah|carrots?)\b/g, ' carrot '],
                  [/\b(popia basah|fresh spring rolls?)\b/g, ' popia '],
                  [/\b(chapati|capati)\b/g, ' capati '],
                  [/\b(dhal|dalca|dal|lentils?)\b/g, ' dhal '],
                  [/\b(kuah|gravy|curry)\b/g, ' gravy '],
                  [/\b(ayam|chicken)\b/g, ' ayam '],
                  [/\b(ikan|fish)\b/g, ' ikan '],
                  [/\b(daging|beef)\b/g, ' daging '],
                  [/\b(udang|prawns?|shrimps?)\b/g, ' udang '],
                  [/\b(telur|eggs?)\b/g, ' telur '],
                  [/\b(tauhu|tofu)\b/g, ' tauhu '],
                  [/\b(tempe|tempeh)\b/g, ' tempe '],
                  [/\b(bakar|panggang|grilled|roasted)\b/g, ' bakar '],
                  [/\b(rebus|boiled)\b/g, ' rebus '],
                  [/\b(kukus|stim|steamed)\b/g, ' kukus '],
                  [/\b(tumis|stir\s*fry|stir\s*fried|sauteed)\b/g, ' tumis '],
                  [/\b(bubur|porridge|congee)\b/g, ' bubur '],
                  [/\b(nasi|rice)\b/g, ' nasi '],
                  [/\b(sayur(?:\s*sayuran)?|vegetables?|veggies?|greens?)\b/g, ' sayur '],
                  [/\b(bayam|spinach)\b/g, ' bayam '],
                  [/\b(kangkung|water spinach)\b/g, ' kangkung '],
                  [/\b(sawi|choy sum|mustard)\b/g, ' sawi '],
                  [/\b(taugeh|bean sprouts?)\b/g, ' taugeh '],
                  [/\b(betik|papaya)\b/g, ' betik '],
                  [/\b(pisang|bananas?)\b/g, ' pisang '],
                  [/\b(susu|milk)\b/g, ' susu '],
                  [/\b(teh|tea)\b/g, ' teh '],
                  [/\b(kopi|coffee)\b/g, ' kopi '],
                ];

                for (const [regex, rep] of phraseMap) {
                  s = s.replace(regex, rep);
                }

                const stopWords = new Set([
                  'with', 'and', 'dan', 'dengan', 'bersama', 'tanpa', 'without', 'kurang', 'less',
                  'low', 'rendah', 'lemak', 'garam', 'gula', 'minyak', 'segar', 'fresh', 'kampung',
                  'suam', 'warm', 'kosong', 'unsweetened', 'plain', 'air', 'sup', 'soup', 'the', 'a',
                ]);

                return Array.from(
                  new Set(
                    s
                      .split(/\s+/)
                      .map((t) => t.trim())
                      .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t))
                  )
                );
              }

              function doesActualMatchPlanned(actualItem, plannedMealObj) {
                const plannedName = plannedMealObj?.name || '';
                const actualName = actualItem?.foodName || '';
                if (!plannedName || plannedName === '—' || !actualName) return false;

                if (
                  actualItem?.foodId &&
                  plannedMealObj?.foodId &&
                  actualItem.foodId === plannedMealObj.foodId
                ) {
                  return true;
                }

                const cleanPlanned = plannedName.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
                const cleanActual = actualName.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
                if (cleanActual === cleanPlanned || cleanActual.includes(cleanPlanned) || cleanPlanned.includes(cleanActual)) {
                  return true;
                }

                const pTokens = normalizeFoodTokens(plannedName);
                const aTokens = normalizeFoodTokens(actualName);
                if (pTokens.length === 0 || aTokens.length === 0) return false;

                const aSet = new Set(aTokens);
                const overlap = pTokens.filter((t) => aSet.has(t)).length;
                const minLen = Math.min(pTokens.length, aTokens.length);

                if (minLen === 1) return overlap === 1;
                return overlap >= 2 && overlap / minLen >= 0.6;
              }

              const slots = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
              return (
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Planned vs. Actual ({dayName})</h3>
                    <span className="text-xs text-muted">Compares your meal plan against today&apos;s food log</span>
                  </div>
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Meal</th>
                          <th>Planned Food</th>
                          <th>Actual Food</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {slots.map((slot) => {
                          const plannedObj = dayPlan.meals[slot];
                          const planned = plannedObj?.name || '—';
                          const actualItems = grouped[slot.toLowerCase()] || [];
                          const actualText = actualItems.length > 0
                            ? actualItems.map((i) => i.foodName).join(', ')
                            : 'Not logged yet';
                          const isFollowed = actualItems.some((i) => doesActualMatchPlanned(i, plannedObj));
                          const status = actualItems.length === 0
                            ? { label: 'Pending', bg: '#F3F4F6', color: '#6B7280' }
                            : isFollowed
                              ? { label: 'Followed', bg: '#DCFCE7', color: '#166534' }
                              : { label: 'Replaced', bg: '#FEF3C7', color: '#92400E' };

                          return (
                            <tr key={slot}>
                              <td style={{ fontWeight: 600 }}>{slot}</td>
                              <td>{planned}</td>
                              <td style={{ color: actualItems.length === 0 ? '#9CA3AF' : 'inherit' }}>
                                {actualText}
                              </td>
                              <td>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '0.2rem 0.55rem',
                                    borderRadius: '999px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    background: status.bg,
                                    color: status.color,
                                  }}
                                >
                                  {status.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            } catch {
              return null;
            }
          })()}
          {/* Phase 3: empty state with CTA prompting AI feature */}
          {logs.length === 0 && (
            <div className="empty-state">
              <BookOpen size={36} className="empty-state-icon" />
              <div className="empty-state-title">No logs for this day</div>
              <div className="empty-state-text">Use the AI feature above or add an entry manually.</div>
              <Link to="#" className="empty-state-cta" onClick={() => { document.getElementById('nl-input')?.focus(); }}>
                Try AI logging
              </Link>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
