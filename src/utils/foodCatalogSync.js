import { DEFAULT_HEALTHY_FOODS } from '../data/defaultFoods';

export const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);
export const FOOD_CATALOG_VERSION = '2026_v3_malaysian_only';

/**
 * Initializes and synchronizes the food catalog across local storage and state.
 * Guarantees that stale dummy items are purged and all 23 clinically verified foods are present.
 *
 * @param {Array} remoteFoods Optional remote records fetched from Firestore
 * @returns {Array} Unified list of valid foods
 */
export function syncAndGetFoodCatalog(remoteFoods = []) {
  const currentVersion = localStorage.getItem('fitbite_foods_version');
  let localList = [];

  // If catalog version changed or not set, force refresh to default catalog
  if (currentVersion !== FOOD_CATALOG_VERSION) {
    localList = DEFAULT_HEALTHY_FOODS;
    localStorage.setItem('fitbite_foods_cache', JSON.stringify(DEFAULT_HEALTHY_FOODS));
    localStorage.setItem('fitbite_foods_version', FOOD_CATALOG_VERSION);
  } else {
    const cached = localStorage.getItem('fitbite_foods_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localList = parsed.filter(f => f && !DUMMY_IDS.has(f.id));
        }
      } catch (e) {
        localList = [];
      }
    }

    // Fallback if local list is empty or had dummy foods
    if (localList.length < DEFAULT_HEALTHY_FOODS.length) {
      localList = DEFAULT_HEALTHY_FOODS;
      localStorage.setItem('fitbite_foods_cache', JSON.stringify(DEFAULT_HEALTHY_FOODS));
    }
  }

  // Create unified dictionary keyed by lowercase food name
  const foodMap = new Map();

  // 1. Populate baseline real healthy foods
  DEFAULT_HEALTHY_FOODS.forEach(f => {
    if (f?.name) foodMap.set(f.name.toLowerCase().trim(), f);
  });

  // 2. Overlay any locally added/edited foods
  localList.forEach(f => {
    if (f?.name && !DUMMY_IDS.has(f.id)) {
      foodMap.set(f.name.toLowerCase().trim(), { ...foodMap.get(f.name.toLowerCase().trim()), ...f });
    }
  });

  // 3. Overlay any remote foods from Firestore
  if (Array.isArray(remoteFoods)) {
    remoteFoods.forEach(f => {
      if (f?.name && !DUMMY_IDS.has(f.id)) {
        foodMap.set(f.name.toLowerCase().trim(), { ...foodMap.get(f.name.toLowerCase().trim()), ...f });
      }
    });
  }

  const merged = Array.from(foodMap.values());
  localStorage.setItem('fitbite_foods_cache', JSON.stringify(merged));
  return merged;
}

