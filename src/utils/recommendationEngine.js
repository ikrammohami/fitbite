/**
 * Recommendation Engine — pure rule-based logic.
 * NO Firebase calls here; this is a stateless utility.
 *
 * Given a food object and a healthProfile object, returns:
 *   { score: 0-100, status: 'recommended' | 'caution' | 'avoid', reasons: string[] }
 */

// BMI categories
export const BMI_CATEGORY = {
  UNDERWEIGHT: 'Underweight',
  NORMAL: 'Normal',
  OVERWEIGHT: 'Overweight',
  OBESE: 'Obese',
};

export function getBMICategory(bmi) {
  if (bmi < 18.5) return BMI_CATEGORY.UNDERWEIGHT;
  if (bmi < 25) return BMI_CATEGORY.NORMAL;
  if (bmi < 30) return BMI_CATEGORY.OVERWEIGHT;
  return BMI_CATEGORY.OBESE;
}

export function calculateBMI(weightKg, heightCm) {
  if (!weightKg || !heightCm || heightCm === 0) return 0;
  const heightM = heightCm / 100;
  return parseFloat((weightKg / (heightM * heightM)).toFixed(1));
}

/**
 * Age-appropriate, multi-factorial Health Profile Assessment.
 * Evaluates latest BMI in age context alongside medical conditions, food restrictions (allergies),
 * and dietary preferences—without imposing automatic crash/restrictive diets on weekly BMI shifts.
 */
export function assessHealthProfile(healthProfile = {}) {
  const weight = parseFloat(healthProfile.weight) || 0;
  const height = parseFloat(healthProfile.height) || 0;
  const age = parseInt(healthProfile.age, 10) || 25;
  const bmi = healthProfile.bmi || calculateBMI(weight, height);
  const standardCategory = getBMICategory(bmi);

  let ageGroup = 'adult';
  let ageAppropriateStatus = standardCategory;
  let bmiGuidance = 'Balanced whole-food nutrition tailored to your medical conditions and preferences.';

  if (age > 0 && age < 20) {
    ageGroup = 'youth';
    ageAppropriateStatus = `${standardCategory} (Youth / Growth Context)`;
    bmiGuidance = 'Under 20 years: adult BMI thresholds are interpreted gently alongside growth needs; restrictive calorie cuts are avoided.';
  } else if (age >= 65) {
    ageGroup = 'older_adult';
    if (bmi >= 22 && bmi <= 27) {
      ageAppropriateStatus = 'Optimal Older-Adult Range';
      bmiGuidance = 'Age 65+: a BMI of 22–27 kg/m² helps preserve lean muscle mass and bone strength; adequate protein is prioritized.';
    } else if (bmi < 22) {
      ageAppropriateStatus = 'Below Older-Adult Protective Range';
      bmiGuidance = 'Age 65+: nutrient-dense, protein-rich meals are emphasized to support muscle maintenance without restriction.';
    } else {
      ageAppropriateStatus = `${standardCategory} (Older-Adult Context)`;
      bmiGuidance = 'Age 65+: focus on gradual, nutrient-rich meal balance and adequate protein rather than restrictive dieting.';
    }
  } else {
    if (standardCategory === BMI_CATEGORY.OVERWEIGHT || standardCategory === BMI_CATEGORY.OBESE) {
      bmiGuidance = 'Focuses on sustainable, high-satiety protein and fiber-rich meals—never abrupt restrictive dieting from weekly weight shifts.';
    } else if (standardCategory === BMI_CATEGORY.UNDERWEIGHT) {
      bmiGuidance = 'Focuses on nourishing, energy- and protein-supportive meals across all four daily meal slots.';
    }
  }

  // Non-restrictive calorie target: do not force aggressive deficits solely from BMI changes
  const explicitGoal = healthProfile.goal || 'maintain';
  const safeGoal = age < 20 && (explicitGoal === 'lose' || explicitGoal === 'weight_loss')
    ? 'maintain'
    : explicitGoal;

  const metabolic = calculateCalorieTarget({
    weight,
    height,
    age,
    gender: healthProfile.gender || 'male',
    activityLevel: healthProfile.activityLevel || 'moderate',
    goal: safeGoal,
  });

  // Enforce a safe, non-restrictive daily floor (at least 1400 kcal unless user explicitly saved a custom clinical target >= 1200)
  const customTarget = parseInt(healthProfile.dailyCalorieTarget, 10);
  const recommendedCalories = customTarget >= 1200
    ? customTarget
    : Math.max(1400, metabolic.targetCalories || 2000);

  return {
    bmi,
    bmiCategory: standardCategory,
    ageGroup,
    ageAppropriateStatus,
    bmiGuidance,
    recommendedCalories,
    bmr: metabolic.bmr,
    tdee: metabolic.tdee,
    medicalConditions: healthProfile.medicalConditions || [],
    allergies: healthProfile.allergies || [],
    dietaryPreferences: healthProfile.dietaryPreferences || [],
  };
}

/**
 * Core evaluation function.
 * @param {Object} food - Food document from Firestore
 * @param {Object} healthProfile - Client's health profile from Firestore
 * @returns {{ score: number, status: string, reasons: string[], matchedRules: string[] }}
 */
export function evaluateFood(food, healthProfile) {
  let score = 100;
  const reasons = [];
  const matchedRules = [];
  let hardReject = false;

  const allergens = (food.allergens || []).map((a) => a.toLowerCase());
  const dietaryTags = (food.dietaryTags || []).map((t) => t.toLowerCase());
  const clientAllergens = (healthProfile.allergies || []).map((a) => a.toLowerCase());
  const conditions = (healthProfile.medicalConditions || []).map((c) => c.toLowerCase());
  const preferences = (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase());
  const bmi = healthProfile.bmi || calculateBMI(healthProfile.weight, healthProfile.height);

  // ─── RULE 1: Allergy Check (Hard Exclusion) ────────────────────────────────
  for (const allergen of clientAllergens) {
    if (allergens.includes(allergen)) {
      hardReject = true;
      reasons.push(`Contains ${allergen} — which you are allergic to.`);
      matchedRules.push('ALLERGY_EXCLUSION');
    }
  }

  if (hardReject) {
    return { score: 0, status: 'avoid', reasons, matchedRules };
  }

  // ─── RULE 2: Medical Condition Filters ─────────────────────────────────────
  if (conditions.includes('diabetes') || conditions.includes('type 2 diabetes')) {
    if (food.sugar > 15) {
      score -= 30;
      reasons.push(`High sugar content (${food.sugar}g) — not ideal for diabetes.`);
      matchedRules.push('DIABETES_SUGAR');
    }
    if (food.macronutrients?.carbs > 50) {
      score -= 20;
      reasons.push(`High carbohydrate content (${food.macronutrients.carbs}g) — monitor carb intake.`);
      matchedRules.push('DIABETES_CARBS');
    }
    if (food.sugar <= 10 && food.macronutrients?.carbs <= 30) {
      score += 10;
      reasons.push('Low sugar and carbs — good choice for managing blood sugar.');
      matchedRules.push('DIABETES_FRIENDLY');
    }
  }

  if (conditions.includes('hypertension') || conditions.includes('high blood pressure')) {
    if (food.sodium > 600) {
      score -= 35;
      reasons.push(`High sodium content (${food.sodium}mg) — may raise blood pressure.`);
      matchedRules.push('HYPERTENSION_SODIUM');
    } else if (food.sodium <= 200) {
      score += 10;
      reasons.push('Low sodium — suitable for blood pressure management.');
      matchedRules.push('HYPERTENSION_FRIENDLY');
    }
  }

  if (conditions.includes('celiac') || conditions.includes('celiac disease')) {
    if (allergens.includes('gluten') || allergens.includes('wheat')) {
      return {
        score: 0,
        status: 'avoid',
        reasons: ['Contains gluten/wheat — not safe for Celiac disease.'],
        matchedRules: ['CELIAC_EXCLUSION'],
      };
    } else {
      score += 5;
      matchedRules.push('CELIAC_SAFE');
    }
  }

  if (conditions.includes('high cholesterol') || conditions.includes('hypercholesterolemia')) {
    if (food.macronutrients?.fat > 20) {
      score -= 20;
      reasons.push(`High fat content (${food.macronutrients.fat}g) — watch cholesterol intake.`);
      matchedRules.push('CHOLESTEROL_FAT');
    }
  }

  // ─── RULE 3: Dietary Preference Alignment ──────────────────────────────────
  if (preferences.includes('vegan')) {
    if (!dietaryTags.includes('vegan')) {
      score -= 40;
      reasons.push('Not tagged as Vegan — may contain animal products.');
      matchedRules.push('VEGAN_MISMATCH');
    } else {
      score += 5;
      matchedRules.push('VEGAN_MATCH');
    }
  }

  if (preferences.includes('vegetarian')) {
    if (!dietaryTags.includes('vegetarian') && !dietaryTags.includes('vegan')) {
      score -= 30;
      reasons.push('Not tagged as Vegetarian.');
      matchedRules.push('VEGETARIAN_MISMATCH');
    } else {
      score += 5;
      matchedRules.push('VEGETARIAN_MATCH');
    }
  }

  if (preferences.includes('keto')) {
    if (food.macronutrients?.carbs > 10) {
      score -= 25;
      reasons.push(`Too many carbs (${food.macronutrients.carbs}g) for a ketogenic diet.`);
      matchedRules.push('KETO_CARBS');
    } else {
      score += 10;
      reasons.push('Low carb — fits your ketogenic diet.');
      matchedRules.push('KETO_MATCH');
    }
  }

  if (preferences.includes('halal')) {
    if (!dietaryTags.includes('halal')) {
      score -= 20;
      reasons.push('Not tagged as Halal — verify before consuming.');
      matchedRules.push('HALAL_UNVERIFIED');
    } else {
      score += 5;
      matchedRules.push('HALAL_MATCH');
    }
  }

  // ─── RULE 4: BMI-based Nutritional Scoring ────────────────────────────────
  const bmiCategory = getBMICategory(bmi);
  const calories = food.calories || 0;
  const protein = food.macronutrients?.protein || 0;

  if (bmiCategory === BMI_CATEGORY.OVERWEIGHT || bmiCategory === BMI_CATEGORY.OBESE) {
    if (calories > 500) {
      score -= 20;
      reasons.push(`High calorie food (${calories} kcal) — aim for lower calorie options.`);
      matchedRules.push('OVERWEIGHT_HIGH_CAL');
    }
    if (protein >= 15) {
      score += 10;
      reasons.push(`Good protein content (${protein}g) — helps with satiety.`);
      matchedRules.push('OVERWEIGHT_HIGH_PROTEIN');
    }
    if (dietaryTags.includes('high fiber') || dietaryTags.includes('high-fiber')) {
      score += 10;
      reasons.push('High fiber — supports weight management.');
      matchedRules.push('OVERWEIGHT_HIGH_FIBER');
    }
  }

  if (bmiCategory === BMI_CATEGORY.UNDERWEIGHT) {
    if (calories < 150) {
      score -= 10;
      reasons.push(`Low calorie food (${calories} kcal) — you need higher energy intake.`);
      matchedRules.push('UNDERWEIGHT_LOW_CAL');
    }
    if (calories >= 300 && protein >= 10) {
      score += 15;
      reasons.push('Calorie-dense and protein-rich — great for healthy weight gain.');
      matchedRules.push('UNDERWEIGHT_GAIN');
    }
  }

  // Clamp score between 0 and 100
  score = Math.max(0, Math.min(100, score));

  let status = 'recommended';
  if (score < 40) status = 'avoid';
  else if (score < 65) status = 'caution';

  if (reasons.length === 0 && status === 'recommended') {
    reasons.push('Fits your nutritional profile and preferences.');
  }

  return { score, status, reasons, matchedRules };
}

/**
 * Sort and filter a list of foods based on a client's health profile.
 * @param {Array} foods - Array of food documents
 * @param {Object} healthProfile - Client's health profile
 * @param {string} [filterStatus] - Optional filter: 'recommended' | 'caution' | 'avoid'
 * @returns {Array} Sorted array of { food, evaluation }
 */
export function rankFoods(foods, healthProfile, filterStatus = null) {
  const results = foods
    .filter((food) => food.verified)
    .map((food) => ({
      food,
      evaluation: evaluateFood(food, healthProfile),
    }))
    .filter((r) => !filterStatus || r.evaluation.status === filterStatus)
    .sort((a, b) => b.evaluation.score - a.evaluation.score);
  return results;
}

/**
 * Calculates BMR (Basal Metabolic Rate) and estimated Daily Calorie Target (TDEE).
 * Uses Mifflin-St Jeor formula with optional activity and goal adjustments.
 *
 * @param {Object} params
 * @param {number} params.weight - Weight in kg
 * @param {number} params.height - Height in cm
 * @param {number} params.age - Age in years
 * @param {string} [params.gender='male'] - 'male' | 'female' | 'other'
 * @param {string} [params.activityLevel='moderate'] - 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
 * @param {string} [params.goal='maintain'] - 'lose' | 'maintain' | 'gain'
 * @returns {{ bmr: number, tdee: number, targetCalories: number, breakdown: string }}
 */
export function calculateCalorieTarget({
  weight,
  height,
  age,
  gender = 'male',
  activityLevel = 'moderate',
  goal = 'maintain',
}) {
  const w = parseFloat(weight);
  const h = parseFloat(height);
  const a = parseInt(age, 10);

  if (!w || !h || !a || w <= 0 || h <= 0 || a <= 0) {
    return { bmr: 0, tdee: 0, targetCalories: 2000, breakdown: 'Standard default 2000 kcal target' };
  }

  // Mifflin-St Jeor Formula
  // Men: BMR = (10 × weight in kg) + (6.25 × height in cm) - (5 × age in years) + 5
  // Women: BMR = (10 × weight in kg) + (6.25 × height in cm) - (5 × age in years) - 161
  let bmr = 10 * w + 6.25 * h - 5 * a;
  if (gender === 'female') {
    bmr -= 161;
  } else if (gender === 'other') {
    bmr -= 78; // intermediate offset
  } else {
    bmr += 5;
  }
  bmr = Math.round(bmr);

  // Activity multipliers
  const activityMultipliers = {
    sedentary: 1.2,       // Desk job / little exercise
    light: 1.375,         // 1-3 workouts / week
    moderate: 1.55,       // 3-5 workouts / week
    active: 1.725,        // 6-7 hard workouts / week
    very_active: 1.9,     // Athlete / physically demanding job
  };

  const mult = activityMultipliers[activityLevel] || 1.55;
  const tdee = Math.round(bmr * mult);

  // Adjust for Goal
  let targetCalories = tdee;
  let breakdown = `TDEE (${tdee} kcal)`;
  if (goal === 'lose' || goal === 'weight_loss') {
    targetCalories = Math.max(1200, Math.round(tdee - 500)); // ~0.5kg/week healthy deficit
    breakdown = `Deficit for weight loss (-500 kcal from TDEE ${tdee} kcal)`;
  } else if (goal === 'gain' || goal === 'muscle_gain') {
    targetCalories = Math.round(tdee + 350); // lean surplus
    breakdown = `Surplus for muscle building (+350 kcal from TDEE ${tdee} kcal)`;
  } else {
    breakdown = `Maintenance based on TDEE (${tdee} kcal)`;
  }

  return {
    bmr,
    tdee,
    targetCalories,
    breakdown,
  };
}
