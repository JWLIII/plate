// Shared data types. Every stored row has id, updated_at (ms) and deleted.

export type RefType = 'usda' | 'off' | 'custom' | 'recipe';

/** Nutrients per 100 g. sugar/addedSugar/fiber/solubleFiber are null when unknown. */
export interface Per100 {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number | null;
  addedSugar: number | null;
  fiber?: number | null;
  solubleFiber?: number | null;
  /** Recipes only: what their ingredients couldn't report (items without fiber; fiber g per 100 g with no soluble split). */
  fiberGaps?: { items: number; solubleUnknown: number };
}

/** A household measure, e.g. "1 tbsp" = 14.2 g. unit is normalised (tbsp, cup, piece, ...). */
export interface Portion {
  label: string;
  amount: number;
  unit: string;
  grams: number;
}

export interface BaseRow {
  id: string;
  updated_at: number;
  deleted?: boolean;
  synced_at?: number;
}

/** Cached USDA food (shared). */
export interface UsdaRow extends BaseRow {
  fdc_id: number;
  name: string;
  data_type: string; // Foundation, SR Legacy, Branded, Survey (FNDDS)
  brand: string;
  gtin: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number | null;
  added_sugar: number | null;
  is_sugar: boolean;
  fiber?: number | null;
  soluble_fiber?: number | null;
  portions: Portion[];
  serving_g: number | null;
  serving_label: string;
  /** Label check: 1 = someone confirmed it matches the package, 2 = corrected from the package. */
  checked?: number | null;
  serving_qty?: number | null;
  serving_unit?: string;
}

/** Packaged product from Open Food Facts (shared, kept separate for ODbL). */
export interface OffRow extends BaseRow {
  barcode: string;
  name: string;
  brand: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number | null;
  added_sugar: number | null;
  is_sugar: boolean;
  fiber?: number | null;
  soluble_fiber?: number | null;
  serving_g: number | null;
  serving_label: string;
  serving_kcal: number | null;
  /** Label check: 1 = someone confirmed it matches the package, 2 = corrected from the package. */
  checked?: number | null;
  serving_qty?: number | null;
  serving_unit?: string;
  source: string;
  attribution: string;
  portions: Portion[];
}

/** Food typed in by hand, or a label entered for an unknown barcode (shared). */
export interface CustomRow extends BaseRow {
  name: string;
  brand: string;
  barcode: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number | null;
  added_sugar: number | null;
  is_sugar: boolean;
  fiber?: number | null;
  soluble_fiber?: number | null;
  serving_g: number | null;
  serving_label: string;
  /** The serving as printed, e.g. 2 + "tbsp". Older rows have only serving_g. */
  serving_qty?: number | null;
  serving_unit?: string;
  /** 0 when the label gave no weight for a volume or piece serving, so serving_g is a stand-in. */
  weight_known?: number | null;
  portions: Portion[];
}

export interface ProfileRow extends BaseRow {
  name: string;
  sort: number;
}

export interface MealDef {
  id: string;
  name: string;
}

export interface PortionChoice {
  kind: 'servings' | 'fraction';
  value: number;
}

export interface SettingsRow extends BaseRow {
  profile_id: string;
  calorie_max: number;
  protein_pct: number;
  carbs_pct: number;
  fat_pct: number;
  meals: MealDef[];
  recipe_portions: Record<string, PortionChoice>;
}

export interface AmountRow extends BaseRow {
  profile_id: string;
  ref_type: RefType;
  ref_id: string;
  label: string;
  grams: number;
  sort: number;
}

export interface FavoriteRow extends BaseRow {
  profile_id: string;
  ref_type: RefType;
  ref_id: string;
}

/** Volume or piece weight answered once and remembered (shared). unit: 'ml' or 'piece'. */
export interface DensityRow extends BaseRow {
  ref_type: RefType;
  ref_id: string;
  unit: 'ml' | 'piece';
  grams: number; // grams per 1 ml, or per piece
}

export interface RecipeRow extends BaseRow {
  name: string;
  servings: number;
  notes: string;
  source_file: string;
  status: 'ready' | 'needs_answers';
  /** Interview state while status is needs_answers (see interview.ts). */
  draft: unknown | null;
}

export interface IngredientRow extends BaseRow {
  recipe_id: string;
  ref_type: RefType;
  ref_id: string;
  name: string;
  grams: number | null; // null = weigh on first log
  original_text: string;
  answers: Record<string, string>;
  flags: string[]; // scan_later, weigh_on_log
  sort: number;
}

export interface TemplateItem {
  ref_type: RefType;
  ref_id: string;
  name: string;
  grams: number | null;
  servings: number | null;
  amount_label: string;
}

export interface TemplateRow extends BaseRow {
  profile_id: string;
  meal: string;
  name: string;
  items: TemplateItem[];
}

export interface LogRow extends BaseRow {
  profile_id: string;
  date: string; // YYYY-MM-DD
  meal: string;
  ref_type: RefType;
  ref_id: string;
  name: string;
  grams: number | null;
  servings: number | null; // recipes
  amount_label: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number | null;
  added_sugar: number | null;
  natural_sugar: number | null;
  /** null = unknown. Rows logged before fiber tracking have neither field. */
  fiber?: number | null;
  soluble_fiber?: number | null;
  fiber_unknown_items?: number | null;
  soluble_unknown_g?: number | null;
  sort: number;
}

export interface Tables {
  profiles: ProfileRow[];
  settings: SettingsRow[];
  usda: UsdaRow[];
  off: OffRow[];
  custom: CustomRow[];
  amounts: AmountRow[];
  recipes: RecipeRow[];
  ingredients: IngredientRow[];
  templates: TemplateRow[];
  log: LogRow[];
  favorites: FavoriteRow[];
  densities: DensityRow[];
}

export type TableName = keyof Tables;

/** Fields stored as JSON text in the Sheet. */
export const JSON_FIELDS: Partial<Record<TableName, string[]>> = {
  usda: ['portions'],
  off: ['portions'],
  custom: ['portions'],
  settings: ['meals', 'recipe_portions'],
  recipes: ['draft'],
  ingredients: ['answers', 'flags'],
  templates: ['items']
};

/** Fields that must be numbers (Sheets may hand them back as text). null stays null. */
export const NUMBER_FIELDS = new Set([
  'updated_at', 'synced_at', 'fdc_id', 'kcal', 'protein', 'fat', 'carbs', 'sugar', 'added_sugar',
  'natural_sugar', 'fiber', 'soluble_fiber', 'fiber_unknown_items', 'soluble_unknown_g', 'serving_g', 'checked', 'serving_qty', 'weight_known', 'serving_kcal', 'sort', 'calorie_max', 'protein_pct', 'carbs_pct',
  'fat_pct', 'grams', 'servings'
]);

/** A resolved food, whatever its source. */
export interface Food {
  type: RefType;
  id: string;
  name: string;
  brand: string;
  per100: Per100;
  portions: Portion[];
  servingG: number | null;
  servingLabel: string;
  /** False when the weight of a serving isn't known (label gave only cups, mL or pieces). */
  weightKnown: boolean;
  dataType: string;
  barcode: string;
}

/** Nutrients for an amount actually eaten. added/natural are null when unknown. */
export interface Nutr {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  sugar: number;
  added: number;
  natural: number;
  /** Sugar grams from items whose added/natural split is unknown. */
  unknownSugar: number;
  unknownItems: number;
  /** Dietary fiber from items that report it, and how many items don't. */
  fiber: number;
  unknownFiberItems: number;
  /** Soluble fiber, plus fiber grams whose soluble share is unknown. */
  soluble: number;
  unknownSolubleFiber: number;
}
