import { describe, expect, it } from 'vitest';
import {
  isSugarFood, macroSplit, pctsValid, portionLabel, portionServings, prettyNumber, recipePer100, recipeTotals,
  resolveAddedSugar, scale, sum, targetGrams, times
} from '../src/lib/nutrition';
import { densityFromPortions, normUnit, portionsFromUsda, toGrams } from '../src/lib/units';
import * as seed from '../src/lib/seed';
import type { IngredientRow, Per100 } from '../src/lib/types';

const per100Of = (id: string): Per100 => {
  const u = seed.usda.find((f) => f.id === id)!;
  return { kcal: u.kcal, protein: u.protein, fat: u.fat, carbs: u.carbs, sugar: u.sugar, addedSugar: u.added_sugar };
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
  const salmon = per100Of('175168');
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
