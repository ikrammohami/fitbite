/**
 * Automated 7-Day Malaysian Meal Plan Generator
 * Focuses exclusively on Malaysian dishes, Malaysian drinks, and Malaysian groceries.
 * Matches client's Health Profile (calorie target, allergens, medical conditions, preferences)
 */

export const PLAN_FOCUS_OPTIONS = [
  { id: 'balanced', label: 'Balanced Wellness', desc: 'Even macronutrient distribution for general energy and vitality' },
  { id: 'high-protein', label: 'High Protein / Fitness', desc: 'Enhanced protein intake for muscle building and recovery' },
  { id: 'low-carb', label: 'Low Carb / Keto Friendly', desc: 'Focus on healthy fats and lean proteins with reduced carbs' },
  { id: 'heart-healthy', label: 'Heart Healthy (Low Sodium)', desc: 'Low sodium, heart-protecting omega-3s, and abundant fiber' },
  { id: 'diabetic-friendly', label: 'Diabetic Friendly (Low GI)', desc: 'Complex carbs and low glycemic index foods to steady blood sugar' },
];

export const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

// Curated library of 100% Malaysian dishes, drinks, and their grocery ingredients
// Exported so other modules (e.g. MealPlannerPage) can do macro lookups by food name
export const MEAL_DATABASE = {
  Breakfast: [
    {
      name: 'Nasi Lemak Beras Perang (Telur Rebus & Timun) + Teh O Kosong',
      calories: 340,
      protein: 14,
      carbs: 46,
      fat: 10,
      category: 'Sarapan Malaysia',
      tags: ['halal', 'gluten-free', 'high fiber', 'diabetic-friendly'],
      allergens: ['eggs'],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Beras Perang Tempatan' },
        { category: 'Protein & Ikan/Ayam', item: 'Telur Ayam Kampung' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Timun Batang' },
        { category: 'Rempah, Herba & Perasa', item: 'Daun Pandan & Halia' },
        { category: 'Minuman & Tenusu', item: 'Uncang Teh Cameron (Teh O Kosong)' },
      ],
    },
    {
      name: 'Telur Separuh Masak (2 biji) dengan Roti Bakar Gandum Penuh + Kopi O Kosong',
      calories: 285,
      protein: 17,
      carbs: 26,
      fat: 12,
      category: 'Sarapan Kopitiam',
      tags: ['vegetarian', 'high protein', 'halal'],
      allergens: ['eggs', 'gluten'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Telur Ayam Kampung' },
        { category: 'Barangan Kering & Beras', item: 'Roti Gandum Penuh (Wholemeal)' },
        { category: 'Minuman & Tenusu', item: 'Serbuk Kopi O Kampung' },
      ],
    },
    {
      name: 'Bubur Ayam Halia (Kurang Garam) + Teh O Limau Kosong',
      calories: 255,
      protein: 18,
      carbs: 36,
      fat: 4,
      category: 'Sarapan Berkuah',
      tags: ['halal', 'gluten-free', 'low sodium', 'heart healthy'],
      allergens: [],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Beras Wangi / Beras Putih' },
        { category: 'Protein & Ikan/Ayam', item: 'Dada Ayam Tanpa Kulit' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Lobak Merah & Daun Bawang' },
        { category: 'Rempah, Herba & Perasa', item: 'Halia Segar & Lada Sulah' },
        { category: 'Minuman & Tenusu', item: 'Uncang Teh & Limau Nipis' },
      ],
    },
    {
      name: 'Capati Gandum Penuh & Kuah Dhal Sayur + Air Kacang Soya Tanpa Gula',
      calories: 350,
      protein: 18,
      carbs: 48,
      fat: 9,
      category: 'Sarapan Mamak Sihat',
      tags: ['vegan', 'vegetarian', 'halal', 'high fiber', 'diabetic-friendly'],
      allergens: ['gluten', 'wheat', 'soy'],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Tepung Atta Gandum Penuh & Kacang Dhal' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Lobak Merah & Terung' },
        { category: 'Rempah, Herba & Perasa', item: 'Serbuk Kunyit, Biji Sawi & Daun Kari' },
        { category: 'Minuman & Tenusu', item: 'Air Kacang Soya Tanpa Gula' },
      ],
    },
    {
      name: 'Telur Dadar Bayam & Cendawan Tempatan + Kopi O Kosong',
      calories: 240,
      protein: 16,
      carbs: 5,
      fat: 17,
      category: 'Sarapan Rendah Karbohidrat',
      tags: ['keto', 'low carb', 'gluten-free', 'halal', 'vegetarian'],
      allergens: ['eggs'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Telur Ayam Kampung' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Bayam Hijau & Cendawan Tiram' },
        { category: 'Minuman & Tenusu', item: 'Serbuk Kopi O Kampung' },
      ],
    },
    {
      name: 'Tosai Kosong dengan Chutney Kelapa & Sambal Tomato + Teh O Kosong',
      calories: 270,
      protein: 9,
      carbs: 46,
      fat: 5,
      category: 'Sarapan India Malaysia',
      tags: ['vegan', 'vegetarian', 'gluten-free', 'halal', 'low sodium'],
      allergens: [],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Beras & Kacang Urad Dal (Adunan Tosai)' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Tomato & Cili Merah' },
        { category: 'Rempah, Herba & Perasa', item: 'Daun Kari & Biji Sawi' },
        { category: 'Minuman & Tenusu', item: 'Uncang Teh Cameron (Teh O Kosong)' },
      ],
    },
    {
      name: 'Sup Tauhu & Telur Rebus (2 biji) + Teh Tarik Kurang Manis',
      calories: 310,
      protein: 23,
      carbs: 18,
      fat: 14,
      category: 'Sarapan Tinggi Protein',
      tags: ['high protein', 'halal', 'vegetarian', 'gluten-free'],
      allergens: ['eggs', 'soy', 'dairy'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Telur Ayam & Tauhu Lembut' },
        { category: 'Minuman & Tenusu', item: 'Teh Hitam & Susu Segar Rendah Lemak' },
      ],
    },
  ],

  Lunch: [
    {
      name: 'Ayam Percik Bakar (Tanpa Kulit) dengan Nasi Beras Perang & Sayur Sawi',
      calories: 480,
      protein: 36,
      carbs: 52,
      fat: 11,
      category: 'Hidangan Tengah Hari Malaysia',
      tags: ['halal', 'gluten-free', 'high protein', 'low sodium', 'diabetic-friendly'],
      allergens: [],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Dada / Paha Ayam Tanpa Kulit' },
        { category: 'Barangan Kering & Beras', item: 'Beras Perang Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Sayur Sawi Hijau' },
        { category: 'Rempah, Herba & Perasa', item: 'Serai, Kunyit Hidup, Halia & Asam Keping' },
      ],
    },
    {
      name: 'Nasi Kerabu Ulam dengan Ikan Kembung Bakar + Air Barli Suam',
      calories: 495,
      protein: 31,
      carbs: 58,
      fat: 12,
      category: 'Hidangan Pantai Timur',
      tags: ['halal', 'gluten-free', 'high fiber', 'heart healthy'],
      allergens: ['fish', 'gluten'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ikan Kembung Segar' },
        { category: 'Barangan Kering & Beras', item: 'Beras & Biji Barli Mutiara' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Kacang Panjang, Taugeh & Kubis' },
        { category: 'Rempah, Herba & Perasa', item: 'Bunga Telang, Bunga Kantan & Daun Kesum' },
      ],
    },
    {
      name: 'Mee Hoon Sup Ayam Kampung & Sayur Sawi + Teh O Kosong',
      calories: 380,
      protein: 28,
      carbs: 48,
      fat: 7,
      category: 'Mi & Sup Malaysia',
      tags: ['halal', 'gluten-free', 'high protein', 'low sodium'],
      allergens: [],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ayam Kampung Tanpa Kulit' },
        { category: 'Barangan Kering & Beras', item: 'Bihun Beras' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Sawi Jepun, Taugeh & Daun Sup' },
        { category: 'Rempah, Herba & Perasa', item: 'Sup Bunjut, Halia & Bawang Putih' },
      ],
    },
    {
      name: 'Ikan Kembung Bakar Air Asam dengan Ulam Raja, Timun & Sayur Bayam',
      calories: 360,
      protein: 29,
      carbs: 16,
      fat: 18,
      category: 'Lauk Kampung Rendah Karbo',
      tags: ['keto', 'low carb', 'gluten-free', 'heart healthy', 'halal'],
      allergens: ['fish'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ikan Kembung Segar' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Ulam Raja, Timun & Bayam Hijau' },
        { category: 'Rempah, Herba & Perasa', item: 'Asam Jawa, Cili Padi, Tomato & Limau Nipis' },
      ],
    },
    {
      name: 'Tauhu & Tempe Bakar Berempah dengan Nasi Beras Perang & Kangkung Tumis Air',
      calories: 440,
      protein: 24,
      carbs: 56,
      fat: 12,
      category: 'Hidangan Berasaskan Tumbuhan',
      tags: ['vegan', 'vegetarian', 'gluten-free', 'halal', 'high fiber', 'diabetic-friendly'],
      allergens: ['soy'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Tauhu Keras & Tempe Segar' },
        { category: 'Barangan Kering & Beras', item: 'Beras Perang Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Kangkung Segar' },
        { category: 'Rempah, Herba & Perasa', item: 'Kunyit, Ketumbar & Bawang Putih' },
      ],
    },
    {
      name: 'Yong Tau Foo Sup Jernih (Tauhu, Sawi, Terung & Isi Ikan)',
      calories: 390,
      protein: 27,
      carbs: 38,
      fat: 11,
      category: 'Sup Sihat Malaysia',
      tags: ['halal', 'high protein', 'gluten-free', 'low sodium'],
      allergens: ['fish', 'soy'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Tauhu Sumbat Isi Ikan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Sawi, Terung, Kacang Bendi & Kangkung' },
        { category: 'Rempah, Herba & Perasa', item: 'Ikan Bilis (untuk stok sup) & Bawang Putih' },
      ],
    },
    {
      name: 'Nasi Putih Kukus (1 cawan) dengan Sup Ayam Kampung & Ulam Timun',
      calories: 430,
      protein: 30,
      carbs: 48,
      fat: 10,
      category: 'Hidangan Klasik Malaysia',
      tags: ['halal', 'gluten-free', 'high protein'],
      allergens: [],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ayam Kampung Tanpa Kulit' },
        { category: 'Barangan Kering & Beras', item: 'Beras Putih Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Lobak Merah, Timun & Daun Sup' },
        { category: 'Rempah, Herba & Perasa', item: 'Sup Bunjut & Bawang Merah' },
      ],
    },
  ],

  Dinner: [
    {
      name: 'Ikan Siakap Stim Limau & Halia dengan Nasi Beras Perang & Sawi Tumis',
      calories: 470,
      protein: 35,
      carbs: 50,
      fat: 11,
      category: 'Makan Malam Kukus',
      tags: ['gluten-free', 'heart healthy', 'halal', 'high protein', 'low sodium'],
      allergens: ['fish'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ikan Siakap Segar' },
        { category: 'Barangan Kering & Beras', item: 'Beras Perang Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Sawi Jepun & Daun Ketumbar' },
        { category: 'Rempah, Herba & Perasa', item: 'Halia, Serai, Limau Nipis & Cili Merah' },
      ],
    },
    {
      name: 'Daging Masak Black Pepper (Kurang Minyak) dengan Kacang Bendi & Ulam',
      calories: 380,
      protein: 32,
      carbs: 18,
      fat: 18,
      category: 'Makan Malam Rendah Karbo',
      tags: ['keto', 'high protein', 'gluten-free', 'low carb', 'halal'],
      allergens: ['soy'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Daging Batang Pinang Tanpa Lemak' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Kacang Bendi, Bawang Holland & Timun' },
        { category: 'Rempah, Herba & Perasa', item: 'Lada Hitam Kasar, Halia & Kicap Kurang Garam' },
      ],
    },
    {
      name: 'Sup Sayur Campur dengan Ayam Panggang Kunyit & Ubi Keledek Rebus',
      calories: 450,
      protein: 33,
      carbs: 46,
      fat: 12,
      category: 'Makan Malam Seimbang',
      tags: ['gluten-free', 'halal', 'high protein', 'diabetic-friendly'],
      allergens: [],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Dada Ayam Tanpa Kulit' },
        { category: 'Barangan Kering & Beras', item: 'Ubi Keledek Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Bayam, Lobak Merah & Bunga Kubis' },
        { category: 'Rempah, Herba & Perasa', item: 'Serbuk Kunyit & Bawang Putih' },
      ],
    },
    {
      name: 'Asam Pedas Ikan Tenggiri (Kurang Minyak) dengan Bendi & Nasi Beras Perang',
      calories: 465,
      protein: 31,
      carbs: 52,
      fat: 13,
      category: 'Masakan Tradisional',
      tags: ['heart healthy', 'halal', 'gluten-free'],
      allergens: ['fish'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Ikan Tenggiri Segar' },
        { category: 'Barangan Kering & Beras', item: 'Beras Perang Tempatan' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Kacang Bendi & Tomato' },
        { category: 'Rempah, Herba & Perasa', item: 'Asam Jawa, Daun Kesum, Bunga Kantan & Serai' },
      ],
    },
    {
      name: 'Kari Dalca Sayur-Sayuran dengan Capati Gandum Penuh (1 keping)',
      calories: 410,
      protein: 16,
      carbs: 62,
      fat: 9,
      category: 'Makan Malam Vegetarian',
      tags: ['vegan', 'vegetarian', 'high fiber', 'halal', 'diabetic-friendly'],
      allergens: ['gluten', 'wheat'],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Kacang Dhal & Tepung Atta' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Terung, Kacang Panjang & Lobak Merah' },
        { category: 'Rempah, Herba & Perasa', item: 'Rempah Kari, Daun Kari & Bawang Merah' },
      ],
    },
    {
      name: 'Udang Bakar Kunyit & Serai dengan Sayur Kangkung Tumis Air',
      calories: 320,
      protein: 30,
      carbs: 14,
      fat: 14,
      category: 'Makanan Laut Rendah Karbo',
      tags: ['keto', 'low carb', 'gluten-free', 'halal', 'high protein'],
      allergens: ['shellfish'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Udang Segar' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Kangkung & Timun' },
        { category: 'Rempah, Herba & Perasa', item: 'Serai, Kunyit & Bawang Putih' },
      ],
    },
  ],

  Snack: [
    {
      name: 'Kacang Kuda Rebus Berempah (1 cawan) + Teh O Kosong',
      calories: 170,
      protein: 9,
      carbs: 28,
      fat: 2.6,
      category: 'Snek & Minuman',
      tags: ['vegan', 'vegetarian', 'gluten-free', 'halal', 'high fiber'],
      allergens: [],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Kacang Kuda Kering' },
        { category: 'Rempah, Herba & Perasa', item: 'Daun Kari & Biji Sawi' },
        { category: 'Minuman & Tenusu', item: 'Uncang Teh Cameron (Teh O Kosong)' },
      ],
    },
    {
      name: 'Betik Segar (1 potong besar) + Air Kelapa Muda Segar',
      calories: 108,
      protein: 2.5,
      carbs: 24,
      fat: 0.7,
      category: 'Buah & Minuman Tempatan',
      tags: ['vegan', 'vegetarian', 'gluten-free', 'halal', 'heart healthy', 'low sodium'],
      allergens: [],
      groceries: [
        { category: 'Buah-Buahan Tempatan', item: 'Buah Betik Segar' },
        { category: 'Minuman & Tenusu', item: 'Air Kelapa Muda Segar' },
      ],
    },
    {
      name: 'Popia Basah Sayur (2 ketul) + Air Barli Suam',
      calories: 215,
      protein: 6.5,
      carbs: 38,
      fat: 3.8,
      category: 'Kuih & Minuman Malaysia',
      tags: ['vegan', 'vegetarian', 'halal', 'low fat'],
      allergens: ['gluten', 'wheat'],
      groceries: [
        { category: 'Barangan Kering & Beras', item: 'Kulit Popia Segar & Biji Barli' },
        { category: 'Sayur-Sayuran & Ulam', item: 'Sengkuang, Lobak Merah & Taugeh' },
      ],
    },
    {
      name: 'Jambu Batu Segar (Tanpa Asam Boi) + Air Kacang Soya Tanpa Gula',
      calories: 153,
      protein: 10.6,
      carbs: 18,
      fat: 5,
      category: 'Buah & Protein Soya',
      tags: ['vegan', 'vegetarian', 'gluten-free', 'halal', 'high fiber', 'diabetic-friendly'],
      allergens: ['soy'],
      groceries: [
        { category: 'Buah-Buahan Tempatan', item: 'Buah Jambu Batu Segar' },
        { category: 'Minuman & Tenusu', item: 'Air Kacang Soya Tanpa Gula' },
      ],
    },
    {
      name: 'Telur Rebus Kampung (1 biji) + Kopi O Kosong',
      calories: 83,
      protein: 6.5,
      carbs: 1,
      fat: 5.5,
      category: 'Snek Rendah Karbo',
      tags: ['keto', 'low carb', 'gluten-free', 'halal', 'vegetarian'],
      allergens: ['eggs'],
      groceries: [
        { category: 'Protein & Ikan/Ayam', item: 'Telur Ayam Kampung' },
        { category: 'Minuman & Tenusu', item: 'Serbuk Kopi O Kampung' },
      ],
    },
    {
      name: 'Pisang Nipah Rebus (2 biji) + Teh Tarik Kurang Manis',
      calories: 240,
      protein: 5.8,
      carbs: 49,
      fat: 2.9,
      category: 'Minum Petang Malaysia',
      tags: ['vegetarian', 'halal', 'gluten-free', 'heart healthy'],
      allergens: ['dairy'],
      groceries: [
        { category: 'Buah-Buahan Tempatan', item: 'Pisang Nipah / Pisang Awak' },
        { category: 'Rempah, Herba & Perasa', item: 'Daun Pandan' },
        { category: 'Minuman & Tenusu', item: 'Teh Hitam & Susu Segar Rendah Lemak' },
      ],
    },
  ],
};

/**
 * Filter meal pool according to client's allergies, medical conditions, and dietary focus
 */
function isMealSafe(meal, clientAllergens, conditions, dietaryPrefs, focus = 'balanced') {
  // Check allergens
  const mealAllergens = (meal.allergens || []).map((a) => a.toLowerCase());
  for (const allergen of clientAllergens) {
    if (mealAllergens.includes(allergen.toLowerCase())) {
      return false;
    }
  }

  // Check strict dietary preferences
  const mealTags = (meal.tags || []).map((t) => t.toLowerCase());
  if (dietaryPrefs.includes('vegan') && !mealTags.includes('vegan')) return false;
  if (dietaryPrefs.includes('vegetarian') && !mealTags.includes('vegetarian') && !mealTags.includes('vegan')) return false;
  if (dietaryPrefs.includes('halal') && !mealTags.includes('halal') && !mealTags.includes('vegan') && !mealTags.includes('vegetarian')) return false;
  if (dietaryPrefs.includes('keto') && !mealTags.includes('keto') && !mealTags.includes('low carb')) return false;

  // Medical conditions
  if (conditions.includes('celiac') && mealAllergens.includes('gluten')) return false;

  // Focus matching preference
  if (focus === 'low-carb' && (meal.carbs || 0) > 35) return false;
  if (focus === 'high-protein' && meal.protein < 12 && meal.calories > 200) return false;
  if (focus === 'heart-healthy' && mealTags.includes('keto')) return false;

  return true;
}

/**
 * Build grouped Malaysian grocery checklist from an array of planned days.
 */
function buildGroceryListFromDays(days) {
  const groceryItemsMap = new Map();

  for (const dayObj of days) {
    for (const meal of Object.values(dayObj.meals || {})) {
      if (Array.isArray(meal.groceries) && meal.groceries.length > 0) {
        for (const g of meal.groceries) {
          const cat = g.category || 'Barangan Dapur Malaysia';
          if (!groceryItemsMap.has(cat)) groceryItemsMap.set(cat, new Set());
          groceryItemsMap.get(cat).add(g.item);
        }
      } else if (meal.name) {
        const cat = meal.category || 'Hidangan & Bahan';
        if (!groceryItemsMap.has(cat)) groceryItemsMap.set(cat, new Set());
        groceryItemsMap.get(cat).add(meal.name);
      }
    }
  }

  const groceryList = [];
  for (const [category, itemsSet] of groceryItemsMap.entries()) {
    groceryList.push({
      category,
      items: Array.from(itemsSet),
    });
  }
  return groceryList;
}

/**
 * Generate a complete 7-day Malaysian meal plan
 */
export function generateAutomatedMealPlan({
  healthProfile = {},
  focus = 'balanced',
  targetCalories = 2000,
  databaseFoods = [],
}) {
  const allergens = healthProfile.allergies || [];
  const conditions = (healthProfile.medicalConditions || []).map((c) => c.toLowerCase());
  const prefs = (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase());

  // Convert and categorize external database foods if provided
  const dbPool = { Breakfast: [], Lunch: [], Dinner: [], Snack: [] };
  if (Array.isArray(databaseFoods) && databaseFoods.length > 0) {
    databaseFoods.forEach((f) => {
      const p = f.macronutrients?.protein ?? f.protein ?? 0;
      const c = f.macronutrients?.carbs ?? f.carbs ?? 0;
      const fat = f.macronutrients?.fat ?? f.fat ?? 0;
      const item = {
        name: f.name,
        calories: f.calories || Math.round(p * 4 + c * 4 + fat * 9) || 150,
        protein: p,
        carbs: c,
        fat: fat,
        category: f.category || 'Katalog Malaysia',
        tags: f.dietaryTags || [],
        allergens: f.allergens || [],
        groceries: f.ingredients
          ? f.ingredients.split(',').slice(0, 3).map((ing) => ({
              category: f.category === 'Beverages' ? 'Minuman & Tenusu' : 'Bahan Masakan Malaysia',
              item: ing.trim(),
            }))
          : [],
        isDatabaseFood: true,
      };

      const catLower = (f.category || '').toLowerCase();
      if (catLower.includes('snack') || catLower.includes('fruit') || catLower.includes('beverage')) {
        dbPool.Snack.push(item);
      } else if (catLower.includes('dairy') || (catLower.includes('protein') && item.calories < 300)) {
        dbPool.Breakfast.push(item);
        dbPool.Snack.push(item);
      } else if (catLower.includes('protein') || catLower.includes('carbohydrate') || catLower.includes('vegetable')) {
        dbPool.Lunch.push(item);
        dbPool.Dinner.push(item);
      } else {
        dbPool.Lunch.push(item);
      }
    });
  }

  // Filter available meals per type
  const safePool = {};
  for (const type of MEAL_TYPES) {
    const defaultList = MEAL_DATABASE[type] || [];
    const combined = [...dbPool[type], ...defaultList];
    const filtered = combined.filter((m) => isMealSafe(m, allergens, conditions, prefs, focus));
    safePool[type] = filtered.length > 0 ? filtered : (combined.length > 0 ? combined : defaultList);
  }

  const days = [];

  // Randomize start offset each time generate is called so it creates a distinct variety
  const randomShift = Math.floor(Math.random() * 10);

  DAYS_OF_WEEK.forEach((dayName, dayIdx) => {
    const meals = {};
    let dayCalories = 0;
    let dayProtein = 0;
    let dayCarbs = 0;
    let dayFat = 0;

    for (const type of MEAL_TYPES) {
      const pool = safePool[type];
      const meal = pool[(dayIdx + randomShift + (type === 'Lunch' ? 1 : type === 'Dinner' ? 2 : type === 'Snack' ? 3 : 0)) % pool.length];

      const sodium = meal.sodium ?? (meal.tags?.includes('low sodium') ? 220 : 480);
      meals[type] = {
        name: meal.name,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        sodium,
        category: meal.category,
        groceries: meal.groceries || [],
      };

      dayCalories += meal.calories;
      dayProtein += meal.protein;
      dayCarbs += meal.carbs;
      dayFat += meal.fat;
    }

    // Scale day's portions to match targetCalories (clamped 0.6x–2.0x)
    if (targetCalories > 0 && dayCalories > 0) {
      const scale = Math.min(2.0, Math.max(0.6, targetCalories / dayCalories));
      if (Math.abs(scale - 1) >= 0.05) {
        dayCalories = 0;
        dayProtein = 0;
        dayCarbs = 0;
        dayFat = 0;
        for (const type of MEAL_TYPES) {
          const m = meals[type];
          m.calories = Math.round(m.calories * scale);
          m.protein = Math.round(m.protein * scale * 10) / 10;
          m.carbs = Math.round(m.carbs * scale * 10) / 10;
          m.fat = Math.round(m.fat * scale * 10) / 10;
          dayCalories += m.calories;
          dayProtein += m.protein;
          dayCarbs += m.carbs;
          dayFat += m.fat;
        }
        dayProtein = Math.round(dayProtein);
        dayCarbs = Math.round(dayCarbs);
        dayFat = Math.round(dayFat);
      }
    }

    days.push({
      day: dayName,
      meals,
      totals: {
        calories: dayCalories,
        protein: dayProtein,
        carbs: dayCarbs,
        fat: dayFat,
        sodium: Object.values(meals).reduce((s, m) => s + (m.sodium || 0), 0),
      },
    });
  });

  const totalCal = days.reduce((acc, d) => acc + d.totals.calories, 0);
  const totalProt = days.reduce((acc, d) => acc + d.totals.protein, 0);
  const totalCarb = days.reduce((acc, d) => acc + d.totals.carbs, 0);
  const totalFat = days.reduce((acc, d) => acc + d.totals.fat, 0);

  return {
    id: `plan_${Date.now()}`,
    createdAt: new Date().toISOString(),
    focus,
    targetCalories,
    days,
    weeklyStats: {
      avgCalories: Math.round(totalCal / 7),
      avgProtein: Math.round(totalProt / 7),
      avgCarbs: Math.round(totalCarb / 7),
      avgFat: Math.round(totalFat / 7),
    },
    groceryList: buildGroceryListFromDays(days),
  };
}

/**
 * Re-rolls a single meal in an existing plan with another valid Malaysian alternative.
 */
export function swapSingleMeal({ currentPlan, dayName, mealType, healthProfile = {} }) {
  if (!currentPlan?.days) return currentPlan;

  const allergens = healthProfile.allergies || [];
  const conditions = (healthProfile.medicalConditions || []).map((c) => c.toLowerCase());
  const prefs = (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase());

  const pool = (MEAL_DATABASE[mealType] || []).filter((m) => isMealSafe(m, allergens, conditions, prefs));
  if (pool.length === 0) return currentPlan;

  const targetDay = currentPlan.days.find((d) => d.day === dayName);
  if (!targetDay) return currentPlan;

  const currentMealName = targetDay.meals[mealType]?.name;
  const alternatives = pool.filter((m) => m.name !== currentMealName);
  const picked = alternatives.length > 0
    ? alternatives[Math.floor(Math.random() * alternatives.length)]
    : pool[0];

  const updatedDays = currentPlan.days.map((d) => {
    if (d.day !== dayName) return d;
    const newMeals = {
      ...d.meals,
      [mealType]: {
        name: picked.name,
        calories: picked.calories,
        protein: picked.protein,
        carbs: picked.carbs,
        fat: picked.fat,
        category: picked.category,
        sodium: picked.sodium ?? (picked.tags?.includes('low sodium') ? 220 : 480),
        groceries: picked.groceries || [],
      },
    };

    let dayCals = 0;
    let dayP = 0;
    let dayC = 0;
    let dayF = 0;
    let dayNa = 0;
    Object.values(newMeals).forEach((m) => {
      dayCals += m.calories || 0;
      dayP += m.protein || 0;
      dayC += m.carbs || 0;
      dayF += m.fat || 0;
      dayNa += m.sodium || 0;
    });

    return {
      ...d,
      meals: newMeals,
      totals: { calories: dayCals, protein: dayP, carbs: dayC, fat: dayF, sodium: dayNa },
    };
  });

  const totalCal = updatedDays.reduce((acc, d) => acc + d.totals.calories, 0);
  const totalProt = updatedDays.reduce((acc, d) => acc + d.totals.protein, 0);
  const totalCarb = updatedDays.reduce((acc, d) => acc + d.totals.carbs, 0);
  const totalFat = updatedDays.reduce((acc, d) => acc + d.totals.fat, 0);

  return {
    ...currentPlan,
    days: updatedDays,
    weeklyStats: {
      avgCalories: Math.round(totalCal / 7),
      avgProtein: Math.round(totalProt / 7),
      avgCarbs: Math.round(totalCarb / 7),
      avgFat: Math.round(totalFat / 7),
    },
    groceryList: buildGroceryListFromDays(updatedDays),
  };
}
