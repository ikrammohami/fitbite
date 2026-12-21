import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Edit, Eye, PlusCircle, Search, ShieldCheck, Trash2, Upload, X, BookOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { getTodayMYT } from '../../utils/mealSchedule';
import Pagination from '../../components/Pagination';
import { db } from '../../firebase';

const CATEGORIES = ['Protein', 'Carbohydrates', 'Vegetables', 'Fruits', 'Dairy', 'Snacks', 'Beverages', 'Other'];

const EMPTY_FORM = {
  name: '', calories: '', protein: '', carbs: '', fat: '',
  sodium: '', sugar: '', allergens: '', dietaryTags: '',
  category: 'Other', servings: '', food_weight: '',
  pic: '', instructions: '', ingredients: '',
  verified: false,
};

const ALLERGEN_OPTIONS = ['Dairy', 'Gluten', 'Wheat', 'Nuts', 'Peanuts', 'Soy', 'Eggs', 'Fish', 'Shellfish'];
const TAG_OPTIONS = ['Vegan', 'Vegetarian', 'Keto', 'Halal', 'Gluten-free', 'High Protein', 'High Fiber', 'Low Carb', 'Low Fat'];

function ChipSelect({ options, selected, onChange, idPrefix }) {
  function toggle(val) {
    onChange(selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]);
  }
  return (
    <div className="checkbox-group">
      {options.map((opt) => (
        <label key={opt} htmlFor={`${idPrefix}-${opt}`}
          className={`checkbox-chip${selected.includes(opt) ? ' selected' : ''}`}>
          <input id={`${idPrefix}-${opt}`} type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} style={{ display: 'none' }} />
          {opt}
        </label>
      ))}
      {confirmClearFoods && (
        <div className="confirm-dialog-overlay" onClick={() => setConfirmClearFoods(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="confirm-dialog-title">Clear All Foods?</div>
            <div className="confirm-dialog-body">
              Are you sure you want to remove <strong>ALL</strong> food records from the database and local system? This cannot be undone.
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmClearFoods(false)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={handleClearAllFoods}>Yes, clear all</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FoodManagementPage() {
  const { currentUser } = useAuth();
  const location = useLocation();
  const isVerifyPage = location.pathname.includes('verify-foods');
  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewTab, setViewTab] = useState(isVerifyPage ? 'pending' : 'all'); // 'all' | 'pending' | 'recipes'
  const [modalOpen, setModalOpen] = useState(false);
  const [editFood, setEditFood] = useState(null);
  const [detailModalFood, setDetailModalFood] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formAllergens, setFormAllergens] = useState([]);
  const [formTags, setFormTags] = useState([]);
  const [saving, setSaving] = useState(false);
  const [foodPage, setFoodPage] = useState(1);
  const PAGE_SIZE = 10;

  useEffect(() => {
    setFoodPage(1);
  }, [search, viewTab]);

  const [imageError, setImageError] = useState('');

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image file size should be less than 5MB.');
      return;
    }
    setImageError('');
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setForm((f) => ({ ...f, pic: uploadEvent.target?.result }));
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveImage() {
    setForm((f) => ({ ...f, pic: '' }));
  }

function withTimeout(promise, ms = 1000) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Firestore timeout')), ms)
  );
  return Promise.race([promise, timeout]);
}

  const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

  async function fetchFoods() {
    const localList = syncAndGetFoodCatalog();
    setFoods(localList);
    setLoading(false);

    try {
      const snap = await withTimeout(getDocs(collection(db, 'foods')), 1000);
      if (!snap.empty) {
        const fetched = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const unified = syncAndGetFoodCatalog(fetched);
        setFoods(unified);
      }
    } catch (err) {
      console.warn("Firestore foods fetch skipped, using local cache:", err.message);
    }
  }

  const [confirmClearFoods, setConfirmClearFoods] = useState(false);

  async function handleClearAllFoods() {
    setConfirmClearFoods(false);
    setFoods([]);
    localStorage.removeItem('fitbite_foods_cache');

    try {
      const snap = await getDocs(collection(db, 'foods'));
      const deletes = snap.docs.map(d => deleteDoc(doc(db, 'foods', d.id)));
      await Promise.all(deletes);
    } catch (err) {
      console.warn('Firestore bulk delete skipped/partial:', err.message);
    }
  }

  useEffect(() => {
    fetchFoods();
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('add') === 'true') {
      openAdd();
    }
  }, [location.pathname, location.search]);

  function openAdd() {
    setEditFood(null);
    setForm(EMPTY_FORM);
    setFormAllergens([]);
    setFormTags([]);
    setModalOpen(true);
  }

  function openEdit(food) {
    setEditFood(food);
    setForm({
      name: food.name || '',
      calories: food.calories || '',
      protein: food.macronutrients?.protein || '',
      carbs: food.macronutrients?.carbs || '',
      fat: food.macronutrients?.fat || '',
      sodium: food.sodium || '',
      sugar: food.sugar || '',
      category: food.category || 'Other',
      servings: food.servings || '',
      food_weight: food.food_weight || '',
      pic: food.pic || '',
      instructions: food.instructions || '',
      ingredients: food.ingredients || '',
      verified: food.verified || false,
    });
    setFormAllergens(food.allergens || []);
    setFormTags(food.dietaryTags || []);
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const data = {
      name: form.name.trim(),
      calories: parseFloat(form.calories) || 0,
      macronutrients: {
        protein: parseFloat(form.protein) || 0,
        carbs: parseFloat(form.carbs) || 0,
        fat: parseFloat(form.fat) || 0,
      },
      sodium: parseFloat(form.sodium) || 0,
      sugar: parseFloat(form.sugar) || 0,
      category: form.category || 'Other',
      servings: parseFloat(form.servings) || 1,
      food_weight: parseFloat(form.food_weight) || 0,
      pic: form.pic || '',
      instructions: form.instructions || '',
      ingredients: form.ingredients || '',
      allergens: formAllergens,
      dietaryTags: formTags,
      verified: !!form.verified,
    };

    if (editFood) {
      const updated = foods.map(f => f.id === editFood.id ? { ...f, ...data } : f);
      setFoods(updated);
      localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));

      withTimeout(updateDoc(doc(db, 'foods', editFood.id), { ...data, updatedAt: serverTimestamp() }), 1200)
        .catch(e => console.warn('Firestore update skipped, saved locally:', e.message));
    } else {
      const newId = 'food_' + Date.now();
      const newFood = {
        id: newId,
        ...data,
        createdBy: currentUser?.uid || 'nutritionist',
        createdAt: getTodayMYT()
      };
      const updated = [newFood, ...foods];
      setFoods(updated);
      localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));

      withTimeout(addDoc(collection(db, 'foods'), { ...data, createdBy: currentUser?.uid || 'nutritionist', createdAt: serverTimestamp() }), 1200)
        .catch(e => console.warn('Firestore addDoc skipped, saved locally:', e.message));
    }

    setSaving(false);
    setModalOpen(false);
  }

  async function handleDelete(foodId) {
    if (!confirm('Delete this food record?')) return;
    const updated = foods.filter(f => f.id !== foodId);
    setFoods(updated);
    localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));
    withTimeout(deleteDoc(doc(db, 'foods', foodId)), 1200)
      .catch(e => console.warn('Firestore delete skipped, deleted locally:', e.message));
  }

  async function toggleVerify(food) {
    const updated = foods.map(f => f.id === food.id ? { ...f, verified: !food.verified } : f);
    setFoods(updated);
    localStorage.setItem('fitbite_foods_cache', JSON.stringify(updated));
    withTimeout(updateDoc(doc(db, 'foods', food.id), { verified: !food.verified, verifiedAt: serverTimestamp() }), 1200)
      .catch(e => console.warn('Firestore toggleVerify skipped, updated locally:', e.message));
  }

  const filtered = foods.filter((f) => {
    const matchSearch = f.name?.toLowerCase().includes(search.toLowerCase());
    const matchTab =
      viewTab === 'all' ||
      (viewTab === 'pending' && !f.verified) ||
      (viewTab === 'recipes' && (f.instructions || f.ingredients));
    return matchSearch && matchTab;
  });

  const pendingCount = foods.filter(f => !f.verified).length;

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">{isVerifyPage ? 'Verify Foods' : 'Food Database'}</h1>
        <p className="page-subtitle">Manage the food library — verify food items, add recipes, and configure nutrition data.</p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0', borderBottom: '1px solid var(--color-border)', marginBottom: '1.25rem' }}>
        {[
          { id: 'all', label: 'All Foods' },
          { id: 'pending', label: `Pending Verification${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
          { id: 'recipes', label: 'Recipes' }
        ].map(t => (
          <button key={t.id} onClick={() => setViewTab(t.id)} style={{
            padding: '0.5rem 1.25rem', fontWeight: viewTab === t.id ? 600 : 400,
            color: viewTab === t.id ? 'var(--color-primary)' : 'var(--color-text-muted)',
            borderBottom: viewTab === t.id ? '2px solid var(--color-primary)' : '2px solid transparent',
            background: 'none', border: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none',
            cursor: 'pointer', fontSize: 'var(--font-size-sm)',
          }}>
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', alignItems: 'center' }}>
        <div className="search-bar" style={{ maxWidth: 300 }}>
          <Search size={14} className="search-bar-icon" />
          <input id="food-db-search" type="search" placeholder="Search foods..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button id="add-food-btn" className="btn btn-primary" onClick={openAdd}>
          <PlusCircle size={15} />{viewTab === 'recipes' ? 'Add Recipe' : 'Add Food'}
        </button>
        {foods.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--color-danger)', marginLeft: 'auto' }}
            onClick={() => setConfirmClearFoods(true)}
            title="Remove all foods from database"
          >
            <Trash2 size={14} style={{ marginRight: 4 }} /> Clear Database
          </button>
        )}
      </div>

      <div className="table-container food-mgmt-desktop-table">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Category</th>
              <th>Calories</th>
              <th>Protein</th>
              <th>Carbs</th>
              <th>Fat</th>
              <th>Weight</th>
              <th>Servings</th>
              <th>Allergens</th>
              <th>Recipe</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: '2rem' }}><span className="spinner" /></td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={12} style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                  <div style={{ maxWidth: 360, margin: '0 auto' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--color-text)' }}>
                      No food records in database
                    </div>
                    <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: '1rem' }}>
                      The database is clean with no dummy data. You can now manually create your custom food records.
                    </p>
                    <button className="btn btn-primary" onClick={openAdd}>
                      <PlusCircle size={15} /> Add First Food Entry
                    </button>
                  </div>
                </td>
              </tr>
            ) : filtered.slice((foodPage - 1) * PAGE_SIZE, foodPage * PAGE_SIZE).map((food) => (
              <tr key={food.id}>
                <td style={{ fontWeight: 500 }}>
                  {food.pic && <img src={food.pic} alt={food.name} style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', marginRight: '0.5rem', verticalAlign: 'middle' }} onError={e => { e.target.style.display = 'none'; }} />}
                  {food.name}
                </td>
                <td><span className="badge badge-neutral">{food.category || 'Other'}</span></td>
                <td>{food.calories} kcal</td>
                <td>{food.macronutrients?.protein}g</td>
                <td>{food.macronutrients?.carbs}g</td>
                <td>{food.macronutrients?.fat}g</td>
                <td className="text-muted">{food.food_weight ? `${food.food_weight}g` : '—'}</td>
                <td className="text-muted">{food.servings || 1}</td>
                <td>
                  <div className="tag-row">
                    {(food.allergens || []).map((a) => <span key={a} className="tag tag-allergen">{a}</span>)}
                    {food.allergens?.length === 0 && <span className="text-xs text-muted">None</span>}
                  </div>
                </td>
                <td>
                  {(food.instructions || food.ingredients) ? (
                    <span className="badge badge-success"><BookOpen size={10} style={{ marginRight: 3 }} />Yes</span>
                  ) : (
                    <span className="text-muted" style={{ fontSize: 'var(--font-size-xs)' }}>—</span>
                  )}
                </td>
                <td>
                  <span className={`badge ${food.verified ? 'badge-success' : 'badge-warning'}`}>
                    {food.verified ? 'Verified' : 'Pending'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button className="btn btn-ghost btn-icon" onClick={() => setDetailModalFood(food)} title="View Full Details">
                      <Eye size={14} color="var(--color-primary)" />
                    </button>
                    <button className="btn btn-ghost btn-icon" onClick={() => toggleVerify(food)} title={food.verified ? 'Unverify' : 'Verify'}>
                      <ShieldCheck size={14} color={food.verified ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
                    </button>
                    <button className="btn btn-ghost btn-icon" onClick={() => openEdit(food)} title="Edit">
                      <Edit size={14} />
                    </button>
                    <button className="btn btn-ghost btn-icon" onClick={() => handleDelete(food.id)} title="Delete">
                      <Trash2 size={14} color="var(--color-danger)" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View (<= 768px) */}
      <div className="food-mgmt-mobile-cards">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem' }}><span className="spinner" /></div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2rem 1rem' }}>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--color-text)' }}>
              No food records in database
            </div>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: '1rem' }}>
              The database is clean with no dummy data. You can now manually create your custom food records.
            </p>
            <button className="btn btn-primary" onClick={openAdd}>
              <PlusCircle size={15} /> Add First Food Entry
            </button>
          </div>
        ) : filtered.slice((foodPage - 1) * PAGE_SIZE, foodPage * PAGE_SIZE).map((food) => (
          <div key={food.id} className="card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.65rem', marginBottom: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0, flex: 1 }}>
                {food.pic && (
                  <img
                    src={food.pic}
                    alt={food.name}
                    style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                    onError={e => { e.target.style.display = 'none'; }}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-text)', lineHeight: 1.3 }}>
                    {food.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>{food.category || 'Other'}</span>
                    <span className={`badge ${food.verified ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.72rem' }}>
                      {food.verified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid-macro-4" style={{ gap: '0.4rem', marginBottom: '0.65rem' }}>
              {[
                { label: 'Calories', value: `${food.calories} kcal`, color: 'var(--color-primary)' },
                { label: 'Protein', value: `${food.macronutrients?.protein ?? 0}g`, color: '#6B46C1' },
                { label: 'Carbs', value: `${food.macronutrients?.carbs ?? 0}g`, color: '#D69E2E' },
                { label: 'Fat', value: `${food.macronutrients?.fat ?? 0}g`, color: '#E53E3E' },
              ].map((m) => (
                <div key={m.label} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '0.35rem 0.25rem', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: m.color }}>{m.value}</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{m.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', borderTop: '1px solid var(--color-border)', paddingTop: '0.55rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDetailModalFood(food)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <Eye size={13} color="var(--color-primary)" /> View
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => toggleVerify(food)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <ShieldCheck size={13} color={food.verified ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
                {food.verified ? 'Unverify' : 'Verify'}
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => openEdit(food)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <Edit size={13} /> Edit
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleDelete(food.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: 'var(--color-danger)' }}>
                <Trash2 size={13} /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      {filtered.length > PAGE_SIZE && (
        <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--color-border)' }}>
          <Pagination
            currentPage={foodPage}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setFoodPage}
            itemLabel="foods"
          />
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <span className="modal-title">{editFood ? 'Edit Food / Recipe' : 'Add New Food / Recipe'}</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setModalOpen(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              {/* Basic Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group" style={{ gridColumn: '1/-1' }}>
                  <label className="form-label" htmlFor="food-name">Food / Recipe Name *</label>
                  <input id="food-name" type="text" className="form-input" value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Ayam Percik Bakar" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="food-category">Category</label>
                  <select id="food-category" className="form-select" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Food Image</label>
                  {form.pic ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
                      <img src={form.pic} alt="preview" style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} onError={e => { e.target.style.display = 'none'; }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '0.35rem' }}>Image loaded ✓</div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <label htmlFor="food-pic-upload" className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', fontSize: '0.75rem' }}>
                            <Upload size={12} style={{ marginRight: 4 }} />Replace
                            <input id="food-pic-upload" type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                          </label>
                          <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.75rem', color: 'var(--color-danger)' }} onClick={handleRemoveImage}>Remove</button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label htmlFor="food-pic-upload" style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      gap: '0.5rem', padding: '1.5rem', border: '2px dashed var(--color-border)', borderRadius: 8,
                      cursor: 'pointer', background: 'var(--color-bg)', transition: 'border-color 0.2s',
                    }}
                      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--color-primary)'}
                      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--color-border)'}
                    >
                      <Upload size={22} color="var(--color-text-muted)" />
                      <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', textAlign: 'center' }}>
                        Click to upload image from laptop<br />
                        <span style={{ fontSize: 'var(--font-size-xs)' }}>PNG, JPG, WEBP up to 5MB</span>
                      </span>
                      <input id="food-pic-upload" type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                    </label>
                  )}
                  {imageError && (
                    <div style={{ color: 'var(--color-danger)', fontSize: '0.8rem', marginTop: '0.35rem' }}>
                      {imageError}
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="food-servings">Servings</label>
                  <input id="food-servings" type="number" min="0.1" step="0.5" className="form-input" value={form.servings}
                    onChange={e => setForm(f => ({ ...f, servings: e.target.value }))} placeholder="1" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="food-weight">Food Weight (g)</label>
                  <input id="food-weight" type="number" min="0" step="1" className="form-input" value={form.food_weight}
                    onChange={e => setForm(f => ({ ...f, food_weight: e.target.value }))} placeholder="e.g. 100" />
                </div>
              </div>

              {/* Nutritional Values */}
              <div style={{ marginTop: '0.75rem' }}>
                <div className="grid-nutrients-5">
                  {[
                    { key: 'calories', label: 'Calories (kcal)' },
                    { key: 'protein', label: 'Protein (g)' },
                    { key: 'carbs', label: 'Carbs (g)' },
                    { key: 'fat', label: 'Fat (g)' },
                    { key: 'sodium', label: 'Sodium (mg)' },
                  ].map(({ key, label }) => (
                    <div key={key} className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor={`food-${key}`}>{label}</label>
                      <input id={`food-${key}`} type="number" min="0" step="0.1" className="form-input"
                        value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
                <div className="form-group" style={{ marginTop: '0.5rem' }}>
                  <label className="form-label" htmlFor="food-sugar">Sugar (g)</label>
                  <input id="food-sugar" type="number" min="0" step="0.1" className="form-input" style={{ maxWidth: 150 }}
                    value={form.sugar} onChange={e => setForm(f => ({ ...f, sugar: e.target.value }))} />
                </div>
              </div>

              {/* Allergens & Tags */}
              <div className="form-group" style={{ marginTop: '1rem' }}>
                <label className="form-label">Allergens</label>
                <ChipSelect options={ALLERGEN_OPTIONS} selected={formAllergens} onChange={setFormAllergens} idPrefix="ma" />
              </div>
              <div className="form-group">
                <label className="form-label">Dietary Tags</label>
                <ChipSelect options={TAG_OPTIONS} selected={formTags} onChange={setFormTags} idPrefix="mt" />
              </div>

              {/* Recipe Section */}
              <div style={{ borderTop: '1px solid var(--color-border)', marginTop: '1rem', paddingTop: '1rem' }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <BookOpen size={14} color="var(--color-primary)" /> Recipe Information (optional)
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="food-ingredients">Ingredients</label>
                  <textarea id="food-ingredients" className="form-input" rows={3} style={{ resize: 'vertical' }}
                    placeholder="e.g. 200g chicken breast, 1 tbsp olive oil, salt, pepper..."
                    value={form.ingredients} onChange={e => setForm(f => ({ ...f, ingredients: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="food-instructions">Instructions</label>
                  <textarea id="food-instructions" className="form-input" rows={4} style={{ resize: 'vertical' }}
                    placeholder="e.g. 1. Preheat grill... 2. Season chicken..."
                    value={form.instructions} onChange={e => setForm(f => ({ ...f, instructions: e.target.value }))} />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: 'var(--font-size-sm)', marginTop: '0.5rem' }}>
                <input type="checkbox" checked={form.verified}
                  onChange={(e) => setForm((f) => ({ ...f, verified: e.target.checked }))} />
                Mark as Verified
              </label>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
              <button id="save-food-btn" className="btn btn-primary" onClick={handleSave} disabled={saving || !form.name}>
                {saving ? <span className="spinner" /> : editFood ? 'Save Changes' : 'Add Food'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Full Food Details Modal ────────────────────────────────── */}
      {detailModalFood && (
        <div className="modal-overlay" onClick={() => setDetailModalFood(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <span className="modal-title">Food Details</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setDetailModalFood(null)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
              {/* Image + Header */}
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

              {/* Macros Bar */}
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

              {/* Micronutrients + Weight */}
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

              {/* Tags & Allergens */}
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

              {/* Recipe */}
              {(detailModalFood.ingredients || detailModalFood.instructions) && (
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <BookOpen size={14} color="var(--color-primary)" /> Recipe Information
                  </div>
                  {detailModalFood.ingredients && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>INGREDIENTS</div>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', whiteSpace: 'pre-wrap', color: 'var(--color-text)' }}>{detailModalFood.ingredients}</p>
                    </div>
                  )}
                  {detailModalFood.instructions && (
                    <div>
                      <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>INSTRUCTIONS</div>
                      <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', whiteSpace: 'pre-wrap', color: 'var(--color-text)' }}>{detailModalFood.instructions}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setDetailModalFood(null)}>Close</button>
              <button className="btn btn-ghost" onClick={() => { setDetailModalFood(null); toggleVerify(detailModalFood); }}
                style={{ color: detailModalFood.verified ? 'var(--color-danger)' : '#059669' }}>
                <ShieldCheck size={14} style={{ marginRight: 4 }} />
                {detailModalFood.verified ? 'Revoke Verification' : 'Certify Food'}
              </button>
              <button className="btn btn-primary" onClick={() => { setDetailModalFood(null); openEdit(detailModalFood); }}>
                <Edit size={14} style={{ marginRight: 4 }} />Edit
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmClearFoods && (
        <div className="confirm-dialog-overlay" onClick={() => setConfirmClearFoods(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="confirm-dialog-title">Clear All Foods?</div>
            <div className="confirm-dialog-body">
              Are you sure you want to remove <strong>ALL</strong> food records from the database and local system? This cannot be undone.
            </div>
            <div className="confirm-dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmClearFoods(false)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={handleClearAllFoods}>Yes, clear all</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
