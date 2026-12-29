import { DEFAULT_HEALTHY_FOODS } from '../data/defaultFoods.js';

// Common Malaysian & everyday foods not yet in DEFAULT_HEALTHY_FOODS
const EXTRA_FOOD_PRESETS = [
  { keywords: ['roti canai', 'roti kosong'], name: 'Roti Canai (with Dhal)', calories: 300, protein: 7, carbs: 45, fat: 10, category: 'Flatbread' },
  { keywords: ['roti telur'], name: 'Roti Telur', calories: 380, protein: 13, carbs: 45, fat: 16, category: 'Flatbread' },
  { keywords: ['satay', 'sate ayam', 'sate daging', 'sate'], name: 'Sate (per stick)', calories: 45, protein: 4.5, carbs: 2.5, fat: 2, category: 'Grilled Skewer' },
  { keywords: ['teh tarik'], name: 'Teh Tarik', calories: 140, protein: 3, carbs: 24, fat: 3.5, category: 'Beverage' },
  { keywords: ['teh ais', 'iced milk tea'], name: 'Teh Ais', calories: 150, protein: 2.5, carbs: 26, fat: 3.5, category: 'Beverage' },
  { keywords: ['teh o ais', 'teh o'], name: 'Teh O', calories: 45, protein: 0, carbs: 11, fat: 0, category: 'Beverage' },
  { keywords: ['sirap bandung', 'bandung'], name: 'Sirap Bandung', calories: 170, protein: 2, carbs: 32, fat: 3.5, category: 'Beverage' },
  { keywords: ['air sirap', 'sirap'], name: 'Air Sirap', calories: 80, protein: 0, carbs: 20, fat: 0, category: 'Beverage' },
  { keywords: ['kopi o'], name: 'Kopi O', calories: 35, protein: 0, carbs: 8, fat: 0, category: 'Beverage' },
  { keywords: ['kopi susu', 'kopi tarik', 'kopi'], name: 'Kopi Susu', calories: 130, protein: 2.5, carbs: 21, fat: 3.5, category: 'Beverage' },
  { keywords: ['milo ais', 'milo'], name: 'Milo Ais', calories: 180, protein: 4, carbs: 28, fat: 5, category: 'Beverage' },
  { keywords: ['nasi kandar'], name: 'Nasi Kandar', calories: 680, protein: 28, carbs: 78, fat: 26, category: 'Rice Dish' },
  { keywords: ['nasi lemak'], name: 'Nasi Lemak', calories: 490, protein: 14, carbs: 62, fat: 20, category: 'Rice Dish' },
  { keywords: ['nasi goreng'], name: 'Nasi Goreng', calories: 520, protein: 16, carbs: 68, fat: 19, category: 'Rice Dish' },
  { keywords: ['mee goreng', 'mi goreng'], name: 'Mee Goreng', calories: 480, protein: 15, carbs: 64, fat: 18, category: 'Noodle Dish' },
  { keywords: ['char kuey teow', 'kuey teow'], name: 'Char Kuey Teow', calories: 550, protein: 18, carbs: 60, fat: 26, category: 'Noodle Dish' },
  { keywords: ['nasi ayam', 'chicken rice'], name: 'Nasi Ayam (Chicken Rice)', calories: 510, protein: 28, carbs: 58, fat: 18, category: 'Rice Dish' },
  { keywords: ['laksa'], name: 'Laksa', calories: 420, protein: 18, carbs: 52, fat: 14, category: 'Noodle Dish' },
  { keywords: ['ayam goreng', 'fried chicken'], name: 'Ayam Goreng', calories: 280, protein: 22, carbs: 8, fat: 17, category: 'Protein' },
  { keywords: ['telur rebus', 'boiled egg', 'telur', 'egg'], name: 'Telur (Egg)', calories: 78, protein: 6.5, carbs: 0.6, fat: 5.3, category: 'Protein' },
  { keywords: ['nasi putih', 'white rice', 'rice'], name: 'Nasi Putih (White Rice)', calories: 205, protein: 4.2, carbs: 45, fat: 0.4, category: 'Grain' },
  { keywords: ['banana', 'pisang'], name: 'Banana', calories: 105, protein: 1.3, carbs: 27, fat: 0.4, category: 'Fruit' },
  { keywords: ['oatmeal', 'oats'], name: 'Oatmeal', calories: 160, protein: 5.5, carbs: 27, fat: 3, category: 'Breakfast' },
  { keywords: ['iced latte', 'ice latte', 'caffe latte', 'latte'], name: 'Iced Latte', calories: 130, protein: 6, carbs: 14, fat: 5, category: 'Beverage' },
  { keywords: ['cappuccino'], name: 'Cappuccino', calories: 120, protein: 6, carbs: 12, fat: 4.5, category: 'Beverage' },
  { keywords: ['iced mocha', 'mocha'], name: 'Mocha', calories: 260, protein: 8, carbs: 36, fat: 9, category: 'Beverage' },
  { keywords: ['matcha latte', 'matcha'], name: 'Matcha Latte', calories: 190, protein: 6, carbs: 28, fat: 5, category: 'Beverage' },
  { keywords: ['bubble tea', 'boba', 'milk tea'], name: 'Milk Tea / Boba', calories: 320, protein: 3, carbs: 62, fat: 6, category: 'Beverage' },
  { keywords: ['black coffee', 'coffee', 'americano'], name: 'Black Coffee', calories: 5, protein: 0.3, carbs: 0, fat: 0, category: 'Beverage' },
  { keywords: ['burger', 'cheeseburger'], name: 'Burger', calories: 460, protein: 24, carbs: 38, fat: 23, category: 'Fast Food' },
  { keywords: ['pizza'], name: 'Pizza (1 slice)', calories: 285, protein: 12, carbs: 36, fat: 10, category: 'Fast Food' },
  { keywords: ['sandwich'], name: 'Sandwich', calories: 320, protein: 14, carbs: 38, fat: 12, category: 'Light Meal' },
];

function inferMealType(text) {
  const lower = text.toLowerCase();
  if (lower.includes('breakfast') || lower.includes('sarapan') || lower.includes('roti canai') || lower.includes('oatmeal')) return 'breakfast';
  if (lower.includes('dinner') || lower.includes('malam')) return 'dinner';
  if (lower.includes('snack') || lower.includes('kuih') || lower.includes('pisang')) return 'snack';
  return 'lunch';
}

/**
 * Local fallback parser for natural-language meal descriptions when the Gemini proxy is offline.
 * @param {string} text
 * @returns {Object}
 */
export function localParseDietaryLog(text) {
  const clean = (text || '').trim();
  const lower = clean.toLowerCase();

  // Build searchable catalog combining EXTRA_FOOD_PRESETS and DEFAULT_HEALTHY_FOODS
  const catalog = [
    ...EXTRA_FOOD_PRESETS,
    ...DEFAULT_HEALTHY_FOODS.map((f) => ({
      keywords: [f.name.toLowerCase()],
      name: f.name,
      calories: f.calories || 0,
      protein: f.protein || 0,
      carbs: f.carbs || 0,
      fat: f.fat || 0,
      category: f.category || 'Malaysian Dish',
    })),
  ];

  // Sort longer keywords first so "roti telur" matches before "telur"
  const matched = [];
  let remaining = lower;

  const sortedEntries = catalog.flatMap((item) =>
    item.keywords.map((kw) => ({ kw, item }))
  ).sort((a, b) => b.kw.length - a.kw.length);

  for (const { kw, item } of sortedEntries) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:(\\d+(?:\\.\\d+)?|half|setengah|a|an)\\s+(?:(?:batang|cucuk|gelas|cawan|biji|keping|pinggan|mangkuk|ketul|bungkus|ekor|potong|serving|servings|cup|cups|piece|pieces|bowl|plate)\\s+)?)?\\b${escaped}\\b`, 'i');
    const m = remaining.match(regex);
    if (m) {
      let qty = 1;
      if (m[1]) {
        const q = m[1].toLowerCase();
        qty = (q === 'half' || q === 'setengah') ? 0.5 : (q === 'a' || q === 'an' ? 1 : parseFloat(q) || 1);
      }
      matched.push({
        name: qty !== 1 ? `${qty}x ${item.name}` : item.name,
        calories: Math.round(item.calories * qty),
        protein: +(item.protein * qty).toFixed(1),
        carbs: +(item.carbs * qty).toFixed(1),
        fat: +(item.fat * qty).toFixed(1),
        category: item.category,
      });
      remaining = remaining.replace(m[0], ' ');
    }
  }

  if (matched.length === 0) {
    throw new Error('Could not match food items locally.');
  }

  const totalCalories = Math.round(matched.reduce((s, m) => s + m.calories, 0));
  const totalProtein = +matched.reduce((s, m) => s + m.protein, 0).toFixed(1);
  const totalCarbs = +matched.reduce((s, m) => s + m.carbs, 0).toFixed(1);
  const totalFat = +matched.reduce((s, m) => s + m.fat, 0).toFixed(1);

  return {
    foodName: matched.map((m) => m.name).join(' + '),
    foodCategory: matched[0].category,
    calories: totalCalories,
    protein: totalProtein,
    carbs: totalCarbs,
    fat: totalFat,
    servingSize: `${matched.length} item${matched.length > 1 ? 's' : ''}`,
    mealType: inferMealType(clean),
    ingredients: matched.map((m) => `${m.name} (${m.calories} kcal)`),
    explanation: `Estimated nutrition for ${matched.map((m) => m.name).join(' and ')} using FitBite's local Malaysian nutrition reference.`,
    actionSuggestion: totalCarbs > 55
      ? 'Pair this meal with extra protein or leafy greens and opt for less sugar in drinks next time.'
      : 'Balanced portion — stay hydrated and include fiber-rich vegetables in your next meal.',
  };
}
