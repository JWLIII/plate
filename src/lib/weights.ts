// Working out what a cup, tablespoon or piece of a food weighs, so nobody has to type grams:
// the package's own serving text first, then typical weights, then a similar USDA food.
import { isMass, isVolume, normUnit, VOLUME_ML } from './units';
import { parseNumber } from './parse';
import type { Portion } from './types';

const NUM = '\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.?\\d+\\s*[¼½¾⅓⅔⅛]?|[¼½¾⅓⅔⅛]';

/** Household amounts in a label's serving text: "2 tbsp (30 g)" → 2 Tbsp = 30 g; "3 pieces (10 g)" → 3 pieces = 10 g. */
export function portionsFromLabel(text: string, servingG: number | null): Portion[] {
  if (!text || !servingG || !(servingG > 0)) return [];
  const out: Portion[] = [];
  const re = new RegExp(`(${NUM})\\s*(fl\\.?\\s*oz|[a-z]+)`, 'gi');
  for (const m of text.matchAll(re)) {
    const amount = parseNumber(m[1]);
    if (!amount) continue;
    const word = m[2].replace(/^fl\.?\s*oz$/i, 'fl oz');
    let unit = normUnit(word);
    if (unit && isMass(unit)) continue;
    if (/^(servings?|portions?|containers?)$/i.test(word)) continue;
    if (!unit) {
      // "1 scoop (32 g)", "2 cookies (30 g)": only trust the words the serving starts with
      if (m.index !== 0) continue;
      unit = 'piece';
    }
    if (isVolume(unit)) {
      const density = servingG / (amount * VOLUME_ML[unit]);
      if (density < 0.03 || density > 2.5) continue; // the label data is wrong
    }
    if (!out.some((p) => p.unit === unit)) out.push({ label: `${m[1].trim()} ${word}`, amount, unit, grams: servingG });
  }
  return out;
}

// Grams per mL. Checked against the last word of the name first ("rice vinegar"), then the first ("Vinegar, rice").
const TYPICAL: [RegExp, number, string][] = [
  [/(peanut|almond|cashew|nut|seed) butter|tahini/, 1.05, 'nut butters'],
  [/cream cheese/, 0.98, 'cream cheese'],
  [/oils?/, 0.92, 'oils'],
  [/butter|margarine/, 0.96, 'butter'],
  [/honey|molasses/, 1.42, 'honey'],
  [/syrup/, 1.33, 'syrups'],
  [/jam|jelly|preserves/, 1.35, 'jams'],
  [/mayonnaise|mayo/, 0.94, 'mayonnaise'],
  [/mustard/, 1.05, 'mustard'],
  [/ketchup/, 1.15, 'ketchup'],
  [/yogurt|sour cream|hummus/, 1.04, 'yogurt and dips'],
  [/vinegar|broth|stock|wine|water|coffee|tea|beer/, 1, 'thin liquids'],
  [/milk|creamer|half and half|cream|kefir|juice/, 1.03, 'milk and juice'],
  [/sauce|salsa|dressing|marinade/, 1.08, 'sauces'],
  [/flour/, 0.53, 'flour'],
  [/brown sugar/, 0.93, 'brown sugar'],
  [/sugar/, 0.85, 'sugar'],
  [/oats|oatmeal/, 0.34, 'oats'],
  [/salt/, 1.22, 'salt']
];
const NOT_TYPICAL = /powder|\bmix\b|\bdry\b|dried|chocolate|candy|cookie|cracker|chips|\bbars?\b|frozen|\bice cream\b|whipped|pudding|cereal|bread$/;

export function typicalDensity(name: string): { density: number; kind: string } | null {
  const n = name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (/shredded/.test(n) && /cheese|parmesan|cheddar|mozzarella/.test(n)) return { density: 0.48, kind: 'shredded cheese' };
  if (/grated/.test(n) && /cheese|parmesan/.test(n)) return { density: 0.42, kind: 'grated cheese' };
  if (/panko/.test(n)) return { density: 0.23, kind: 'panko' };
  if (/bread ?crumbs/.test(n)) return { density: 0.46, kind: 'breadcrumbs' };
  if (NOT_TYPICAL.test(n)) return null;
  const parts = n.split(',').map((s) => s.trim());
  for (const [re, density, kind] of TYPICAL) if (new RegExp(`\\b(?:${re.source})$`).test(parts[0])) return { density, kind };
  if (parts.length > 1) for (const [re, density, kind] of TYPICAL) if (new RegExp(`^(?:${re.source})\\b`).test(n)) return { density, kind };
  return null;
}

const FILLER = new Set(['organic', 'premium', 'real', 'original', 'natural', 'pure', 'fresh', 'raw', 'brand', 'with', 'and', 'the', 'fat', 'free', 'low', 'reduced', 'thin', 'sliced', 'homemade']);
const words = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !FILLER.has(w)).map((w) => w.replace(/oes$/, 'o').replace(/([^s])s$/, '$1'));

/** Which USDA search results are really the same kind of food, best first. */
export function similarFoods<T extends { name: string }>(name: string, rows: T[], limit = 3): T[] {
  const mine = new Set(words(name));
  return rows
    .map((r, i) => {
      const w = words(r.name);
      return { r, i, head: mine.has(w[0]), score: w.filter((x) => mine.has(x)).length };
    })
    .filter((x) => x.head)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.r);
}

/** Weight of one piece-like unit in a USDA food's portions, e.g. 1 medium = 196 g. */
export function pieceFromPortions(portions: Portion[], unit: string): number | null {
  const one = (u: string) => portions.find((p) => p.unit === u && p.amount > 0 && p.grams > 0);
  const p = one(unit) ?? (unit === 'piece' ? one('medium') ?? one('large') ?? one('small') ?? one('fillet') : undefined);
  return p ? p.grams / p.amount : null;
}
