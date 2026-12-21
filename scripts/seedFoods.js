/**
 * Seed Script — populates Firestore with sample verified food records.
 * Run once: node scripts/seedFoods.js
 * Requires your Firebase service account credentials.
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';

// Load your Firebase Admin service account key
// Download it from: Firebase Console → Project Settings → Service Accounts
const serviceAccount = JSON.parse(readFileSync('./scripts/serviceAccountKey.json', 'utf8'));

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const foods = [
  {
    name: 'Grilled Chicken Breast',
    calories: 165,
    macronutrients: { protein: 31, carbs: 0, fat: 3.6 },
    sodium: 74,
    sugar: 0,
    allergens: [],
    dietaryTags: ['halal', 'high protein', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Brown Rice (1 cup cooked)',
    calories: 216,
    macronutrients: { protein: 5, carbs: 45, fat: 1.8 },
    sodium: 10,
    sugar: 0.7,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Avocado (half)',
    calories: 160,
    macronutrients: { protein: 2, carbs: 9, fat: 14.7 },
    sodium: 7,
    sugar: 0.7,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'keto', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Whole Milk (1 cup)',
    calories: 149,
    macronutrients: { protein: 8, carbs: 12, fat: 8 },
    sodium: 105,
    sugar: 12,
    allergens: ['dairy'],
    dietaryTags: ['vegetarian', 'halal'],
    verified: true,
  },
  {
    name: 'Almond Butter (2 tbsp)',
    calories: 196,
    macronutrients: { protein: 7, carbs: 6, fat: 18 },
    sodium: 72,
    sugar: 1.7,
    allergens: ['nuts'],
    dietaryTags: ['vegan', 'vegetarian', 'keto', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Salmon Fillet (100g)',
    calories: 208,
    macronutrients: { protein: 20, carbs: 0, fat: 13 },
    sodium: 59,
    sugar: 0,
    allergens: ['fish'],
    dietaryTags: ['keto', 'halal', 'gluten-free', 'high protein'],
    verified: true,
  },
  {
    name: 'Spinach Salad (2 cups)',
    calories: 14,
    macronutrients: { protein: 1.7, carbs: 2.2, fat: 0.2 },
    sodium: 47,
    sugar: 0.4,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'keto', 'halal', 'gluten-free', 'high fiber'],
    verified: true,
  },
  {
    name: 'Greek Yogurt (150g)',
    calories: 100,
    macronutrients: { protein: 17, carbs: 6, fat: 0.7 },
    sodium: 65,
    sugar: 5,
    allergens: ['dairy'],
    dietaryTags: ['vegetarian', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Oatmeal (1 cup cooked)',
    calories: 154,
    macronutrients: { protein: 5.5, carbs: 28, fat: 2.6 },
    sodium: 115,
    sugar: 0.6,
    allergens: ['gluten'],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'high fiber'],
    verified: true,
  },
  {
    name: 'Boiled Eggs (2 large)',
    calories: 155,
    macronutrients: { protein: 13, carbs: 1.1, fat: 10.6 },
    sodium: 124,
    sugar: 1.1,
    allergens: ['eggs'],
    dietaryTags: ['vegetarian', 'keto', 'halal', 'gluten-free', 'high protein'],
    verified: true,
  },
  {
    name: 'Banana (medium)',
    calories: 105,
    macronutrients: { protein: 1.3, carbs: 27, fat: 0.4 },
    sodium: 1,
    sugar: 14,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Sweet Potato (baked, 150g)',
    calories: 130,
    macronutrients: { protein: 3, carbs: 30, fat: 0.1 },
    sodium: 41,
    sugar: 6.5,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free', 'high fiber'],
    verified: true,
  },
  {
    name: 'Lentil Soup (1 bowl)',
    calories: 230,
    macronutrients: { protein: 18, carbs: 39, fat: 0.8 },
    sodium: 390,
    sugar: 3.6,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free', 'high fiber', 'high protein'],
    verified: true,
  },
  {
    name: 'Tofu (100g, firm)',
    calories: 76,
    macronutrients: { protein: 8, carbs: 1.9, fat: 4.2 },
    sodium: 7,
    sugar: 0.5,
    allergens: ['soy'],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Whole Wheat Bread (2 slices)',
    calories: 140,
    macronutrients: { protein: 6, carbs: 26, fat: 2 },
    sodium: 280,
    sugar: 3,
    allergens: ['gluten', 'wheat'],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'high fiber'],
    verified: true,
  },
  {
    name: 'Tuna (canned in water, 100g)',
    calories: 109,
    macronutrients: { protein: 25, carbs: 0, fat: 0.5 },
    sodium: 320,
    sugar: 0,
    allergens: ['fish'],
    dietaryTags: ['keto', 'halal', 'gluten-free', 'high protein'],
    verified: true,
  },
  {
    name: 'Apple (medium)',
    calories: 95,
    macronutrients: { protein: 0.5, carbs: 25, fat: 0.3 },
    sodium: 2,
    sugar: 19,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Cottage Cheese (100g)',
    calories: 98,
    macronutrients: { protein: 11, carbs: 3.4, fat: 4.3 },
    sodium: 364,
    sugar: 2.7,
    allergens: ['dairy'],
    dietaryTags: ['vegetarian', 'gluten-free', 'high protein'],
    verified: true,
  },
  {
    name: 'Blueberries (1 cup)',
    calories: 84,
    macronutrients: { protein: 1.1, carbs: 21, fat: 0.5 },
    sodium: 1,
    sugar: 15,
    allergens: [],
    dietaryTags: ['vegan', 'vegetarian', 'halal', 'gluten-free'],
    verified: true,
  },
  {
    name: 'Beef Steak (100g, lean)',
    calories: 250,
    macronutrients: { protein: 26, carbs: 0, fat: 16 },
    sodium: 60,
    sugar: 0,
    allergens: [],
    dietaryTags: ['keto', 'halal', 'gluten-free', 'high protein'],
    verified: true,
  },
];

async function seed() {
  const batch = db.batch();
  const now = Timestamp.now();
  for (const food of foods) {
    const ref = db.collection('foods').doc();
    batch.set(ref, { ...food, createdBy: 'seed-script', createdAt: now });
  }
  await batch.commit();
  console.log(`✅ Seeded ${foods.length} food records successfully.`);
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
