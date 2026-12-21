// Pure nutrition math. No UI, no storage: everything here is unit-tested.
import type { Nutr, Per100, PortionChoice } from './types';

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export const ZERO: Nutr = {
  kcal: 0, protein: 0, fat: 0, carbs: 0, sugar: 0, added: 0, natural: 0, unknownSugar: 0, unknownItems: 0,
  fiber: 0, unknownFiberItems: 0, soluble: 0, unknownSolubleFiber: 0
};

/**
 * Fiber for `grams` of a food. A food with no carbs has no fiber, so a missing value there is 0.
 * Soluble fiber is often not reported: that fiber is counted in unknownSolubleFiber instead of guessed.
 */
export function scaleFiber(p: Per100, grams: number) {
  const f = grams / 100;
  const out = { fiber: 0, unknownFiberItems: 0, soluble: 0, unknownSolubleFiber: 0 };
  const per = p.fiber ?? (p.carbs === 0 ? 0 : null);
  if (per == null) {
    out.unknownFiberItems = 1;
  } else {
    out.fiber = per * f;
    if (p.solubleFiber != null) out.soluble = Math.min(p.solubleFiber * f, out.fiber);
    else out.unknownSolubleFiber = out.fiber;
  }
  if (p.fiberGaps) {
    out.unknownFiberItems += p.fiberGaps.items;
    out.unknownSolubleFiber += p.fiberGaps.solubleUnknown * f;
  }
  return out;
}

const WHOLE_FOOD_TYPES = new Set(['Foundation', 'SR Legacy', 'Survey (FNDDS)']);

/** Words that mean the ingredient itself is sugar, so all of its sugar is added sugar. */
const SUGAR_NAME = /\b(sugar|sugars|honey|maple syrup|syrup|agave|molasses|dextrose|glucose|sucrose|treacle)\b/i;
const NOT_SUGAR = /\b(sugar[- ]free|no sugar|sugar snap|snap peas?|unsweetened)\b/i;

/** True when the food is a sweetener (brown sugar, honey, maple syrup ...). */
export function isSugarFood(name: string): boolean {
  return SUGAR_NAME.test(name) && !NOT_SUGAR.test(name) && !/\b(cookie|cereal|bar|sauce|ham|bacon)\b/i.test(name);
}

/**
 * Decide added sugar per 100 g using the rules in the brief:
 * - sweeteners count fully as added sugar
 * - Foundation / SR Legacy whole foods: all sugar is natural (added = 0)
 * - otherwise use the label's added-sugar value, or null (unknown)
 */
export function resolveAddedSugar(opts: {
  sugar: number | null;
  labelAdded: number | null;
  dataType: string;
  isSugar: boolean;
  carbs: number;
}): number | null {
  if (opts.isSugar) return opts.sugar ?? opts.carbs;
  if (opts.labelAdded != null && Number.isFinite(opts.labelAdded)) return opts.labelAdded;
  if (WHOLE_FOOD_TYPES.has(opts.dataType)) return 0;
  return null;
}

/** Nutrients for `grams` of a food given per-100 g values. */
export function scale(p: Per100, grams: number): Nutr {
  const f = grams / 100;
  const sugar = (p.sugar ?? 0) * f;
  let added = 0, natural = 0, unknownSugar = 0, unknownItems = 0;
  if (p.addedSugar == null) {
    if (sugar > 0 || p.sugar == null) { unknownSugar = sugar; unknownItems = 1; }
  } else {
    added = Math.min(p.addedSugar * f, sugar || p.addedSugar * f);
    natural = Math.max(0, sugar - added);
  }
  return {
    kcal: p.kcal * f, protein: p.protein * f, fat: p.fat * f, carbs: p.carbs * f,
    sugar, added, natural, unknownSugar, unknownItems,
    ...scaleFiber(p, grams)
  };
}

export function add(a: Nutr, b: Nutr): Nutr {
  return {
    kcal: a.kcal + b.kcal, protein: a.protein + b.protein, fat: a.fat + b.fat, carbs: a.carbs + b.carbs,
    sugar: a.sugar + b.sugar, added: a.added + b.added, natural: a.natural + b.natural,
    unknownSugar: a.unknownSugar + b.unknownSugar, unknownItems: a.unknownItems + b.unknownItems,
    fiber: a.fiber + b.fiber, unknownFiberItems: a.unknownFiberItems + b.unknownFiberItems,
    soluble: a.soluble + b.soluble, unknownSolubleFiber: a.unknownSolubleFiber + b.unknownSolubleFiber
  };
}

export function sum(items: Nutr[]): Nutr {
  return items.reduce(add, { ...ZERO });
}

export function times(n: Nutr, k: number): Nutr {
  return {
    kcal: n.kcal * k, protein: n.protein * k, fat: n.fat * k, carbs: n.carbs * k,
    sugar: n.sugar * k, added: n.added * k, natural: n.natural * k,
    unknownSugar: n.unknownSugar * k, unknownItems: n.unknownItems,
    fiber: n.fiber * k, unknownFiberItems: n.unknownFiberItems,
    soluble: n.soluble * k, unknownSolubleFiber: n.unknownSolubleFiber * k
  };
}

export interface MacroSplit {
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  /** 4/9/4 calories: used for the % split. */
  macroKcal: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

/** Calories from each macro (4/4/9) and each macro's share of those calories. */
export function macroSplit(n: { protein: number; carbs: number; fat: number }): MacroSplit {
  const proteinKcal = n.protein * KCAL_PER_G.protein;
  const carbsKcal = n.carbs * KCAL_PER_G.carbs;
  const fatKcal = n.fat * KCAL_PER_G.fat;
  const macroKcal = proteinKcal + carbsKcal + fatKcal;
  const pct = (x: number) => (macroKcal > 0 ? (x / macroKcal) * 100 : 0);
  return {
    proteinKcal, carbsKcal, fatKcal, macroKcal,
    proteinPct: pct(proteinKcal), carbsPct: pct(carbsKcal), fatPct: pct(fatKcal)
  };
}

/** Gram targets implied by a calorie max and % targets. */
export function targetGrams(calorieMax: number, pct: { protein: number; carbs: number; fat: number }) {
  return {
    protein: (calorieMax * pct.protein) / 100 / KCAL_PER_G.protein,
    carbs: (calorieMax * pct.carbs) / 100 / KCAL_PER_G.carbs,
    fat: (calorieMax * pct.fat) / 100 / KCAL_PER_G.fat
  };
}

export function pctsValid(p: number, c: number, f: number): boolean {
  return Math.abs(p + c + f - 100) < 0.01 && p >= 0 && c >= 0 && f >= 0;
}

export interface RecipeLine {
  per100: Per100;
  grams: number | null;
}

export interface RecipeTotals {
  total: Nutr;
  perServing: Nutr;
  grams: number;
  /** Ingredients with no weight yet (weigh on first log). */
  missing: number;
}

export function recipeTotals(lines: RecipeLine[], servings: number): RecipeTotals {
  let missing = 0, grams = 0;
  const parts: Nutr[] = [];
  for (const l of lines) {
    if (l.grams == null) { missing++; continue; }
    grams += l.grams;
    parts.push(scale(l.per100, l.grams));
  }
  const total = sum(parts);
  return { total, perServing: times(total, 1 / Math.max(servings, 0.0001)), grams, missing };
}

/** Per-100 g values of a whole recipe, so it can be an ingredient of another recipe. */
export function recipePer100(t: RecipeTotals): Per100 {
  const k = t.grams > 0 ? 100 / t.grams : 0;
  return {
    kcal: t.total.kcal * k, protein: t.total.protein * k, fat: t.total.fat * k, carbs: t.total.carbs * k,
    sugar: t.total.sugar * k,
    addedSugar: t.total.unknownItems > 0 ? null : t.total.added * k,
    fiber: t.total.fiber * k,
    solubleFiber: t.total.soluble * k,
    fiberGaps: t.total.unknownFiberItems > 0 || t.total.unknownSolubleFiber > 0
      ? { items: t.total.unknownFiberItems, solubleUnknown: t.total.unknownSolubleFiber * k }
      : undefined
  };
}

/** Number of servings a portion choice means. ¼ of a 4-serving recipe = 1 serving. */
export function portionServings(choice: PortionChoice, recipeServings: number): number {
  return choice.kind === 'servings' ? choice.value : choice.value * recipeServings;
}

const FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'], [1 / 6, '⅙'], [1 / 5, '⅕'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [2 / 5, '⅖'],
  [1 / 2, '½'], [3 / 5, '⅗'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [4 / 5, '⅘'], [5 / 6, '⅚'], [7 / 8, '⅞']
];

/** 1.5 → "1½", 0.333 → "⅓", 2.37 → "2.37" */
export function prettyNumber(x: number): string {
  const whole = Math.floor(x + 1e-9);
  const frac = x - whole;
  if (frac < 0.01) return String(whole);
  for (const [v, s] of FRACTIONS) if (Math.abs(frac - v) < 0.01) return (whole ? String(whole) : '') + s;
  return String(Math.round(x * 100) / 100);
}

export function portionLabel(choice: PortionChoice): string {
  if (choice.kind === 'fraction') return `${prettyNumber(choice.value)} recipe`;
  return `${prettyNumber(choice.value)} serving${choice.value === 1 ? '' : 's'}`;
}

export function round(x: number, d = 0): number {
  const k = 10 ** d;
  return Math.round(x * k) / k;
}

/** Soluble fiber as shown: "1.2 g", "≥ 1.2 g" (some fiber has no soluble split) or "unknown". */
export function solubleText(n: Pick<Nutr, 'soluble' | 'unknownSolubleFiber'>, digits = 1): string {
  const s = round(n.soluble, digits);
  if (n.unknownSolubleFiber < 0.05) return `${s} g`;
  return n.soluble < 0.05 ? 'unknown' : `≥ ${s} g`;
}

/** One-line fiber summary for previews: "Fiber 4.2 g · soluble ≥ 1.1 g". */
export function fiberLine(n: Nutr, digits = 1): string {
  let t = `Fiber ${round(n.fiber, digits)} g`;
  if (n.unknownFiberItems) t += n.fiber < 0.05 ? ' (unknown)' : ' + unknown';
  return `${t} · soluble ${solubleText(n, digits)}`;
}

/** Short calorie tag for food lists: per 100 g, or per serving when the serving's weight isn't known. */
export function kcalTag(f: { per100: { kcal: number }; weightKnown?: boolean; servingG: number | null; servingLabel: string }): string {
  if (f.weightKnown === false && f.servingG) return `${Math.round((f.per100.kcal * f.servingG) / 100)} kcal per ${f.servingLabel || 'serving'}`;
  return `${Math.round(f.per100.kcal)} kcal/100 g`;
}
