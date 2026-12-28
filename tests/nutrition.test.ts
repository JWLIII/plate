import { describe, expect, it } from 'vitest';
import {
  isSugarFood, macroSplit, pctsValid, portionLabel, portionServings, prettyNumber, recipePer100, recipeTotals,
  resolveAddedSugar, scale, sum, targetGrams, times, solubleText, fiberLine
} from '../src/lib/nutrition';
import { offToRow, servingFromRow, solubleFrom, usdaToRow } from '../src/lib/sources';
import { densityFromPortions, normUnit, portionsFromUsda, servingGrams, toGrams } from '../src/lib/units';
import * as seed from '../src/lib/seed';
import type { IngredientRow, Per100 } from '../src/lib/types';

const per100Of = (id: string): Per100 => {
  const u = seed.usda.find((f) => f.id === id)!;
  return { kcal: u.kcal, protein: u.protein, fat: u.fat, carbs: u.carbs, sugar: u.sugar, addedSugar: u.added_sugar, fiber: u.fiber, solubleFiber: u.soluble_fiber };
};

function totalsFor(recipeId: string, ings: IngredientRow[], overrides: Record<string, number> = {}) {
  const r = seed.recipes.find((x) => x.id === recipeId)!;
  const lines = ings.filter((i) => i.recipe_id === recipeId).map((i) => {
    let per100: Per100;
    if (i.ref_type === 'recipe') per100 = recipePer100(totalsFor(i.ref_id, seed.ingredients));
    else per100 = per100Of(i.ref_id);
    return { per100, grams: i.id in overrides ? overrides[i.id] : i.grams };
  });
  return recipeTotals(lines, r.servings);
}

const within = (actual: number, expected: number, pct = 5) =>
  expect(Math.abs(actual - expected) / expected * 100).toBeLessThanOrEqual(pct);

describe('unit conversion', () => {
  it('normalises unit words', () => {
    expect(normUnit('Tablespoons')).toBe('tbsp');
    expect(normUnit('T')).toBe('tbsp');
    expect(normUnit('t')).toBe('tsp');
    expect(normUnit('lbs')).toBe('lb');
    expect(normUnit('fl oz')).toBe('floz');
  });
  it('converts mass units', () => {
    expect(toGrams(1.5, 'lb', [])).toEqual({ ok: true, grams: 680.388555 });
    const oz = toGrams(5, 'oz', []);
    expect(oz.ok && Math.round(oz.grams * 10) / 10).toBe(141.7);
  });
  it('uses the food’s own portion before density', () => {
    const portions = [{ label: '1 tbsp', amount: 1, unit: 'tbsp', grams: 14.2 }];
    expect(toGrams(2, 'tbsp', portions)).toEqual({ ok: true, grams: 28.4 });
  });
  it('derives volume from a cup portion', () => {
    const portions = [{ label: '1 cup packed', amount: 1, unit: 'cup', grams: 220 }];
    const d = densityFromPortions(portions)!;
    const r = toGrams(2, 'tbsp', portions);
    expect(r.ok && Math.round(r.grams * 100) / 100).toBe(27.5);
    expect(d).toBeCloseTo(0.93, 2);
  });
  it('asks for density when a volume has no portion data', () => {
    expect(toGrams(1, 'cup', [])).toEqual({ ok: false, need: 'density', unit: 'cup' });
    expect(toGrams(1, 'cup', [], 0.5)).toEqual({ ok: true, grams: 118.294 });
  });
  it('asks for piece weight once, then uses it', () => {
    expect(toGrams(2, 'piece', [])).toEqual({ ok: false, need: 'piece', unit: 'piece' });
    expect(toGrams(2, 'piece', [], null, 170)).toEqual({ ok: true, grams: 340 });
  });
  it('reads USDA SR Legacy and Foundation portion shapes', () => {
    const sr = portionsFromUsda([{ amount: 1, modifier: 'tbsp', gramWeight: 14.2, measureUnit: { name: 'undetermined' } }]);
    expect(sr[0]).toMatchObject({ unit: 'tbsp', grams: 14.2, amount: 1 });
    const fd = portionsFromUsda([{ amount: 1, measureUnit: { name: 'cup' }, gramWeight: 30 }]);
    expect(fd[0]).toMatchObject({ unit: 'cup', grams: 30 });
  });
});

describe('per-100 g scaling', () => {
  const salmon = per100Of('175167');
  it('scales linearly', () => {
    const n = scale(salmon, 170);
    expect(n.kcal).toBeCloseTo(353.6, 1);
    expect(n.protein).toBeCloseTo(34.71, 2);
    expect(n.fat).toBeCloseTo(22.81, 2);
  });
  it('sums and multiplies', () => {
    const a = scale(salmon, 100);
    expect(sum([a, a]).kcal).toBe(416);
    expect(times(a, 0.5).protein).toBeCloseTo(10.21, 2);
  });
});

describe('4/9/4 calories and %', () => {
  it('splits macros by calories', () => {
    const s = macroSplit({ protein: 30, carbs: 50, fat: 20 });
    expect(s.proteinKcal).toBe(120);
    expect(s.carbsKcal).toBe(200);
    expect(s.fatKcal).toBe(180);
    expect(s.macroKcal).toBe(500);
    expect(s.proteinPct).toBe(24);
    expect(s.carbsPct).toBe(40);
    expect(s.fatPct).toBe(36);
  });
  it('handles an empty day', () => {
    expect(macroSplit({ protein: 0, carbs: 0, fat: 0 }).proteinPct).toBe(0);
  });
  it('computes gram targets and validates %', () => {
    expect(targetGrams(2000, { protein: 30, carbs: 40, fat: 30 })).toEqual({ protein: 150, carbs: 200, fat: 2000 * 0.3 / 9 });
    expect(pctsValid(30, 40, 30)).toBe(true);
    expect(pctsValid(30, 40, 31)).toBe(false);
  });
});

describe('added vs natural sugar', () => {
  it('counts sweeteners fully as added', () => {
    expect(isSugarFood('Sugars, brown')).toBe(true);
    expect(isSugarFood('Maple syrup')).toBe(true);
    expect(isSugarFood('Honey')).toBe(true);
    expect(isSugarFood('Peas, sugar snap')).toBe(false);
    expect(resolveAddedSugar({ sugar: 97.02, labelAdded: null, dataType: 'SR Legacy', isSugar: true, carbs: 98 })).toBe(97.02);
  });
  it('treats whole-food sugar as natural', () => {
    expect(resolveAddedSugar({ sugar: 4.24, labelAdded: null, dataType: 'SR Legacy', isSugar: false, carbs: 9 })).toBe(0);
    expect(resolveAddedSugar({ sugar: 4, labelAdded: null, dataType: 'Foundation', isSugar: false, carbs: 9 })).toBe(0);
  });
  it('uses the label value for packaged foods, else unknown', () => {
    expect(resolveAddedSugar({ sugar: 20, labelAdded: 12, dataType: 'Branded', isSugar: false, carbs: 30 })).toBe(12);
    expect(resolveAddedSugar({ sugar: 20, labelAdded: null, dataType: 'Branded', isSugar: false, carbs: 30 })).toBeNull();
  });
  it('natural = total − added; unknown is reported separately', () => {
    const known = scale({ kcal: 100, protein: 0, fat: 0, carbs: 30, sugar: 20, addedSugar: 12 }, 50);
    expect(known.added).toBe(6);
    expect(known.natural).toBe(4);
    const unknown = scale({ kcal: 100, protein: 0, fat: 0, carbs: 30, sugar: 20, addedSugar: null }, 50);
    expect(unknown.added).toBe(0);
    expect(unknown.natural).toBe(0);
    expect(unknown.unknownSugar).toBe(10);
    expect(unknown.unknownItems).toBe(1);
  });
});

describe('portion fractions', () => {
  it('converts recipe fractions to servings', () => {
    expect(portionServings({ kind: 'fraction', value: 0.25 }, 4)).toBe(1);
    expect(portionServings({ kind: 'fraction', value: 1 / 3 }, 6)).toBeCloseTo(2);
    expect(portionServings({ kind: 'fraction', value: 0.5 }, 8)).toBe(4);
    expect(portionServings({ kind: 'servings', value: 1.5 }, 4)).toBe(1.5);
  });
  it('labels portions nicely', () => {
    expect(prettyNumber(1.5)).toBe('1½');
    expect(prettyNumber(1 / 3)).toBe('⅓');
    expect(portionLabel({ kind: 'fraction', value: 0.25 })).toBe('¼ recipe');
    expect(portionLabel({ kind: 'servings', value: 1 })).toBe('1 serving');
  });
});

describe('starter recipes match the hand-calculated checks (±5%)', () => {
  it('Dijon Pesto Salmon ≈ 427 kcal, 36 P, 30 F, 1 C per serving', () => {
    const t = totalsFor('r-dijon-pesto', seed.ingredients);
    const s = t.perServing;
    within(s.kcal, 427);
    within(s.protein, 36);
    within(s.fat, 30);
    expect(s.carbs).toBeGreaterThan(0.5);
    expect(s.carbs).toBeLessThan(2);
    expect(t.missing).toBe(0);
  });
  it('Best Baked Salmon ≈ 457 kcal, 36 P, 29 F, 11 C, 6.7 g added sugar', () => {
    const t = totalsFor('r-best-baked', seed.bestBakedIngredientsForTests);
    const s = t.perServing;
    within(s.kcal, 457);
    within(s.protein, 36);
    within(s.fat, 29);
    within(s.carbs, 11, 10);
    within(s.added, 6.7);
  });
  it('Sun-dried Tomato Salmon ≈ 590–620 kcal depending on drained tomatoes', () => {
    const missing = totalsFor('r-sundried', seed.ingredients);
    expect(missing.missing).toBe(1);
    const lo = totalsFor('r-sundried', seed.ingredients, { 'r-sundried-i4': 110 }).perServing;
    const hi = totalsFor('r-sundried', seed.ingredients, { 'r-sundried-i4': 165 }).perServing;
    expect(lo.kcal).toBeGreaterThan(590 * 0.95);
    expect(hi.kcal).toBeLessThan(620 * 1.05);
    const mid = totalsFor('r-sundried', seed.ingredients, { 'r-sundried-i4': 135 }).perServing;
    within(mid.protein, 43.5);
    within(mid.fat, 43);
    expect(mid.carbs).toBeGreaterThan(10);
    expect(mid.carbs).toBeLessThan(13.5);
  });
  it('logging ½ of a 4-serving recipe = 2 servings of nutrients', () => {
    const t = totalsFor('r-dijon-pesto', seed.ingredients);
    const half = times(t.perServing, portionServings({ kind: 'fraction', value: 0.5 }, 4));
    expect(half.kcal).toBeCloseTo(t.total.kcal / 2, 6);
  });
});

describe('dietary and soluble fiber', () => {
  const base: Per100 = { kcal: 100, protein: 0, fat: 0, carbs: 20, sugar: 0, addedSugar: 0 };

  it('scales known fiber and soluble fiber', () => {
    const n = scale({ ...base, fiber: 10, solubleFiber: 4 }, 50);
    expect(n.fiber).toBe(5);
    expect(n.soluble).toBe(2);
    expect(n.unknownSolubleFiber).toBe(0);
    expect(n.unknownFiberItems).toBe(0);
  });

  it('keeps fiber with no soluble split separate instead of guessing', () => {
    const n = scale({ ...base, fiber: 10, solubleFiber: null }, 200);
    expect(n.fiber).toBe(20);
    expect(n.soluble).toBe(0);
    expect(n.unknownSolubleFiber).toBe(20);
    expect(solubleText(n)).toBe('unknown');
  });

  it('counts items with no fiber value, except foods with no carbs (which have none)', () => {
    expect(scale({ ...base, fiber: null }, 100).unknownFiberItems).toBe(1);
    const fish = scale({ ...base, carbs: 0 }, 170);
    expect(fish.unknownFiberItems).toBe(0);
    expect(fish.fiber).toBe(0);
    expect(fish.unknownSolubleFiber).toBe(0);
  });

  it('adds up across a day and shows "at least" when part of the soluble fiber is unknown', () => {
    const day = sum([scale({ ...base, fiber: 10, solubleFiber: 3 }, 100), scale({ ...base, fiber: 4 }, 100), scale({ ...base, fiber: null }, 50)]);
    expect(day.fiber).toBe(14);
    expect(day.soluble).toBe(3);
    expect(day.unknownSolubleFiber).toBe(4);
    expect(day.unknownFiberItems).toBe(1);
    expect(solubleText(day)).toBe('≥ 3 g');
    expect(fiberLine(day)).toBe('Fiber 14 g + unknown · soluble ≥ 3 g');
  });

  it('carries unknowns through a recipe used as an ingredient', () => {
    const t = recipeTotals([
      { per100: { ...base, fiber: 10, solubleFiber: 2 }, grams: 100 },
      { per100: { ...base, fiber: 6 }, grams: 100 },
      { per100: { ...base, fiber: null }, grams: 100 }
    ], 4);
    const per100 = recipePer100(t);
    const n = scale(per100, 150); // half the recipe
    expect(n.fiber).toBeCloseTo(8);
    expect(n.soluble).toBeCloseTo(1);
    expect(n.unknownSolubleFiber).toBeCloseTo(3);
    expect(n.unknownFiberItems).toBe(1);
    expect(times(t.perServing, 2).fiber).toBeCloseTo(8);
  });

  it('works out soluble fiber from total minus insoluble', () => {
    expect(solubleFrom(10, null, 7)).toBe(3);
    expect(solubleFrom(10, 4, 7)).toBe(4);
    expect(solubleFrom(0, null, null)).toBe(0);
    expect(solubleFrom(10, null, null)).toBeNull();
  });

  it('reads fiber from USDA and Open Food Facts', () => {
    const u = usdaToRow({ fdcId: 1, description: 'Oats', dataType: 'SR Legacy', foodNutrients: [
      { nutrientId: 1008, value: 379, unitName: 'KCAL' }, { nutrientId: 1005, value: 67.7 },
      { nutrientId: 1079, value: 10.1 }, { nutrientId: 1082, value: 4.4 }] });
    expect(u.fiber).toBe(10.1);
    expect(u.soluble_fiber).toBe(4.4);
    const o = offToRow({ product_name: 'Bran cereal', nutriments: { 'energy-kcal_100g': 330, carbohydrates_100g: 70, fiber_100g: 30, 'insoluble-fiber_100g': 26 } }, '123')!;
    expect(o.fiber).toBe(30);
    expect(o.soluble_fiber).toBe(4);
  });

  it('gives the starter recipes a small, known fiber value', () => {
    for (const id of ['r-dijon-pesto', 'r-best-baked', 'r-sundried']) {
      const t = totalsFor(id, id === 'r-best-baked' ? seed.bestBakedIngredientsForTests : seed.ingredients, id === 'r-sundried' ? { 'r-sundried-i4': 135 } : {});
      console.log(id, 'fiber/serving', t.perServing.fiber.toFixed(2), 'unknown items', t.perServing.unknownFiberItems);
      expect(t.perServing.fiber).toBeGreaterThan(0);
    }
  });
});

describe('label serving sizes in any unit', () => {
  it('converts mass units exactly', () => {
    expect(servingGrams(1, 'oz', null)).toEqual({ grams: 28.349523125, known: true });
    expect(servingGrams(30, 'g', null)).toEqual({ grams: 30, known: true });
  });
  it('uses the printed weight for volume or piece servings', () => {
    expect(servingGrams(2, 'tbsp', 32)).toEqual({ grams: 32, known: true });
    expect(servingGrams(1, 'slice', 28)).toEqual({ grams: 28, known: true });
  });
  it('falls back to a stand-in weight when none is printed', () => {
    expect(servingGrams(1, 'cup', null)).toEqual({ grams: 236.588, known: false });
    expect(servingGrams(1, 'piece', null)).toEqual({ grams: 100, known: false });
    expect(servingGrams(null, 'cup', null)).toBeNull();
  });
  it('logs a volume-only food correctly in other volume units', () => {
    // label: 1 cup (no weight) = 120 kcal; stored as a cup portion
    const s = servingGrams(1, 'cup', null)!;
    const portions = [{ label: '1 serving (1 cup)', amount: 1, unit: 'serving', grams: s.grams }, { label: '1 cup', amount: 1, unit: 'cup', grams: s.grams }];
    const kcalPer100 = (120 * 100) / s.grams;
    const half = toGrams(8, 'tbsp', portions); // 8 Tbsp = ½ cup
    expect(half.ok).toBe(true);
    expect(Math.round(((half as any).grams * kcalPer100) / 100)).toBe(60);
    const ml = toGrams(240, 'ml', portions);
    expect(Math.round(((ml as any).grams * kcalPer100) / 100)).toBe(122);
  });
  it('logs with the label weight when it was printed: 2 Tbsp (32 g) peanut butter', () => {
    const s = servingGrams(2, 'tbsp', 32)!;
    const portions = [{ label: '2 Tbsp', amount: 2, unit: 'tbsp', grams: s.grams }];
    expect((toGrams(1, 'tbsp', portions) as any).grams).toBe(16);
    expect((toGrams(1, 'tsp', portions) as any).grams).toBeCloseTo(5.33, 2);
  });
});

describe('correcting a scanned product from its package', () => {
  it('pre-fills the serving from the database text', () => {
    expect(servingFromRow({ serving_g: 240, serving_label: '1 portion (240 ml)' })).toEqual({ qty: 240, unit: 'ml' });
    expect(servingFromRow({ serving_g: 30, serving_label: '2 tbsp (30 g)' })).toEqual({ qty: 30, unit: 'g' });
    expect(servingFromRow({ serving_g: 250, serving_label: '1 cup (240 ml / 250 g)' })).toEqual({ qty: 250, unit: 'g' });
    expect(servingFromRow({ serving_g: null, serving_label: '' })).toEqual({ qty: null, unit: 'g' });
  });
});
