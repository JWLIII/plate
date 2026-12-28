// Units and amount → grams conversion.
import type { Portion } from './types';

export const MASS_G: Record<string, number> = {
  g: 1, kg: 1000, mg: 0.001, oz: 28.349523125, lb: 453.59237
};

export const VOLUME_ML: Record<string, number> = {
  ml: 1, l: 1000, tsp: 4.92892, tbsp: 14.7868, cup: 236.588, floz: 29.5735, pint: 473.176, quart: 946.353
};

const ALIASES: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', gr: 'g',
  kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  mg: 'mg',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  tsp: 'tsp', t: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tsps: 'tsp',
  tbsp: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tbsps: 'tbsp',
  cup: 'cup', cups: 'cup', c: 'cup',
  'fl oz': 'floz', floz: 'floz', 'fluid ounce': 'floz', 'fluid ounces': 'floz',
  pint: 'pint', pints: 'pint', quart: 'quart', quarts: 'quart',
  piece: 'piece', pieces: 'piece', each: 'piece', whole: 'piece', item: 'piece',
  clove: 'clove', cloves: 'clove',
  fillet: 'fillet', fillets: 'fillet', filet: 'fillet', filets: 'fillet',
  slice: 'slice', slices: 'slice',
  can: 'can', cans: 'can', jar: 'jar', jars: 'jar', package: 'package', packages: 'package', pkg: 'package',
  bag: 'bag', bags: 'bag', bunch: 'bunch', bunches: 'bunch', head: 'head', heads: 'head',
  stick: 'stick', sticks: 'stick', pinch: 'pinch', dash: 'dash', handful: 'handful',
  medium: 'medium', large: 'large', small: 'small', serving: 'serving', servings: 'serving'
};

/** Normalise a unit word ("Tablespoons" → "tbsp"); returns null if unknown. Case matters only for "T" vs "t". */
export function normUnit(u: string | null | undefined): string | null {
  if (!u) return null;
  const raw = u.trim().replace(/\.$/, '');
  if (raw === 'T' || raw === 'Tb' || raw === 'Tbs') return 'tbsp';
  const key = raw.toLowerCase();
  return ALIASES[key] ?? null;
}

export const isMass = (u: string) => u in MASS_G;
export const isVolume = (u: string) => u in VOLUME_ML;

export const UNIT_LABEL: Record<string, string> = {
  g: 'g', kg: 'kg', oz: 'oz', lb: 'lb', ml: 'mL', l: 'L', tsp: 'tsp', tbsp: 'Tbsp', cup: 'cup', floz: 'fl oz',
  piece: 'piece', clove: 'clove', fillet: 'fillet', slice: 'slice', serving: 'serving'
};

/** Units offered for a label's serving size, in the order shown. */
export const SERVING_UNITS = ['g', 'oz', 'lb', 'ml', 'floz', 'cup', 'tbsp', 'tsp', 'piece', 'slice'];

/**
 * Turn a label's serving size into grams.
 * Mass units convert exactly. For anything else the label's weight in grams is used when given;
 * otherwise a stand-in weight is used (1 g per mL for volumes, 100 g for a piece or slice) and
 * `known` is false, so the app only offers amounts in that unit family for the food.
 */
export function servingGrams(qty: number | null, unit: string, weightG: number | null): { grams: number; known: boolean } | null {
  if (qty == null || !(qty > 0)) return null;
  if (isMass(unit)) return { grams: qty * MASS_G[unit], known: true };
  if (weightG != null && weightG > 0) return { grams: weightG, known: true };
  if (isVolume(unit)) return { grams: qty * VOLUME_ML[unit], known: false };
  return { grams: 100, known: false };
}

/** Grams per ml, derived from a USDA volume portion (e.g. 1 cup = 220 g). */
export function densityFromPortions(portions: Portion[]): number | null {
  for (const pref of ['cup', 'tbsp', 'tsp', 'ml', 'floz']) {
    const p = portions.find((x) => x.unit === pref && x.amount > 0 && x.grams > 0);
    if (p) return p.grams / (p.amount * VOLUME_ML[pref]);
  }
  return null;
}

export type GramsResult =
  | { ok: true; grams: number }
  | { ok: false; need: 'density' | 'piece'; unit: string };

/**
 * Convert an amount to grams.
 * Order: mass units → the food's own portion with that unit → volume via density → ask.
 * `density` is grams per ml (remembered answer), `pieceGrams` grams per piece (remembered answer).
 */
export function toGrams(
  amount: number,
  unit: string,
  portions: Portion[],
  density: number | null = null,
  pieceGrams: number | null = null
): GramsResult {
  const u = normUnit(unit) ?? unit;
  if (isMass(u)) return { ok: true, grams: amount * MASS_G[u] };
  const own = portions.find((p) => p.unit === u && p.amount > 0);
  if (own) return { ok: true, grams: (amount * own.grams) / own.amount };
  if (isVolume(u)) {
    const d = density ?? densityFromPortions(portions);
    if (d) return { ok: true, grams: amount * VOLUME_ML[u] * d };
    return { ok: false, need: 'density', unit: u };
  }
  if (pieceGrams) return { ok: true, grams: amount * pieceGrams };
  // piece-like units: try any portion that is a single item
  const itemish = portions.find((p) => ['piece', 'medium', 'fillet', 'large', 'small', 'serving'].includes(p.unit));
  if (u === 'piece' && itemish) return { ok: true, grams: (amount * itemish.grams) / itemish.amount };
  return { ok: false, need: 'piece', unit: u };
}

/** Turn USDA foodPortions into Portions. Handles SR Legacy (modifier) and Foundation (measureUnit). */
export function portionsFromUsda(raw: any[]): Portion[] {
  const out: Portion[] = [];
  for (const p of raw ?? []) {
    const grams = Number(p.gramWeight);
    if (!grams) continue;
    const amount = Number(p.amount) || 1;
    const unitName: string = (p.measureUnit?.name && p.measureUnit.name !== 'undetermined')
      ? p.measureUnit.name : (p.modifier || p.portionDescription || '');
    const first = String(unitName).split(/[ ,(]/)[0];
    const unit = normUnit(first) ?? normUnit(unitName) ?? 'piece';
    const desc = [p.portionDescription && p.portionDescription !== 'Quantity not specified' ? p.portionDescription : '',
      p.modifier || '', p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '']
      .find((s) => s) || unitName;
    const label = /^\d/.test(desc) ? desc : `${amount} ${desc}`.trim();
    out.push({ label, amount, unit, grams });
  }
  return out;
}

export function fmtGrams(g: number): string {
  if (g >= 100) return `${Math.round(g)} g`;
  if (g >= 10) return `${Math.round(g * 10) / 10} g`;
  return `${Math.round(g * 100) / 100} g`;
}
