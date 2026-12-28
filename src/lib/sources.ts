// Turning USDA FoodData Central and Open Food Facts responses into our rows.
import { isSugarFood, resolveAddedSugar } from './nutrition';
import { portionsFromUsda } from './units';
import type { OffRow, Portion, UsdaRow } from './types';

/**
 * FDC nutrient ids. Energy is reported as 1008 (kcal) in SR Legacy and Branded foods, but many
 * Foundation foods only carry the Atwater energy values 2047 / 2048. Total sugar is 2000 in
 * SR Legacy / Branded and 1063 ("Sugars, Total") in Foundation foods.
 */
export const NUTRIENT = {
  energyKcal: [1008, 2047, 2048],
  energyKj: 1062,
  protein: [1003],
  fat: [1004, 1085],
  carbs: [1005, 1050],
  sugar: [2000, 1063],
  addedSugar: [1235],
  // Fiber: 1079 "Fiber, total dietary"; Foundation foods may use 2033 (AOAC 2011.25).
  // Soluble/insoluble are rarely reported: 1082/1084 (older method), 2035/2034 (AOAC 2011.25).
  fiber: [1079, 2033],
  solubleFiber: [1082, 2035],
  insolubleFiber: [1084, 2034]
} as const;

/** Soluble fiber: reported directly, or total minus insoluble when both are there. */
export function solubleFrom(fiber: number | null, soluble: number | null, insoluble: number | null): number | null {
  if (soluble != null) return soluble;
  if (fiber != null && insoluble != null) return Math.max(0, fiber - insoluble);
  if (fiber === 0) return 0;
  return null;
}

/** Map nutrient id → value per 100 g, from either a search result or a food-detail response. */
export function nutrientMap(food: any): Map<number, { value: number; unit: string }> {
  const m = new Map<number, { value: number; unit: string }>();
  for (const n of food?.foodNutrients ?? []) {
    const id = Number(n.nutrientId ?? n.nutrient?.id);
    const value = Number(n.value ?? n.amount);
    const unit = String(n.unitName ?? n.nutrient?.unitName ?? '').toLowerCase();
    if (!id || !Number.isFinite(value)) continue;
    if (!m.has(id)) m.set(id, { value, unit });
  }
  return m;
}

function pick(m: Map<number, { value: number; unit: string }>, ids: readonly number[]): number | null {
  for (const id of ids) {
    const v = m.get(id);
    if (v) return v.value;
  }
  return null;
}

export function usdaEnergy(m: Map<number, { value: number; unit: string }>): number {
  for (const id of NUTRIENT.energyKcal) {
    const v = m.get(id);
    if (v && v.unit !== 'kj') return v.value;
  }
  const kj = m.get(NUTRIENT.energyKj);
  return kj ? kj.value / 4.184 : 0;
}

export function usdaToRow(food: any, now = Date.now()): UsdaRow {
  const m = nutrientMap(food);
  const name = String(food.description ?? '').trim();
  const dataType = String(food.dataType ?? '');
  const carbs = pick(m, NUTRIENT.carbs) ?? 0;
  const sugar = pick(m, NUTRIENT.sugar);
  const isSugar = isSugarFood(name);
  const labelAdded = pick(m, NUTRIENT.addedSugar);
  const fiber = pick(m, NUTRIENT.fiber);
  const solubleFiber = solubleFrom(fiber, pick(m, NUTRIENT.solubleFiber), pick(m, NUTRIENT.insolubleFiber));
  let portions: Portion[] = portionsFromUsda(food.foodPortions ?? []);
  let servingG: number | null = null;
  let servingLabel = '';
  if (food.servingSize && /^(g|grm|gram)/i.test(String(food.servingSizeUnit ?? ''))) {
    servingG = Number(food.servingSize);
    servingLabel = String(food.householdServingFullText ?? `${servingG} g`);
    portions = [{ label: `1 serving (${servingLabel})`, amount: 1, unit: 'serving', grams: servingG }, ...portions];
  }
  return {
    id: String(food.fdcId),
    updated_at: now,
    fdc_id: Number(food.fdcId),
    name,
    data_type: dataType,
    brand: String(food.brandName || food.brandOwner || ''),
    gtin: String(food.gtinUpc ?? ''),
    kcal: usdaEnergy(m),
    protein: pick(m, NUTRIENT.protein) ?? 0,
    fat: pick(m, NUTRIENT.fat) ?? 0,
    carbs,
    sugar,
    added_sugar: resolveAddedSugar({ sugar, labelAdded, dataType, isSugar, carbs }),
    is_sugar: isSugar,
    fiber,
    soluble_fiber: solubleFiber,
    portions,
    serving_g: servingG,
    serving_label: servingLabel
  };
}

const num = (x: any): number | null => {
  const v = typeof x === 'string' ? parseFloat(x) : x;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Open Food Facts product → Pantry row. Returns null if it has no usable nutrition. */
export function offToRow(p: any, barcode: string, now = Date.now()): OffRow | null {
  const n = p?.nutriments ?? {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null && num(n['energy_100g']) != null) kcal = (num(n['energy_100g']) as number) / 4.184;
  const protein = num(n['proteins_100g']);
  const fat = num(n['fat_100g']);
  const carbs = num(n['carbohydrates_100g']);
  if (kcal == null && protein == null && fat == null && carbs == null) return null;
  const name = String(p.product_name_en || p.product_name || p.generic_name || 'Unnamed product').trim();
  const sugar = num(n['sugars_100g']);
  const labelAdded = num(n['added-sugars_100g']);
  const fiber = num(n['fiber_100g']);
  const solubleFiber = solubleFrom(fiber, num(n['soluble-fiber_100g']), num(n['insoluble-fiber_100g']));
  const isSugar = isSugarFood(name);
  const servingG = num(p.serving_quantity);
  const servingLabel = String(p.serving_size ?? '');
  const portions: Portion[] = servingG ? [{ label: `1 serving (${servingLabel || servingG + ' g'})`, amount: 1, unit: 'serving', grams: servingG }] : [];
  return {
    id: barcode,
    updated_at: now,
    barcode,
    name,
    brand: String(p.brands ?? '').split(',')[0].trim(),
    kcal: kcal ?? 0,
    protein: protein ?? 0,
    fat: fat ?? 0,
    carbs: carbs ?? 0,
    sugar,
    added_sugar: resolveAddedSugar({ sugar, labelAdded, dataType: 'Branded', isSugar, carbs: carbs ?? 0 }),
    is_sugar: isSugar,
    fiber,
    soluble_fiber: solubleFiber,
    serving_g: servingG,
    serving_label: servingLabel,
    serving_kcal: num(n['energy-kcal_serving']),
    source: 'Open Food Facts',
    attribution: `Open Food Facts (ODbL), product ${barcode}`,
    portions
  };
}

/**
 * Barcode candidates to try. A UPC-A is the same product as the EAN-13 with a leading 0, and a
 * UPC-E expands to a UPC-A.
 */
export function barcodeCandidates(code: string): string[] {
  const c = code.replace(/\D/g, '');
  const out = new Set<string>();
  if (c.length === 8 && (c[0] === '0' || c[0] === '1')) {
    const a = expandUpcE(c);
    if (a) { out.add(a); out.add('0' + a); }
  }
  out.add(c);
  if (c.length === 12) out.add('0' + c);
  if (c.length === 13 && c.startsWith('0')) out.add(c.slice(1));
  return [...out];
}

/** UPC-E (8 digits incl. number system and check digit) → UPC-A (12 digits). */
export function expandUpcE(e: string): string | null {
  if (!/^[01]\d{7}$/.test(e)) return null;
  const ns = e[0], d = e.slice(1, 7), check = e[7];
  const last = d[5];
  let body: string;
  if (last <= '2') body = d.slice(0, 2) + last + '0000' + d.slice(2, 5);
  else if (last === '3') body = d.slice(0, 3) + '00000' + d.slice(3, 5);
  else if (last === '4') body = d.slice(0, 4) + '00000' + d[4];
  else body = d.slice(0, 5) + '0000' + last;
  return ns + body + check;
}

/** Strip leading zeros so 0012345678905 and 012345678905 compare equal. */
export const sameGtin = (a: string, b: string) => a.replace(/^0+/, '') === b.replace(/^0+/, '') && a.replace(/^0+/, '') !== '';

/**
 * The serving to pre-fill when correcting a product from its package. Database rows have a weight and
 * free text ("1 portion (240 ml)"), so read mL from the text when no weight in grams is printed.
 */
export function servingFromRow(r: { serving_g: number | null; serving_label: string }): { qty: number | null; unit: string } {
  if (!r.serving_g) return { qty: null, unit: 'g' };
  const text = r.serving_label ?? '';
  const ml = text.match(/([\d.]+)\s*ml\b/i);
  if (ml && Number(ml[1]) === r.serving_g && !/[\d.]\s*g\b/i.test(text)) return { qty: r.serving_g, unit: 'ml' };
  return { qty: r.serving_g, unit: 'g' };
}
