// Starter data: two profiles, their default settings, the USDA foods used by the three starter
// recipes (SR Legacy, per 100 g), a classic homemade pesto, and the three salmon recipes.
// All seed rows use an old fixed timestamp so any later edit (on either phone) always wins.
import type {
  IngredientRow, Portion, ProfileRow, RecipeRow, SettingsRow, Tables, UsdaRow
} from './types';

export const SEED_TS = Date.UTC(2026, 0, 1);

export const DEFAULT_MEALS = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snacks', name: 'Snacks' }
];

export const profiles: ProfileRow[] = [
  { id: 'p1', updated_at: SEED_TS, name: 'Person 1', sort: 1 },
  { id: 'p2', updated_at: SEED_TS, name: 'Person 2', sort: 2 }
];

export const settings: SettingsRow[] = profiles.map((p) => ({
  id: p.id,
  updated_at: SEED_TS,
  profile_id: p.id,
  calorie_max: 2000,
  protein_pct: 30,
  carbs_pct: 40,
  fat_pct: 30,
  meals: DEFAULT_MEALS,
  recipe_portions: {}
}));

const P = (label: string, amount: number, unit: string, grams: number): Portion => ({ label, amount, unit, grams });

type F = [fdc: number, name: string, kcal: number, protein: number, fat: number, carbs: number, sugar: number | null, portions: Portion[], isSugar?: boolean];

// Values: USDA FoodData Central, SR Legacy, per 100 g. To re-check against the live API once it answers again.
const FOODS: F[] = [
  [175168, 'Fish, salmon, Atlantic, farmed, raw', 208, 20.42, 13.42, 0, 0, [P('3 oz', 3, 'oz', 85), P('0.5 fillet', 0.5, 'fillet', 198)]],
  [172234, 'Mustard, prepared, yellow', 60, 3.74, 3.34, 5.83, 0.92, [P('1 tsp', 1, 'tsp', 5), P('1 tbsp', 1, 'tbsp', 15)]],
  [167747, 'Lemon juice, raw', 22, 0.35, 0.24, 6.9, 2.52, [P('1 tbsp', 1, 'tbsp', 15.25), P('1 tsp', 1, 'tsp', 5.08), P('juice of 1 lemon', 1, 'piece', 48)]],
  [173468, 'Salt, table', 0, 0, 0, 0, 0, [P('1 tsp', 1, 'tsp', 6)]],
  [170931, 'Spices, pepper, black', 251, 10.39, 3.26, 63.95, 0.64, [P('1 tsp, ground', 1, 'tsp', 2.3)]],
  [168833, 'Sugars, brown', 380, 0.12, 0, 98.09, 97.02, [P('1 cup packed', 1, 'cup', 220), P('1 tsp packed', 1, 'tsp', 4.6)], true],
  [173410, 'Butter, salted', 717, 0.85, 81.11, 0.06, 0.06, [P('1 tbsp', 1, 'tbsp', 14.2), P('1 pat', 1, 'piece', 5)]],
  [174928, 'Bread crumbs, dry, grated, plain', 395, 13.35, 5.3, 71.98, 6.2, [P('1 cup', 1, 'cup', 108)]],
  [171329, 'Spices, paprika', 282, 14.14, 12.89, 53.99, 10.34, [P('1 tsp', 1, 'tsp', 2.3)]],
  [171325, 'Spices, garlic powder', 331, 16.55, 0.73, 72.73, 2.43, [P('1 tsp', 1, 'tsp', 3.1)]],
  [170932, 'Spices, pepper, red or cayenne', 318, 12.01, 17.27, 56.63, 10.34, [P('1 tsp', 1, 'tsp', 1.8)]],
  [173573, 'Oil, avocado', 884, 0, 100, 0, 0, [P('1 tbsp', 1, 'tbsp', 14)]],
  [170000, 'Onions, raw', 40, 1.1, 0.1, 9.34, 4.24, [P('1 medium', 1, 'medium', 110), P('1 cup, chopped', 1, 'cup', 160)]],
  [168567, 'Tomatoes, sun-dried, packed in oil, drained', 213, 5.06, 14.08, 23.33, null, [P('1 cup', 1, 'cup', 110), P('1 piece', 1, 'piece', 3)]],
  [168462, 'Spinach, raw', 23, 2.86, 0.39, 3.63, 0.42, [P('1 cup', 1, 'cup', 30)]],
  [172175, 'Cheese, blue', 353, 21.4, 28.74, 2.34, 0.5, [P('1 cup, crumbled', 1, 'cup', 135), P('1 oz', 1, 'oz', 28.35)]],
  [172232, 'Basil, fresh', 23, 3.15, 0.64, 2.65, 0.3, [P('2 tbsp, chopped', 2, 'tbsp', 5.3), P('1 cup leaves', 1, 'cup', 24)]],
  [171413, 'Oil, olive, salad or cooking', 884, 0, 100, 0, 0, [P('1 tbsp', 1, 'tbsp', 13.5), P('1 cup', 1, 'cup', 216)]],
  [170591, 'Nuts, pine nuts, dried', 673, 13.69, 68.37, 13.08, 3.59, [P('1 tbsp', 1, 'tbsp', 8.6), P('1 cup', 1, 'cup', 135)]],
  [171247, 'Cheese, parmesan, grated', 420, 28.42, 27.84, 13.91, 0.07, [P('1 tbsp', 1, 'tbsp', 5), P('1 cup', 1, 'cup', 100)]],
  [169230, 'Garlic, raw', 149, 6.36, 0.5, 33.06, 1, [P('1 clove', 1, 'clove', 3), P('1 tsp', 1, 'tsp', 2.8)]]
];

// Dietary fiber (g per 100 g, SR Legacy 1079). SR Legacy doesn't report soluble fiber for these foods,
// so it stays unknown (null) unless the food has no fiber at all.
const FIBER: Record<number, number> = {
  175168: 0, 172234: 4, 167747: 0.3, 173468: 0, 170931: 25.3, 168833: 0, 173410: 0, 174928: 4.5,
  171329: 34.9, 171325: 9, 170932: 27.2, 173573: 0, 170000: 1.7, 168567: 5.8, 168462: 2.2, 172175: 0,
  172232: 1.6, 171413: 0, 170591: 3.7, 171247: 0, 169230: 2.1
};

export const usda: UsdaRow[] = FOODS.map(([fdc, name, kcal, protein, fat, carbs, sugar, portions, isSugar]) => ({
  id: String(fdc),
  updated_at: SEED_TS,
  fdc_id: fdc,
  name,
  data_type: 'SR Legacy',
  brand: '',
  gtin: '',
  kcal, protein, fat, carbs, sugar,
  added_sugar: isSugar ? sugar : 0,
  is_sugar: !!isSugar,
  fiber: FIBER[fdc] ?? null,
  soluble_fiber: FIBER[fdc] === 0 ? 0 : null,
  portions,
  serving_g: null,
  serving_label: ''
}));

type I = [ref: string, name: string, grams: number | null, original: string, flags?: string[], answers?: Record<string, string>];

function recipe(id: string, name: string, servings: number, notes: string, items: I[], status: RecipeRow['status'] = 'ready', draft: unknown = null) {
  const r: RecipeRow = { id, updated_at: SEED_TS, name, servings, notes, source_file: 'starter', status, draft };
  const ings: IngredientRow[] = items.map(([ref, iname, grams, original, flags = [], answers = {}], i) => {
    const [ref_type, ref_id] = ref.split(':') as [IngredientRow['ref_type'], string];
    return {
      id: `${id}-i${i + 1}`, updated_at: SEED_TS, recipe_id: id, ref_type, ref_id, name: iname, grams,
      original_text: original, answers, flags, sort: i + 1
    };
  });
  return { r, ings };
}

const LB = 453.59237, OZ = 28.349523125;
const SALMON = 1.5 * LB; // 680.4 g

// Classic pesto: makes about 1 cup = 16 Tbsp; ~257 g, so 1 Tbsp ≈ 16 g.
const pesto = recipe('r-pesto', 'Classic basil pesto', 16,
  'Homemade classic pesto. 1 serving = 1 Tbsp. Used by Dijon Pesto Salmon.', [
    ['usda:172232', 'Fresh basil', 48, '2 cups packed basil leaves'],
    ['usda:171413', 'Olive oil', 108, '½ cup olive oil'],
    ['usda:170591', 'Pine nuts', 45, '⅓ cup pine nuts'],
    ['usda:171247', 'Parmesan, grated', 50, '½ cup grated Parmesan'],
    ['usda:169230', 'Garlic', 6, '2 cloves garlic']
  ]);
export const PESTO_GRAMS = 48 + 108 + 45 + 50 + 6;

const dijon = recipe('r-dijon-pesto', 'Dijon Pesto Salmon', 4,
  'Bluehouse Salmon (land-raised farmed Atlantic).', [
    ['usda:175168', 'Bluehouse Salmon', SALMON, '1½ lb salmon fillets'],
    ['recipe:r-pesto', 'Basil pesto (homemade)', (PESTO_GRAMS * 3) / 16, '3 Tbsp basil pesto', [], { homemade: 'Homemade (classic pesto)' }],
    ['usda:172234', 'Dijon mustard', 30, '2 Tbsp Dijon mustard', ['scan_later']],
    ['usda:167747', 'Lemon juice', 5.08, '1 tsp lemon juice'],
    ['usda:173468', 'Pink or kosher salt', 3, '½ tsp pink or kosher salt'],
    ['usda:170931', 'Black pepper', 0.575, '¼ tsp pepper']
  ]);

// Best Baked Salmon still has one open question (the optional lemon), so it starts in "Needs answers".
const bestItems: I[] = [
  ['usda:175168', 'Bluehouse Salmon', SALMON, '1½ lb salmon'],
  ['usda:168833', 'Brown sugar', 27.5, '2 Tbsp brown sugar'],
  ['usda:173410', 'Butter, melted', 28.4, '2 Tbsp melted butter'],
  ['usda:174928', 'Panko breadcrumbs', 15, '¼ cup panko breadcrumbs', ['scan_later']],
  ['usda:172234', 'Dijon mustard', 30, '2 Tbsp Dijon mustard', ['scan_later']],
  ['usda:171329', 'Smoked paprika', 1.15, '½ tsp smoked paprika'],
  ['usda:171325', 'Garlic powder', 1.55, '½ tsp garlic powder'],
  ['usda:170932', 'Cayenne', 0.45, '¼ tsp cayenne'],
  ['usda:173468', 'Kosher salt', 4.5, 'about 1¼ tsp kosher salt'],
  ['usda:170931', 'Black pepper', 0.575, 'black pepper']
];
const best = recipe('r-best-baked', 'Best Baked Salmon', 4, 'Bluehouse Salmon (land-raised farmed Atlantic).', bestItems,
  'needs_answers', {
    version: 1,
    name: 'Best Baked Salmon',
    servings: 4,
    source_file: 'starter',
    lines: [
      ...bestItems.map(([ref, name, grams, original, flags = []], i) => ({
        key: `l${i + 1}`, original, amount: null, amountMax: null, unit: null, packageGrams: null, food: name,
        alternatives: [], optional: false, include: true, packaged: flags.includes('scan_later'),
        ref: { type: ref.split(':')[0], id: ref.split(':')[1], name }, grams, flags, questions: [], answers: {}
      })),
      {
        key: 'l11', original: 'Optional: zest and juice of 1 lemon', amount: 1, amountMax: null, unit: 'piece', packageGrams: null,
        food: 'lemon juice', alternatives: [], optional: true, include: null, packaged: false,
        ref: { type: 'usda', id: '167747', name: 'Lemon (zest and juice)' }, grams: 48, flags: [], answers: {},
        questions: [{ id: 'optional', kind: 'choice', text: 'Include the optional lemon (zest and juice of 1 lemon)?',
          options: [{ label: 'Yes', set: { include: true } }, { label: 'No', set: { include: false } }] }]
      }
    ]
  });

const sundried = recipe('r-sundried', 'Sun-dried Tomato Mediterranean Salmon', 4,
  'Bluehouse Salmon (land-raised farmed Atlantic). Weigh the drained tomatoes the first time you log this.', [
    ['usda:175168', 'Bluehouse Salmon', SALMON, '1½ lb salmon fillet'],
    ['usda:173573', 'Avocado oil', 28, '2 Tbsp avocado oil total (1 Tbsp on the salmon, 1 Tbsp to sauté)', [], { used_twice: '2 Tbsp' }],
    ['usda:170000', 'Red onion', 55, '½ red onion'],
    ['usda:168567', 'Sun-dried tomatoes, oil-packed, drained', null, '1 jar (8.5 oz) sun-dried tomatoes, oil-packed, drained', ['weigh_on_log', 'scan_later']],
    ['usda:168462', 'Baby spinach', 5 * OZ, '5 oz baby spinach'],
    ['usda:172175', 'Blue cheese crumbles', 4 * OZ, '4 oz blue cheese crumbles'],
    ['usda:173468', 'Sea salt', 6, '1 tsp sea salt'],
    ['usda:171325', 'Garlic powder', 3.1, '1 tsp garlic powder']
  ]);

export const recipes: RecipeRow[] = [pesto.r, dijon.r, best.r, sundried.r];
export const ingredients: IngredientRow[] = [
  ...pesto.ings, ...dijon.ings, ...sundried.ings,
  // Best Baked's ingredients are written when its last question is answered.
];
export const bestBakedIngredientsForTests = best.ings;

export function seedTables(): Tables {
  return {
    profiles, settings, usda, off: [], custom: [], amounts: [], recipes, ingredients,
    templates: [], log: [], favorites: [], densities: []
  };
}
