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
export function swapSingleMeal({ currentPlan, dayName, mealType, healthProfile = {}, databaseFoods = [] }) {
  if (Array.isArray(databaseFoods) && databaseFoods.length > 0) {
    const candidates = getSuitableReplacementFoods({
      mealType,
      healthProfile,
      databaseFoods,
      excludeFoodName: currentPlan?.days?.find((d) => d.day === dayName)?.meals?.[mealType]?.name,
    });
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.random() * Math.min(4, candidates.length))];
      return replaceMealInPlan({ currentPlan, dayName, mealType, replacementFood: picked });
    }
  }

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

  return replaceMealInPlan({ currentPlan, dayName, mealType, replacementFood: picked });
}

/**
 * Normalize a verified Food Database document into a planner meal entry with groceries & evaluation.
 */
function normalizeDatabaseFoodForPlanner(f, evaluation) {
  const protein = parseFloat(f.macronutrients?.protein ?? f.protein ?? 0) || 0;
  const carbs = parseFloat(f.macronutrients?.carbs ?? f.carbs ?? 0) || 0;
  const fat = parseFloat(f.macronutrients?.fat ?? f.fat ?? 0) || 0;
  const calories = parseFloat(f.calories) || Math.round(protein * 4 + carbs * 4 + fat * 9) || 150;
  const cat = f.category || 'Malaysian Dish';
  const groceries = f.ingredients
    ? f.ingredients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
        .map((item) => ({
          category:
            cat === 'Beverages' || cat === 'Dairy'
              ? 'Minuman & Tenusu'
              : cat === 'Vegetables'
                ? 'Sayur-Sayuran & Ulam'
                : cat === 'Fruits'
                  ? 'Buah-Buahan Tempatan'
                  : cat === 'Protein'
                    ? 'Protein & Ikan/Ayam'
                    : 'Barangan Kering & Bahan Masakan',
          item,
        }))
    : [{ category: cat, item: f.name }];

  return {
    foodId: f.id,
    name: f.name,
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    sodium: parseFloat(f.sodium) || 120,
    sugar: parseFloat(f.sugar) || 0,
    category: cat,
    servings: f.servings || '1 serving',
    tags: f.dietaryTags || [],
    allergens: f.allergens || [],
    suitabilityScore: evaluation?.score ?? 85,
    suitabilityStatus: evaluation?.status ?? 'recommended',
    suitabilityReasons: evaluation?.reasons || [],
    groceries,
  };
}

/**
 * Determine which daily meal slots (Breakfast, Lunch, Dinner, Snack) a Food Database item fits naturally.
 */
function getEligibleSlotsForFood(f) {
  const cat = (f.category || '').toLowerCase();
  const name = (f.name || '').toLowerCase();
  const cals = parseFloat(f.calories) || 0;

  const slots = new Set();
  if (cat.includes('snack') || cat.includes('fruit') || cat.includes('beverage') || cat.includes('dairy')) {
    slots.add('Snack');
  }
  if (
    cat.includes('dairy') ||
    name.includes('telur') ||
    name.includes('bubur') ||
    name.includes('capati') ||
    name.includes('mee hoon') ||
    name.includes('ubi') ||
    name.includes('popia') ||
    name.includes('pisang') ||
    name.includes('soya') ||
    (cat.includes('carbohydrate') && cals <= 330)
  ) {
    slots.add('Breakfast');
  }
  if (cat.includes('protein') || cat.includes('carbohydrate') || cat.includes('vegetable')) {
    slots.add('Lunch');
    slots.add('Dinner');
  }
  if (slots.size === 0) {
    slots.add('Lunch');
    slots.add('Dinner');
  }
  return Array.from(slots);
}

/**
 * Return suitable replacement foods from the existing Food Database evaluated by the Rule-Based Engine.
 * Excludes all "avoid" foods, ranks "recommended" ahead of "caution", and aligns with mealType.
 */
export function getSuitableReplacementFoods({
  mealType = 'Lunch',
  healthProfile = {},
  databaseFoods = [],
  focus = 'balanced',
  excludeFoodName = '',
  evaluateFn = null,
}) {
  const verifiedFoods = (databaseFoods || []).filter((f) => f && f.verified !== false);
  if (verifiedFoods.length === 0) return [];

  const evaluated = verifiedFoods
    .map((f) => {
      const ev = evaluateFn ? evaluateFn(f, healthProfile) : null;
      const status = ev ? ev.status : isMealSafe(
        { allergens: f.allergens, tags: f.dietaryTags, carbs: f.macronutrients?.carbs ?? f.carbs, protein: f.macronutrients?.protein ?? f.protein, calories: f.calories },
        healthProfile.allergies || [],
        (healthProfile.medicalConditions || []).map((c) => c.toLowerCase()),
        (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase()),
        focus
      ) ? 'recommended' : 'avoid';

      if (status === 'avoid') return null;
      const norm = normalizeDatabaseFoodForPlanner(f, ev || { score: 85, status, reasons: [] });
      const eligibleSlots = getEligibleSlotsForFood(f);
      return { ...norm, eligibleSlots };
    })
    .filter(Boolean)
    .filter((item) => item.name !== excludeFoodName);

  // Prefer foods natural for this mealType; if too few, include other non-avoid database foods
  const slotMatched = evaluated.filter((item) => item.eligibleSlots.includes(mealType));
  const pool = slotMatched.length >= 2 ? slotMatched : evaluated;

  return pool.sort((a, b) => {
    if (a.suitabilityStatus !== b.suitabilityStatus) {
      return a.suitabilityStatus === 'recommended' ? -1 : 1;
    }
    return (b.suitabilityScore || 0) - (a.suitabilityScore || 0);
  });
}

/**
 * Replace a single meal inside `currentPlan` with a chosen `replacementFood` object and recompute stats & groceries.
 */
export function replaceMealInPlan({ currentPlan, dayName, mealType, replacementFood }) {
  if (!currentPlan?.days || !replacementFood) return currentPlan;

  const updatedDays = currentPlan.days.map((d) => {
    if (d.day !== dayName) return d;
    const newMeals = {
      ...d.meals,
      [mealType]: {
        foodId: replacementFood.foodId || replacementFood.id || null,
        name: replacementFood.name,
        calories: Math.round(replacementFood.calories || 0),
        protein: Math.round((replacementFood.protein ?? 0) * 10) / 10,
        carbs: Math.round((replacementFood.carbs ?? 0) * 10) / 10,
        fat: Math.round((replacementFood.fat ?? 0) * 10) / 10,
        category: replacementFood.category || 'Malaysian Dish',
        sodium: replacementFood.sodium ?? 180,
        suitabilityScore: replacementFood.suitabilityScore ?? 85,
        suitabilityStatus: replacementFood.suitabilityStatus ?? 'recommended',
        suitabilityReasons: replacementFood.suitabilityReasons || [],
        groceries: replacementFood.groceries || [],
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
      totals: {
        calories: Math.round(dayCals),
        protein: Math.round(dayP),
        carbs: Math.round(dayC),
        fat: Math.round(dayF),
        sodium: Math.round(dayNa),
      },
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

/**
 * Adaptive Weekly Meal Plan Generator (100% Food Database items + Rule-Based Evaluation + Anti-Repetition).
 * Only recommends verified foods from `databaseFoods`, excludes all "avoid" items, prioritizes "recommended"
 * items, prevents consecutive-day and same-day duplicates, and balances daily nutrition gently without
 * restrictive crash dieting.
 */
export function generateAdaptiveWeeklyMealPlan({
  healthProfile = {},
  focus = 'balanced',
  targetCalories = 2000,
  databaseFoods = [],
  evaluateFn = null,
}) {
  const verifiedFoods = (databaseFoods || []).filter((f) => f && f.verified !== false);
  if (verifiedFoods.length === 0) {
    // Fallback only if database is unexpectedly empty
    return generateAutomatedMealPlan({ healthProfile, focus, targetCalories, databaseFoods });
  }

  // Evaluate every Food Database item through the Rule-Based Recommendation Engine
  const evaluatedPool = verifiedFoods
    .map((f) => {
      const ev = evaluateFn ? evaluateFn(f, healthProfile) : null;
      if (ev && ev.status === 'avoid') return null;
      if (!ev) {
        const safe = isMealSafe(
          {
            allergens: f.allergens,
            tags: f.dietaryTags,
            carbs: f.macronutrients?.carbs ?? f.carbs,
            protein: f.macronutrients?.protein ?? f.protein,
            calories: f.calories,
          },
          healthProfile.allergies || [],
          (healthProfile.medicalConditions || []).map((c) => c.toLowerCase()),
          (healthProfile.dietaryPreferences || []).map((p) => p.toLowerCase()),
          focus
        );
        if (!safe) return null;
      }

      let focusBonus = 0;
      const tagsLower = (f.dietaryTags || []).map((t) => t.toLowerCase());
      const prot = parseFloat(f.macronutrients?.protein ?? f.protein ?? 0) || 0;
      const carbs = parseFloat(f.macronutrients?.carbs ?? f.carbs ?? 0) || 0;
      const sodium = parseFloat(f.sodium) || 0;
      const sugar = parseFloat(f.sugar) || 0;

      if (focus === 'high-protein' && prot >= 15) focusBonus += 12;
      if (focus === 'low-carb' && carbs <= 15) focusBonus += 12;
      if (focus === 'heart-healthy' && (sodium <= 180 || tagsLower.includes('heart-healthy'))) focusBonus += 12;
      if (focus === 'diabetic-friendly' && (sugar <= 5 || tagsLower.includes('high fiber'))) focusBonus += 12;

      const norm = normalizeDatabaseFoodForPlanner(f, ev);
      return {
        ...norm,
        rankScore: (norm.suitabilityScore || 80) + focusBonus,
        eligibleSlots: getEligibleSlotsForFood(f),
      };
    })
    .filter(Boolean);

  if (evaluatedPool.length === 0) {
    return generateAutomatedMealPlan({ healthProfile, focus, targetCalories, databaseFoods });
  }

  // Build slot pools strictly from the Food Database
  const slotPools = {};
  for (const slot of MEAL_TYPES) {
    const matched = evaluatedPool.filter((item) => item.eligibleSlots.includes(slot));
    const recommendedOnly = matched.filter((item) => item.suitabilityStatus === 'recommended');
    // Use recommended foods primarily; include caution foods if recommended pool has < 4 items for 7-day variety
    slotPools[slot] = recommendedOnly.length >= 4
      ? recommendedOnly
      : matched.length >= 2
        ? matched
        : evaluatedPool;
  }

  // Track weekly usage counts & previous day's meal per slot to prevent excessive repetition
  const usageCounts = new Map();
  const prevSlotFoodId = {};
  const safeTargetCalories = Math.max(1400, parseInt(targetCalories, 10) || 2000);
  const slotCalorieShares = { Breakfast: 0.25, Lunch: 0.35, Dinner: 0.30, Snack: 0.10 };
  const days = [];

  // Slight random tie-breaker so explicit regeneration offers fresh variety
  const jitterMap = new Map();
  evaluatedPool.forEach((it) => jitterMap.set(it.foodId || it.name, Math.random() * 4));

  DAYS_OF_WEEK.forEach((dayName) => {
    const meals = {};
    const usedToday = new Set();
    let dayCalories = 0;
    let dayProtein = 0;
    let dayCarbs = 0;
    let dayFat = 0;

    for (const slot of MEAL_TYPES) {
      const pool = slotPools[slot];
      const desiredSlotCal = safeTargetCalories * (slotCalorieShares[slot] || 0.25);

      // Filter out same-day duplicate and yesterday's same-slot dish when alternatives exist
      let candidates = pool.filter(
        (item) => !usedToday.has(item.foodId || item.name) && (item.foodId || item.name) !== prevSlotFoodId[slot]
      );
      if (candidates.length === 0) {
        candidates = pool.filter((item) => !usedToday.has(item.foodId || item.name));
      }
      if (candidates.length === 0) {
        candidates = pool;
      }

      // Rank by: 1) lowest weekly usage count (anti-repetition), 2) suitability status, 3) score + slot calorie closeness
      const sorted = [...candidates].sort((a, b) => {
        const keyA = a.foodId || a.name;
        const keyB = b.foodId || b.name;
        const countA = usageCounts.get(keyA) || 0;
        const countB = usageCounts.get(keyB) || 0;
        if (countA !== countB) return countA - countB;

        if (a.suitabilityStatus !== b.suitabilityStatus) {
          return a.suitabilityStatus === 'recommended' ? -1 : 1;
        }

        const calPenaltyA = Math.abs((a.calories || 200) - desiredSlotCal) * 0.03;
        const calPenaltyB = Math.abs((b.calories || 200) - desiredSlotCal) * 0.03;
        const effA = a.rankScore - calPenaltyA + (jitterMap.get(keyA) || 0);
        const effB = b.rankScore - calPenaltyB + (jitterMap.get(keyB) || 0);
        return effB - effA;
      });

      const chosen = sorted[0];
      const chosenKey = chosen.foodId || chosen.name;
      usageCounts.set(chosenKey, (usageCounts.get(chosenKey) || 0) + 1);
      prevSlotFoodId[slot] = chosenKey;
      usedToday.add(chosenKey);

      // Gentle portion multiplier (1x, 1.5x, or 2x whole/half servings) only when a light Food DB item needs balanced meal energy
      const rawRatio = chosen.calories > 0 ? desiredSlotCal / chosen.calories : 1;
      const portionScale = slot === 'Snack'
        ? Math.min(1.5, Math.max(1, Math.round(rawRatio * 2) / 2))
        : Math.min(2.0, Math.max(1, Math.round(rawRatio * 2) / 2));

      const scaledCalories = Math.round(chosen.calories * portionScale);
      const scaledProtein = Math.round(chosen.protein * portionScale * 10) / 10;
      const scaledCarbs = Math.round(chosen.carbs * portionScale * 10) / 10;
      const scaledFat = Math.round(chosen.fat * portionScale * 10) / 10;

      meals[slot] = {
        foodId: chosen.foodId,
        name: chosen.name,
        calories: scaledCalories,
        protein: scaledProtein,
        carbs: scaledCarbs,
        fat: scaledFat,
        sodium: Math.round((chosen.sodium || 120) * portionScale),
        category: chosen.category,
        servings: portionScale === 1 ? chosen.servings : `${portionScale}× (${chosen.servings})`,
        suitabilityScore: chosen.suitabilityScore,
        suitabilityStatus: chosen.suitabilityStatus,
        suitabilityReasons: chosen.suitabilityReasons,
        groceries: chosen.groceries || [],
      };

      dayCalories += scaledCalories;
      dayProtein += scaledProtein;
      dayCarbs += scaledCarbs;
      dayFat += scaledFat;
    }

    days.push({
      day: dayName,
      meals,
      totals: {
        calories: Math.round(dayCalories),
        protein: Math.round(dayProtein),
        carbs: Math.round(dayCarbs),
        fat: Math.round(dayFat),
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
    targetCalories: safeTargetCalories,
    sourceCatalogCount: verifiedFoods.length,
    strictDatabaseOnly: true,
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
