import { Clock, CheckCircle, Edit3, XCircle, X, AlertCircle } from 'lucide-react';
import { useState } from 'react';

/**
 * MealCheckInModal — Bank-style meal verification modal.
 *
 * Props:
 *  - mealWindow: { mealType, scheduledTime, minutesOverdue }
 *  - plannedMeal: { name, calories, protein, carbs, fat } | null
 *  - onConfirm(portionMultiplier): called when user confirms they ate
 *  - onModify(portionMultiplier): called when user logs with changes
 *  - onSkip(reason): called when user marks meal as skipped
 *  - onDismiss(): called when user closes/dismisses
 */
export default function MealCheckInModal({
  mealWindow,
  plannedMeal,
  onConfirm,
  onModify,
  onSkip,
  onDismiss,
}) {
  const [portion, setPortion] = useState(1);
  const [showSkipForm, setShowSkipForm] = useState(false);
  const [skipReason, setSkipReason] = useState('');

  if (!mealWindow) return null;

  const { mealType, scheduledTime, minutesOverdue } = mealWindow;

  const mealEmoji = {
    Breakfast: '',
    Lunch: '',
    Snack: '',
    Dinner: '',
  }[mealType] || '';

  const portionOptions = [0.5, 1, 1.5, 2];
  const portionLabels = { 0.5: '½×', 1: '1×', 1.5: '1½×', 2: '2×' };

  const scaledCalories = plannedMeal?.calories
    ? Math.round(plannedMeal.calories * portion)
    : null;
  const scaledProtein = plannedMeal?.protein
    ? (plannedMeal.protein * portion).toFixed(1)
    : null;

  function handleSkipSubmit() {
    onSkip(skipReason);
  }

  return (
    /* Overlay */
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-label="Meal Check-In"
    >
      {/* Modal card — stop propagation so clicking inside doesn't close */}
      <div
        style={{
          background: '#fff', borderRadius: '20px',
          width: '100%', maxWidth: '460px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          overflow: 'hidden', animation: 'slideUpFade 0.25s ease',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header strip ─────────────────────────────────────── */}
        <div style={{
          background: 'linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%)',
          padding: '1.25rem 1.5rem',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          gap: '1rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {/* Pulsing clock icon */}
            <div style={{
              background: 'rgba(255,255,255,0.15)', borderRadius: '50%',
              width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center',
              animation: 'pulse 2s infinite',
            }}>
              <Clock size={24} color="#fff" />
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Meal Check-In Required
              </div>
              <div style={{ color: '#fff', fontWeight: 800, fontSize: '1.15rem' }}>
                {mealEmoji} {mealType} Time!
              </div>
              <div style={{ color: '#95D5B2', fontSize: '0.8rem', marginTop: '0.1rem' }}>
                Scheduled: {scheduledTime}
                {minutesOverdue > 0 && ` · ${minutesOverdue}min overdue`}
              </div>
            </div>
          </div>
          <button
            onClick={onDismiss}
            style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '50%', cursor: 'pointer', padding: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}
            aria-label="Dismiss"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Planned meal info ─────────────────────────────────── */}
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #F0F0F0' }}>
          {plannedMeal ? (
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B7280', fontWeight: 600, marginBottom: '0.4rem' }}>
                Planned Meal
              </div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#111827', marginBottom: '0.5rem' }}>
                {plannedMeal.name}
              </div>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                {scaledCalories && (
                  <div style={{ background: '#F0FDF4', borderRadius: '8px', padding: '0.4rem 0.8rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#2D6A4F' }}>{scaledCalories}</div>
                    <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>kcal</div>
                  </div>
                )}
                {scaledProtein && (
                  <div style={{ background: '#EFF6FF', borderRadius: '8px', padding: '0.4rem 0.8rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#1D4ED8' }}>{scaledProtein}g</div>
                    <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>protein</div>
                  </div>
                )}
                {plannedMeal.carbs && (
                  <div style={{ background: '#FFFBEB', borderRadius: '8px', padding: '0.4rem 0.8rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#D97706' }}>{(plannedMeal.carbs * portion).toFixed(1)}g</div>
                    <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>carbs</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#6B7280', fontSize: '0.9rem' }}>
              <AlertCircle size={16} />
              No specific meal planned for this slot. You can still log your intake.
            </div>
          )}
        </div>

        {/* ── Portion selector ──────────────────────────────────── */}
        {!showSkipForm && (
          <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #F0F0F0' }}>
            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B7280', fontWeight: 600, marginBottom: '0.5rem' }}>
              Portion Size
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {portionOptions.map((p) => (
                <button
                  key={p}
                  onClick={() => setPortion(p)}
                  style={{
                    flex: 1, padding: '0.5rem 0', borderRadius: '10px', border: '2px solid',
                    borderColor: portion === p ? '#2D6A4F' : '#E5E7EB',
                    background: portion === p ? '#F0FDF4' : '#fff',
                    color: portion === p ? '#1B4332' : '#374151',
                    fontWeight: portion === p ? 700 : 500,
                    cursor: 'pointer', fontSize: '0.9rem', transition: 'all 0.15s',
                  }}
                >
                  {portionLabels[p]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Skip reason form ──────────────────────────────────── */}
        {showSkipForm && (
          <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #F0F0F0', background: '#FFF7F7' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#B91C1C', marginBottom: '0.4rem' }}>
              Reason for skipping (optional)
            </div>
            <textarea
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              placeholder="e.g. Not hungry, busy, upset stomach..."
              rows={2}
              style={{
                width: '100%', borderRadius: '8px', border: '1px solid #FCA5A5',
                padding: '0.5rem 0.75rem', fontSize: '0.85rem', resize: 'vertical',
                outline: 'none', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
              <button
                onClick={handleSkipSubmit}
                style={{
                  flex: 1, background: '#DC2626', color: '#fff',
                  border: 'none', borderRadius: '10px', padding: '0.6rem',
                  fontWeight: 700, cursor: 'pointer', fontSize: '0.9rem',
                }}
              >
                Confirm Skip
              </button>
              <button
                onClick={() => setShowSkipForm(false)}
                style={{
                  padding: '0.6rem 1rem', background: '#fff',
                  border: '1px solid #E5E7EB', borderRadius: '10px',
                  cursor: 'pointer', color: '#374151',
                }}
              >
                Back
              </button>
            </div>
          </div>
        )}

        {/* ── Action buttons ────────────────────────────────────── */}
        {!showSkipForm && (
          <div style={{ padding: '1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {/* Primary: Confirm */}
            <button
              onClick={() => onConfirm(portion)}
              id="meal-checkin-confirm-btn"
              style={{
                background: 'linear-gradient(135deg, #1B4332, #2D6A4F)',
                color: '#fff', border: 'none', borderRadius: '12px',
                padding: '0.85rem 1.25rem', fontWeight: 700, fontSize: '0.95rem',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                transition: 'opacity 0.15s',
              }}
            >
              <CheckCircle size={20} />
              Verify — I Ate This {portion !== 1 ? `(${portionLabels[portion]})` : ''}
            </button>

            {/* Secondary: Log with changes */}
            <button
              onClick={() => onModify(portion)}
              id="meal-checkin-modify-btn"
              style={{
                background: '#EFF6FF', color: '#1D4ED8',
                border: '2px solid #BFDBFE', borderRadius: '12px',
                padding: '0.75rem 1.25rem', fontWeight: 600, fontSize: '0.9rem',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              }}
            >
              <Edit3 size={18} />
              Log with Changes
            </button>

            {/* Danger: Skip */}
            <button
              onClick={() => setShowSkipForm(true)}
              id="meal-checkin-skip-btn"
              style={{
                background: 'transparent', color: '#DC2626',
                border: '2px solid #FECACA', borderRadius: '12px',
                padding: '0.65rem 1.25rem', fontWeight: 600, fontSize: '0.88rem',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              }}
            >
              <XCircle size={18} />
              I Skipped This Meal
            </button>

            {/* Dismiss link */}
            <button
              onClick={onDismiss}
              style={{
                background: 'none', border: 'none', color: '#9CA3AF',
                fontSize: '0.8rem', cursor: 'pointer', padding: '0.25rem',
                textDecoration: 'underline', textUnderlineOffset: '2px',
              }}
            >
              Remind me in 15 minutes
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

