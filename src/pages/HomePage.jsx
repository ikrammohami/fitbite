import {
  Apple,
  BookOpen,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Flame,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, query } from 'firebase/firestore';

const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

function getInitialFoods() {
  try {
    const raw = localStorage.getItem('fitbite_foods_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(f => !DUMMY_IDS.has(f.id));
      }
    }
  } catch (e) { }
  return [];
}

export default function HomePage() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [foods, setFoods] = useState(getInitialFoods);
  const [selectedTag, setSelectedTag] = useState('All');
  const [activeSlide, setActiveSlide] = useState(0);

  function handleDirectDemo() {
    const el = document.getElementById('menu') || document.getElementById('how-it-works');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate('/recommendations');
    }
  }

  useEffect(() => {
    async function loadDbFoods() {
      try {
        const snap = await getDocs(query(collection(db, 'foods')));
        if (!snap.empty) {
          const list = snap.docs
            .map(d => {
              const data = d.data();
              return {
                id: d.id,
                name: data.name,
                category: data.category || 'Other',
                calories: data.calories || 0,
                protein: data.macronutrients?.protein || 0,
                carbs: data.macronutrients?.carbs || 0,
                fat: data.macronutrients?.fat || 0,
                dietaryTags: data.dietaryTags || [],
                allergens: data.allergens || [],
                verified: data.verified !== false,
                score: data.healthScore || 90,
              };
            })
            .filter(f => !DUMMY_IDS.has(f.id));
          if (list.length > 0) {
            setFoods(list);
          }
        }
      } catch (e) {
        // Fallback to local cache
      }
    }
    loadDbFoods();
  }, []);

  // Carousel timer
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide(s => (s + 1) % 3);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const tagsList = ['All', 'High Protein', 'Keto', 'Vegan', 'Halal', 'Gluten-Free'];

  const filteredFoods = foods.filter(food => {
    if (selectedTag === 'All') return true;
    return (food.dietaryTags || []).some(t => t.toLowerCase() === selectedTag.toLowerCase());
  });

  return (
    <div className="landing-page-wrap">
      {/* Top Navbar */}
      <Navbar />

      {/* ── 1. Hero Section ─────────────────────────────────── */}
      <section className="landing-hero">
        <div className="landing-hero-backdrop" />
        <div className="landing-container landing-hero-content">
          <div className="hero-badge">
            <Sparkles size={14} color="#FFC107" />
            <span>AI-Powered Clinical Nutrition & Dietary Guidance</span>
          </div>

          <h1 className="landing-hero-title">
            FITBITE
          </h1>

          <div className="tagline-hero">
            <p className="landing-hero-tagline">"Eat Smart. Live Well."</p>
          </div>

          <p className="landing-hero-desc">
            Personalised food recommendations based on your exact health profile, medical conditions (Hypertension, Diabetes, Kidney Health), and daily fitness targets.
          </p>

          <div className="landing-hero-actions">
            {currentUser ? (
              <Link to="/dashboard" className="btn btn-accent btn-lg" style={{ fontWeight: 700 }}>
                <LayoutDashboard size={18} style={{ marginRight: 6 }} /> Go to My Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-accent btn-lg" style={{ fontWeight: 700 }}>
                  Start Your Journey — Free
                </Link>
                <button
                  type="button"
                  className="btn btn-outline-white btn-lg"
                  onClick={handleDirectDemo}
                >
                  Instant Demo Preview
                </button>
              </>
            )}
            <a href="#menu" className="btn btn-ghost-white btn-lg">
              Explore Food Menu ↓
            </a>
          </div>

          {/* Quick Metrics */}
          <div className="landing-hero-metrics">
            <div className="metric-box">
              <span className="metric-num">100%</span>
              <span className="metric-lbl">Safety-Scored Foods</span>
            </div>
            <div className="metric-divider" />
            <div className="metric-box">
              <span className="metric-num">3-Level</span>
              <span className="metric-lbl">Recommendation Tiers</span>
            </div>
            <div className="metric-divider" />
            <div className="metric-box">
              <span className="metric-num">Instant</span>
              <span className="metric-lbl">Nutrient & Macro Tracking</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. Carousel / Feature Sliders ───────────────────── */}
      <section className="landing-carousel-section">
        <div className="landing-container">
          <div className="carousel-slide-card">
            {activeSlide === 0 && (
              <div className="slide-content-grid">
                <div className="slide-info">
                  <span className="slide-badge">RECOMMENDATION ENGINE</span>
                  <h2>Smart Food Scoring for Health Conditions</h2>
                  <p>
                    Have high blood pressure, cholesterol, or diabetes? FitBite's intelligent clinical algorithm filters out harmful sodium, saturated fats, and excess sugars, automatically ranking every meal.
                  </p>
                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                    <span className="badge badge-success">✓ Recommended</span>
                    <span className="badge badge-warning"> Caution</span>
                    <span className="badge badge-danger">✕ Avoid</span>
                  </div>
                </div>
                <div className="slide-visual">
                  <div className="visual-preview-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '1.1rem' }}>Ikan Kembung Bakar &amp; Air Asam</span>
                      <span className="badge badge-success">Score: 95/100</span>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: '#6B7068', marginBottom: '0.5rem' }}>
                      Safe for Hypertension: Low sodium (145mg), rich lean protein (24g).
                    </p>
                    <div className="macro-row">
                      <span className="macro-item">185 kcal</span>
                      <span className="macro-item">24g Protein</span>
                      <span className="macro-item">7.5g Fat</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSlide === 1 && (
              <div className="slide-content-grid">
                <div className="slide-info">
                  <span className="slide-badge" style={{ background: '#319795' }}>WEEKLY MEAL PLANNER</span>
                  <h2>Effortless Meal Scheduling & Total Calorie Control</h2>
                  <p>
                    Plan breakfast, lunch, and dinner with automatic portion quantity scaling and instant total calorie aggregation. Never second-guess your nutritional balance.
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                    <span className="badge" style={{ background: '#E2E8F0', color: '#2D3748' }}>Breakfast</span>
                    <span className="badge" style={{ background: '#E2E8F0', color: '#2D3748' }}>Lunch</span>
                    <span className="badge" style={{ background: '#E2E8F0', color: '#2D3748' }}>Dinner</span>
                    <span className="badge" style={{ background: '#E2E8F0', color: '#2D3748' }}>Healthy Snacks</span>
                  </div>
                </div>
                <div className="slide-visual">
                  <div className="visual-preview-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '1.1rem' }}>Today's Daily Target</span>
                      <span className="badge badge-primary">2,000 kcal Goal</span>
                    </div>
                    <div style={{ background: '#F0FFF4', border: '1px solid #C6F6D5', padding: '0.75rem', borderRadius: '8px', marginBottom: '0.5rem' }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#22543D' }}>Total Logged Today: 1,480 kcal</div>
                      <div style={{ fontSize: '0.75rem', color: '#2F855A' }}>Remaining: 520 kcal (Within safe zone)</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSlide === 2 && (
              <div className="slide-content-grid">
                <div className="slide-info">
                  <span className="slide-badge" style={{ background: '#D69E2E' }}>NUTRITIONIST VERIFIED</span>
                  <h2>Quality Controlled Food Library & Verified Recipes</h2>
                  <p>
                    Every food item and recipe is reviewed by certified nutritionists. View full recipe ingredients and step-by-step cooking preparation instructions.
                  </p>
                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                    <span className="badge badge-success"><ShieldCheck size={14} style={{ marginRight: 4 }} /> Certified Verified</span>
                    <span className="badge" style={{ background: '#EDF2F7', color: '#4A5568' }}>Full Macro Specs</span>
                  </div>
                </div>
                <div className="slide-visual">
                  <div className="visual-preview-card">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <BookOpen size={18} color="#2D6A4F" />
                      <span style={{ fontWeight: 700 }}>Brown Rice with Vegetables</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#4A5568' }}>
                      Ingredients: 1 cup brown rice, broccoli, carrot, olive oil. Steamed to preserve dietary fiber and micronutrients.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Slide Indicators */}
            <div className="carousel-indicators-bar">
              {[0, 1, 2].map(idx => (
                <button
                  key={idx}
                  className={`indicator-dot ${activeSlide === idx ? 'active' : ''}`}
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. How It Works Section (Same 3 steps as Ayam Gepuk) ─ */}
      <section id="how-it-works" className="landing-steps-section">
        <div className="landing-container text-center">
          <div className="section-subtitle">SIMPLE 3-STEP WELLNESS JOURNEY</div>
          <h2 className="section-title">Don't know how it works?</h2>
          <p className="section-desc">
            FitBite makes personalised healthy eating straightforward, scientific, and enjoyable.
          </p>

          <div className="steps-grid">
            {/* Step 1 */}
            <div className="step-card">
              <div className="step-badge">1</div>
              <div className="step-icon-wrap">
                <ClipboardList size={32} color="#2D6A4F" />
              </div>
              <h3 className="step-title">Set Up Health Profile</h3>
              <p className="step-desc">
                Input your height, weight, daily activity level, allergens, and medical diagnoses (Hypertension, Diabetes, etc.) to calculate your exact BMI and calorie targets.
              </p>
            </div>

            {/* Step 2 */}
            <div className="step-card">
              <div className="step-badge">2</div>
              <div className="step-icon-wrap">
                <Apple size={32} color="#2D6A4F" />
              </div>
              <h3 className="step-title">Get Smart Recommendations</h3>
              <p className="step-desc">
                Our algorithm scores each food item according to nutritional safety, macronutrient distribution, and health constraints, providing clear guidance on what to enjoy or avoid.
              </p>
            </div>

            {/* Step 3 */}
            <div className="step-card">
              <div className="step-badge">3</div>
              <div className="step-icon-wrap">
                <Utensils size={32} color="#2D6A4F" />
              </div>
              <h3 className="step-title">Plan Meals & Log Diet</h3>
              <p className="step-desc">
                Schedule your weekly breakfast, lunch, and dinner, log daily food consumption with portion quantities, and track your health goals in real time.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Featured Food Menu & Nutrition Showcase ────────── */}
      <section id="menu" className="landing-menu-section">
        <div className="landing-container">
          <div className="text-center" style={{ marginBottom: '2rem' }}>
            <div className="section-subtitle">VERIFIED FOOD LIBRARY</div>
            <h2 className="section-title">Healthy Food & Nutrition Menu</h2>
            <p className="section-desc">
              Browse healthy meals and explore nutritional macros, calorie counts, and dietary tags.
            </p>

            {/* Category Filter Pills */}
            <div className="menu-filter-row">
              {tagsList.map(tag => (
                <button
                  key={tag}
                  type="button"
                  className={`menu-filter-btn ${selectedTag === tag ? 'active' : ''}`}
                  onClick={() => setSelectedTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Food Cards Grid */}
          <div className="food-menu-grid">
            {filteredFoods.length === 0 ? (
              <div className="card text-center" style={{ gridColumn: '1 / -1', padding: '3.5rem 1.5rem', background: '#fff', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--color-border)' }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(45,106,79,0.1)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: 'var(--color-primary)' }}>
                  <Apple size={28} />
                </div>
                <h3 style={{ marginBottom: '0.5rem', fontWeight: 700, fontSize: '1.25rem' }}>No Food Records in Database</h3>
                <p style={{ color: 'var(--color-text-muted)', maxWidth: 460, margin: '0 auto 1.5rem', fontSize: '0.95rem', lineHeight: 1.6 }}>
                  Dummy data has been purged. You can manually enter verified meals and clinical nutrition records through the Food Database.
                </p>
                <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Link to="/food-database" className="btn btn-primary btn-sm">
                    Open Food Database
                  </Link>
                  {currentUser && (
                    <Link to="/food-database" className="btn btn-outline btn-sm">
                      + Add Food Entry
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              filteredFoods.map(food => (
                <div key={food.id} className="menu-food-card">
                  <div className="menu-food-header">
                    <span className="food-category-tag">{food.category}</span>
                    <span className="food-cal-badge">
                      <Flame size={13} style={{ marginRight: 3 }} />
                      {food.calories} kcal
                    </span>
                  </div>

                  <h4 className="food-title">{food.name}</h4>

                  {/* Macro breakdown */}
                  <div className="food-macros-line">
                    <div>
                      <span className="macro-lbl">Protein</span>
                      <span className="macro-val">{food.protein}g</span>
                    </div>
                    <div>
                      <span className="macro-lbl">Carbs</span>
                      <span className="macro-val">{food.carbs}g</span>
                    </div>
                    <div>
                      <span className="macro-lbl">Fat</span>
                      <span className="macro-val">{food.fat}g</span>
                    </div>
                  </div>

                  {/* Tags */}
                  <div className="food-tags-row">
                    {(food.dietaryTags || []).slice(0, 3).map((t, idx) => (
                      <span key={idx} className="diet-tag">{t}</span>
                    ))}
                    {(food.allergens || []).map((a, idx) => (
                      <span key={idx} className="allergen-tag">Allergen: {a}</span>
                    ))}
                  </div>

                  <div className="food-card-action">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm w-full"
                      onClick={() => {
                        if (currentUser) navigate('/recommendations');
                        else navigate('/login');
                      }}
                    >
                      Check Suitability & Score →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="text-center" style={{ marginTop: '2.5rem' }}>
            <Link
              to={currentUser ? "/foods" : "/login"}
              className="btn btn-primary btn-md"
            >
              View Full Food Database & Recipes
            </Link>
          </div>
        </div>
      </section>

      {/* ── 5. About Us & Clinical Precision Section ────────── */}
      <section id="about" className="landing-about-section">
        <div className="landing-container">
          <div className="about-grid">
            <div className="about-text">
              <div className="section-subtitle">ABOUT FITBITE</div>
              <h2 className="section-title" style={{ textAlign: 'left', marginBottom: '1rem' }}>
                Bridging Medical Science with Everyday Nutrition
              </h2>
              <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.7, marginBottom: '1.25rem' }}>
                FitBite was developed to replace generic, one-size-fits-all diet plans with clinically sound food guidance. Whether managing hypertension, diabetes, or pursuing active wellness, our engine calculates safety scores tailored to your health profile.
              </p>

              <div className="about-feature-list">
                <div className="about-feat-item">
                  <CheckCircle2 size={18} color="var(--color-primary)" />
                  <span>Verified by licensed nutritionists and certified dietary guidelines</span>
                </div>
                <div className="about-feat-item">
                  <CheckCircle2 size={18} color="var(--color-primary)" />
                  <span>Real-time macro and micronutrient monitoring</span>
                </div>
                <div className="about-feat-item">
                  <CheckCircle2 size={18} color="var(--color-primary)" />
                  <span>Safe dietary precautions for chronic health conditions</span>
                </div>
              </div>

              <div style={{ marginTop: '2rem' }}>
                <Link to="/login" className="btn btn-primary btn-md">
                  Join FitBite Today
                </Link>
              </div>
            </div>

            <div className="about-stats-card">
              <div className="stat-highlight-item">
                <div className="stat-highlight-num">50+</div>
                <div className="stat-highlight-lbl">Certified Food Items & Recipes</div>
              </div>
              <div className="stat-highlight-item">
                <div className="stat-highlight-num">100%</div>
                <div className="stat-highlight-lbl">Safety-Scored Recommendations</div>
              </div>
              <div className="stat-highlight-item">
                <div className="stat-highlight-num">3-in-1</div>
                <div className="stat-highlight-lbl">Health Profile, Meal Planner & Dietary Log</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Footer (Matches Ayam Gepuk Keydal 3-Column Footer) ── */}
      <footer className="landing-footer">
        <div className="landing-container">
          <div className="landing-footer-grid">
            {/* Column 1: Branding (Left) */}
            <div className="footer-col branding-col">
              <div className="footer-brand">
                <div className="footer-brand-icon">
                  <ChefHat size={24} color="#fff" />
                </div>
                <span className="footer-brand-title">FitBite</span>
              </div>
              <p className="footer-brand-desc">
                Eat smart. Live well. Your personalized nutritional companion for healthy living, condition safety, and mindful dining.
              </p>
              <div className="footer-copyright">
                © {new Date().getFullYear()} FitBite. All Rights Reserved.
              </div>
            </div>

            {/* Column 2: Follow Us & Address (Center) */}
            <div className="footer-col center-col">
              <h5 className="footer-col-title">FOLLOW US</h5>
              <div className="social-links-row">
                <a href="https://www.facebook.com" target="_blank" rel="noreferrer" className="social-btn s-facebook" aria-label="Facebook">
                  f
                </a>
                <a href="https://www.instagram.com" target="_blank" rel="noreferrer" className="social-btn s-instagram" aria-label="Instagram">
                  
                </a>
                <a href="https://www.tiktok.com" target="_blank" rel="noreferrer" className="social-btn s-tiktok" aria-label="TikTok">
                  
                </a>
                <a href="https://www.youtube.com" target="_blank" rel="noreferrer" className="social-btn s-youtube" aria-label="YouTube">
                  ▶
                </a>
              </div>

              <div className="footer-address-block">
                <h5>ADDRESS</h5>
                <p>UiTM Arau, 02600 Arau, Perlis</p>
                <h5 style={{ marginTop: '0.75rem' }}>HQ HOTLINE: 09-56329212</h5>
              </div>
            </div>

            {/* Column 3: Additional Info (Right) */}
            <div className="footer-col info-col">
              <h5 className="footer-col-title">ABOUT FITBITE</h5>
              <p className="footer-info-text">
                The nutrition and dietary guidance provided by FitBite is continually updated by healthcare professionals to keep information as accurate, safe, and actionable as possible.
              </p>
              <div className="footer-quick-links">
                <Link to="/login">User Login</Link> •
                <Link to="/register">Register Account</Link> •
                <button type="button" onClick={handleDirectDemo} style={{ background: 'none', border: 'none', color: '#FFC107', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
                  Demo Access
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
