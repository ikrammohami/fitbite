import React, { useMemo, useState } from 'react';
import { Activity, CheckCircle, RefreshCw, Scale, ShieldCheck, X } from 'lucide-react';
import { assessHealthProfile, calculateBMI } from '../utils/recommendationEngine';
import { formatShortDate, getWeekBoundsMYT, saveWeeklyHealthReassessment } from '../utils/weeklyMealPlanService';

const MEDICAL_OPTIONS = [
  'Diabetes',
  'Hypertension',
  'Celiac',
  'High Cholesterol',
  'Heart Disease',
  'Kidney Disease',
];

const ALLERGY_OPTIONS = [
  'Dairy',
  'Gluten',
  'Wheat',
  'Nuts',
  'Peanuts',
  'Soy',
  'Eggs',
  'Fish',
  'Shellfish',
];

const PREF_OPTIONS = [
  'Halal',
  'Vegetarian',
  'Vegan',
  'Keto',
  'Low Carb',
  'Low Fat',
];

function ChipToggle({ options, selected = [], onChange }) {
  function toggle(item) {
    const exists = selected.some((s) => s.toLowerCase() === item.toLowerCase());
    if (exists) {
      onChange(selected.filter((s) => s.toLowerCase() !== item.toLowerCase()));
    } else {
      onChange([...selected, item]);
    }
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
      {options.map((opt) => {
        const active = selected.some((s) => s.toLowerCase() === opt.toLowerCase());
        return (
          <button
            key={opt}
            type="button"
            onClick={() => toggle(opt)}
            style={{
              padding: '0.3rem 0.65rem',
              borderRadius: '999px',
              fontSize: '0.78rem',
              fontWeight: active ? 700 : 500,
              cursor: 'pointer',
              border: active ? '1.5px solid var(--color-primary)' : '1px solid var(--color-border)',
              background: active ? '#ECFDF5' : '#FFFFFF',
              color: active ? '#065F46' : '#374151',
              transition: 'all 0.15s ease',
            }}
          >
            {active ? `✓ ${opt}` : opt}
          </button>
        );
      })}
    </div>
  );
}

export default function WeeklyReassessmentModal({
  uid,
  healthProfile,
  onClose,
  onSaved,
  showGenerateCta = false,
}) {
  const { weekStartDate, weekEndDate } = getWeekBoundsMYT();
  const [weight, setWeight] = useState(healthProfile?.weight ?? '');
  const [height, setHeight] = useState(healthProfile?.height ?? '');
  const [conditions, setConditions] = useState(healthProfile?.medicalConditions || []);
  const [allergies, setAllergies] = useState(healthProfile?.allergies || []);
  const [preferences, setPreferences] = useState(healthProfile?.dietaryPreferences || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const liveBmi = useMemo(() => {
    const w = parseFloat(weight);
    const h = parseFloat(height);
    if (!w || !h || w <= 0 || h <= 0) return 0;
    return calculateBMI(w, h);
  }, [weight, height]);

  const liveAssessment = useMemo(() => {
    return assessHealthProfile({
      ...(healthProfile || {}),
      weight,
      height,
      bmi: liveBmi,
      medicalConditions: conditions,
      allergies,
      dietaryPreferences: preferences,
    });
  }, [healthProfile, weight, height, liveBmi, conditions, allergies, preferences]);

  async function handleSave(e, shouldTriggerGenerate = false) {
    if (e?.preventDefault) e.preventDefault();
    setError('');
    const w = parseFloat(weight);
    const h = parseFloat(height);
    if (!w || w < 20 || w > 350) {
      setError('Please enter a valid latest weight between 20 kg and 350 kg.');
      return;
    }
    if (!h || h < 80 || h > 250) {
      setError('Please verify your height in cm (80–250 cm).');
      return;
    }

    setSaving(true);
    try {
      const result = await saveWeeklyHealthReassessment(uid, healthProfile, {
        weight: w,
        height: h,
        medicalConditions: conditions,
        allergies,
        dietaryPreferences: preferences,
      });
      if (onSaved) {
        onSaved(result.profile, { triggerGenerate: shouldTriggerGenerate });
      }
    } catch (err) {
      setError(err.message || 'Could not save weekly health reassessment.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 560, width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div className="modal-header" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-primary)' }}>
              Weekly Health Reassessment · {formatShortDate(weekStartDate)} – {formatShortDate(weekEndDate)}
            </div>
            <span className="modal-title" style={{ display: 'block', marginTop: '0.15rem' }}>
              Confirm Latest Weight &amp; Health Info
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => handleSave(e, false)}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ margin: 0, fontSize: '0.86rem', color: '#4B5563', lineHeight: 1.5 }}>
              Start your new week by confirming your latest weight and health restrictions. Your height is retrieved from your existing Health Profile, and your latest BMI is calculated automatically.
            </p>

            {error && (
              <div className="alert alert-danger" style={{ margin: 0, fontSize: '0.83rem' }}>
                {error}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="weekly-weight-input" style={{ fontWeight: 700 }}>
                  <Scale size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  Latest Weight (kg) *
                </label>
                <input
                  id="weekly-weight-input"
                  type="number"
                  step="0.1"
                  min="20"
                  max="350"
                  required
                  className="form-input"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="e.g. 68.5"
                />
                {healthProfile?.weight && parseFloat(weight) !== parseFloat(healthProfile.weight) && !isNaN(parseFloat(weight)) && (
                  <span style={{ fontSize: '0.73rem', color: '#6B7280', marginTop: '0.2rem', display: 'block' }}>
                    Previous: {healthProfile.weight} kg ({(parseFloat(weight) - parseFloat(healthProfile.weight)) > 0 ? '+' : ''}
                    {(parseFloat(weight) - parseFloat(healthProfile.weight)).toFixed(1)} kg)
                  </span>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="weekly-height-input" style={{ fontWeight: 700 }}>
                  Existing Height (cm)
                </label>
                <input
                  id="weekly-height-input"
                  type="number"
                  step="0.5"
                  min="80"
                  max="250"
                  required
                  className="form-input"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                />
                <span style={{ fontSize: '0.73rem', color: '#6B7280', marginTop: '0.2rem', display: 'block' }}>
                  Retrieved from your Health Profile
                </span>
              </div>
            </div>

            {/* Live Latest BMI & Age-Appropriate Assessment Card */}
            {liveBmi > 0 && (
              <div
                style={{
                  background: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                  borderRadius: '12px',
                  padding: '0.85rem 1rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={18} color="#15803D" />
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                        Latest Calculated BMI
                      </div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#14532D' }}>
                        {liveBmi} <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>kg/m² · {liveAssessment.ageAppropriateStatus}</span>
                      </div>
                    </div>
                  </div>
                  <span className="badge badge-success" style={{ fontSize: '0.74rem' }}>
                    Balanced Target: ~{liveAssessment.recommendedCalories} kcal/day
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#166534', marginTop: '0.45rem', lineHeight: 1.45 }}>
                  <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {liveAssessment.bmiGuidance}
                </div>
              </div>
            )}

            {/* Quick Review of Medical Conditions, Restrictions & Preferences */}
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1F2937', marginBottom: '0.35rem' }}>
                Medical Conditions (Review / Update)
              </div>
              <ChipToggle options={MEDICAL_OPTIONS} selected={conditions} onChange={setConditions} />
            </div>

            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1F2937', marginBottom: '0.35rem' }}>
                Food Restrictions &amp; Allergies
              </div>
              <ChipToggle options={ALLERGY_OPTIONS} selected={allergies} onChange={setAllergies} />
            </div>

            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1F2937', marginBottom: '0.35rem' }}>
                Dietary Preferences
              </div>
              <ChipToggle options={PREF_OPTIONS} selected={preferences} onChange={setPreferences} />
            </div>
          </div>

          <div
            className="modal-footer"
            style={{
              borderTop: '1px solid var(--color-border)',
              padding: '0.9rem 1.25rem',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.5rem',
              flexWrap: 'wrap',
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Later
            </button>
            <button type="submit" className="btn btn-secondary" disabled={saving}>
              <CheckCircle size={15} style={{ marginRight: 5 }} />
              {saving ? 'Saving...' : 'Save Health Update'}
            </button>
            {showGenerateCta && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={(e) => handleSave(e, true)}
              >
                <RefreshCw size={15} style={{ marginRight: 5 }} />
                {saving ? 'Saving...' : 'Confirm & Generate Weekly Plan'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
