/**
 * Unit tests for the recommendation engine.
 * Run: npm run test
 */
import { describe, expect, it } from 'vitest';
import {
  assessHealthProfile,
  calculateBMI,
  evaluateFood,
  getBMICategory,
  rankFoods,
} from '../utils/recommendationEngine';
import { DEFAULT_HEALTHY_FOODS } from '../data/defaultFoods';
import {
  generateAdaptiveWeeklyMealPlan,
  getSuitableReplacementFoods,
  replaceMealInPlan,
} from '../utils/mealPlanGenerator';
import { getWeekBoundsMYT, isWeeklyReassessmentDue } from '../utils/weeklyMealPlanService';

// ── BMI Calculations ──────────────────────────────────────────────────────────
describe('calculateBMI', () => {
  it('calculates BMI correctly', () => {
    expect(calculateBMI(70, 175)).toBe(22.9);
    expect(calculateBMI(90, 175)).toBe(29.4);
    expect(calculateBMI(50, 175)).toBe(16.3);
  });

  it('returns 0 for missing inputs', () => {
    expect(calculateBMI(0, 175)).toBe(0);
    expect(calculateBMI(70, 0)).toBe(0);
  });
});

describe('getBMICategory', () => {
  it('categorises correctly', () => {
    expect(getBMICategory(16)).toBe('Underweight');
    expect(getBMICategory(22)).toBe('Normal');
    expect(getBMICategory(27)).toBe('Overweight');
    expect(getBMICategory(35)).toBe('Obese');
  });
});

// ── Helper food and profile builders ─────────────────────────────────────────
const baseFood = {
  name: 'Test Food',
  calories: 200,
  macronutrients: { protein: 15, carbs: 25, fat: 5 },
  sodium: 200,
  sugar: 8,
  allergens: [],
  dietaryTags: ['halal'],
  verified: true,
};

const baseProfile = {
  bmi: 22.9,
  allergies: [],
  medicalConditions: [],
  dietaryPreferences: [],
};

// ── Allergy Exclusion ─────────────────────────────────────────────────────────
describe('evaluateFood — allergy exclusion', () => {
  it('avoids food containing a client allergen', () => {
    const food = { ...baseFood, allergens: ['dairy'] };
    const profile = { ...baseProfile, allergies: ['dairy'] };
    const result = evaluateFood(food, profile);
    expect(result.status).toBe('avoid');
    expect(result.score).toBe(0);
    expect(result.matchedRules).toContain('ALLERGY_EXCLUSION');
  });

  it('does not reject food that lacks the allergen', () => {
    const food = { ...baseFood, allergens: ['nuts'] };
    const profile = { ...baseProfile, allergies: ['dairy'] };
    const result = evaluateFood(food, profile);
    expect(result.status).not.toBe('avoid');
  });
});

// ── Medical Conditions ────────────────────────────────────────────────────────
describe('evaluateFood — diabetes', () => {
  const profile = { ...baseProfile, medicalConditions: ['diabetes'] };

  it('penalises high sugar food', () => {
    const food = { ...baseFood, sugar: 20 };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('DIABETES_SUGAR');
    expect(result.score).toBeLessThan(100);
  });

  it('rewards low sugar and carbs', () => {
    const food = { ...baseFood, sugar: 5, macronutrients: { ...baseFood.macronutrients, carbs: 15 } };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('DIABETES_FRIENDLY');
  });
});

describe('evaluateFood — hypertension', () => {
  it('penalises high sodium food', () => {
    const food = { ...baseFood, sodium: 800 };
    const profile = { ...baseProfile, medicalConditions: ['hypertension'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('HYPERTENSION_SODIUM');
    expect(result.score).toBeLessThanOrEqual(65);
  });

});

describe('evaluateFood — celiac', () => {
  it('hard-rejects gluten-containing food for celiac client', () => {
    const food = { ...baseFood, allergens: ['gluten', 'wheat'] };
    const profile = { ...baseProfile, medicalConditions: ['celiac'] };
    const result = evaluateFood(food, profile);
    expect(result.status).toBe('avoid');
    expect(result.matchedRules).toContain('CELIAC_EXCLUSION');
  });

  it('accepts gluten-free food for celiac client', () => {
    const food = { ...baseFood, allergens: [] };
    const profile = { ...baseProfile, medicalConditions: ['celiac'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('CELIAC_SAFE');
  });
});

// ── Dietary Preferences ───────────────────────────────────────────────────────
describe('evaluateFood — vegan preference', () => {
  it('penalises non-vegan food for vegan client', () => {
    const food = { ...baseFood, dietaryTags: ['halal'] }; // no 'vegan' tag
    const profile = { ...baseProfile, dietaryPreferences: ['vegan'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('VEGAN_MISMATCH');
  });

  it('rewards vegan food for vegan client', () => {
    const food = { ...baseFood, dietaryTags: ['vegan', 'halal'] };
    const profile = { ...baseProfile, dietaryPreferences: ['vegan'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('VEGAN_MATCH');
  });
});

describe('evaluateFood — keto preference', () => {
  it('penalises high-carb food for keto client', () => {
    const food = { ...baseFood, macronutrients: { ...baseFood.macronutrients, carbs: 40 } };
    const profile = { ...baseProfile, dietaryPreferences: ['keto'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('KETO_CARBS');
  });

  it('rewards low-carb food for keto client', () => {
    const food = { ...baseFood, macronutrients: { ...baseFood.macronutrients, carbs: 5 } };
    const profile = { ...baseProfile, dietaryPreferences: ['keto'] };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('KETO_MATCH');
  });
});

// ── BMI-based Scoring ─────────────────────────────────────────────────────────
describe('evaluateFood — overweight BMI', () => {
  const profile = { ...baseProfile, bmi: 28 };

  it('penalises high-calorie food', () => {
    const food = { ...baseFood, calories: 600 };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('OVERWEIGHT_HIGH_CAL');
  });

  it('rewards high-protein food', () => {
    const food = { ...baseFood, macronutrients: { ...baseFood.macronutrients, protein: 20 } };
    const result = evaluateFood(food, profile);
    expect(result.matchedRules).toContain('OVERWEIGHT_HIGH_PROTEIN');
  });
});

// ── Score clamping ────────────────────────────────────────────────────────────
describe('evaluateFood — score range', () => {
  it('score is always between 0 and 100', () => {
    // Worst case
    const food = { ...baseFood, allergens: [] };
    const profile = { ...baseProfile, bmi: 35, medicalConditions: ['diabetes', 'hypertension'],
      dietaryPreferences: ['vegan', 'keto'] };
    const r1 = evaluateFood(food, profile);
    expect(r1.score).toBeGreaterThanOrEqual(0);
    expect(r1.score).toBeLessThanOrEqual(100);

    // Best case
    const r2 = evaluateFood(baseFood, baseProfile);
    expect(r2.score).toBeGreaterThanOrEqual(0);
    expect(r2.score).toBeLessThanOrEqual(100);
  });
});

// ── rankFoods ─────────────────────────────────────────────────────────────────
describe('rankFoods', () => {
  it('sorts by score descending and filters unverified foods', () => {
    const foods = [
      { ...baseFood, id: '1', calories: 600, verified: true }, // worse score for overweight
      { ...baseFood, id: '2', calories: 100, verified: true },  // better score
      { ...baseFood, id: '3', calories: 100, verified: false }, // excluded
    ];
    const profile = { ...baseProfile, bmi: 28 };
    const result = rankFoods(foods, profile);
    expect(result).toHaveLength(2);
    expect(result[0].food.id).toBe('2'); // lower calorie ranks first
  });
});

// ── Adaptive Weekly Meal Planning Tests ───────────────────────────────────────
describe('Adaptive Weekly Meal Planning', () => {
  it('computes Monday–Sunday week bounds accurately and triggers Monday reassessment on new week', () => {
    const bounds = getWeekBoundsMYT('2026-12-28'); // Monday
    expect(bounds.weekStartDate).toBe('2026-12-28');
    expect(bounds.weekEndDate).toBe('2027-01-03');
    expect(bounds.isMonday).toBe(true);

    const midWeek = getWeekBoundsMYT('2026-12-24'); // Thursday
    expect(midWeek.weekStartDate).toBe('2026-12-21');
    expect(midWeek.weekEndDate).toBe('2026-12-27');

    expect(isWeeklyReassessmentDue({ height: 170, weight: 72 }, '2026-12-28')).toBe(true);
    expect(isWeeklyReassessmentDue({ height: 170, weight: 72, lastAssessedWeek: '2026-12-21' }, '2026-12-28')).toBe(true);
    expect(isWeeklyReassessmentDue({ height: 170, weight: 72, lastAssessedWeek: '2026-12-28' }, '2026-12-28')).toBe(false);
  });

  it('evaluates age-appropriate BMI context without imposing restrictive crash diets', () => {
    const olderAdult = assessHealthProfile({ age: 68, height: 165, weight: 66, gender: 'female', goal: 'lose' });
    expect(olderAdult.ageGroup).toBe('older_adult');
    expect(olderAdult.ageAppropriateStatus).toBe('Optimal Older-Adult Range');
    expect(olderAdult.recommendedCalories).toBeGreaterThanOrEqual(1400);

    const youth = assessHealthProfile({ age: 17, height: 168, weight: 75, gender: 'male', goal: 'lose' });
    expect(youth.ageGroup).toBe('youth');
    expect(youth.recommendedCalories).toBeGreaterThanOrEqual(1400);
  });

  it('generates a 7-day meal plan strictly from Food Database items, excluding Avoid foods and avoiding consecutive repetition', () => {
    const profile = {
      age: 26,
      height: 170,
      weight: 78,
      bmi: 27.0,
      allergies: ['Fish'],
      medicalConditions: ['Hypertension'],
      dietaryPreferences: ['Halal'],
    };

    const plan = generateAdaptiveWeeklyMealPlan({
      healthProfile: profile,
      focus: 'heart-healthy',
      targetCalories: 1900,
      databaseFoods: DEFAULT_HEALTHY_FOODS,
      evaluateFn: evaluateFood,
    });

    expect(plan.days).toHaveLength(7);
    const dbNames = new Set(DEFAULT_HEALTHY_FOODS.map((f) => f.name));
    const fishNames = new Set(
      DEFAULT_HEALTHY_FOODS.filter((f) => (f.allergens || []).some((a) => a.toLowerCase() === 'fish')).map((f) => f.name)
    );

    plan.days.forEach((day, idx) => {
      for (const slot of ['Breakfast', 'Lunch', 'Dinner', 'Snack']) {
        const meal = day.meals[slot];
        expect(dbNames.has(meal.name)).toBe(true); // 100% from Food Database
        expect(fishNames.has(meal.name)).toBe(false); // Hard allergy excluded
        if (idx > 0) {
          expect(meal.name).not.toBe(plan.days[idx - 1].meals[slot].name); // Anti-repetition across consecutive days
        }
      }
    });

    const replacements = getSuitableReplacementFoods({
      mealType: 'Lunch',
      healthProfile: profile,
      databaseFoods: DEFAULT_HEALTHY_FOODS,
      excludeFoodName: plan.days[0].meals.Lunch.name,
      evaluateFn: evaluateFood,
    });
    expect(replacements.length).toBeGreaterThan(0);
    expect(replacements.every((r) => !fishNames.has(r.name))).toBe(true);

    const updated = replaceMealInPlan({
      currentPlan: plan,
      dayName: 'Monday',
      mealType: 'Lunch',
      replacementFood: replacements[0],
    });
    expect(updated.days[0].meals.Lunch.name).toBe(replacements[0].name);
  });
});
