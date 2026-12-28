import { describe, expect, it } from 'vitest';
import { pieceFromPortions, portionsFromLabel, similarFoods, typicalDensity } from '../src/lib/weights';
import { toGrams } from '../src/lib/units';

const of = (t: string, g: number | null) => portionsFromLabel(t, g).map((p) => [p.amount, p.unit, p.grams]);

describe('weights from the package serving text', () => {
  it('reads cups, spoons, mL and pieces', () => {
    expect(of('2 tbsp (30 g)', 30)).toEqual([[2, 'tbsp', 30]]);
    expect(of('0.5 cup dry (40 g)', 40)).toEqual([[0.5, 'cup', 40]]);
    expect(of('1/4 cup (28 g)', 28)).toEqual([[0.25, 'cup', 28]]);
    expect(of('1 1/2 cups (45 g)', 45)).toEqual([[1.5, 'cup', 45]]);
    expect(of('½ cup (120 g)', 120)).toEqual([[0.5, 'cup', 120]]);
    expect(of('1 portion (240 ml)', 240)).toEqual([[240, 'ml', 240]]);
    expect(of('8 fl oz (240 ml)', 240)).toEqual([[8, 'floz', 240], [240, 'ml', 240]]);
    expect(of('3 PIECES (10 g)', 10)).toEqual([[3, 'piece', 10]]);
    expect(of('1 scoop (32 g)', 32)).toEqual([[1, 'piece', 32]]);
  });
  it('ignores weights, bare servings and impossible data', () => {
    expect(of('56g', 56)).toEqual([]);
    expect(of('1 serving', 30)).toEqual([]);
    expect(of('1 tbsp (240 g)', 240)).toEqual([]);
    expect(of('2 tbsp', null)).toEqual([]);
  });
  it('makes a cup of hummus work from a tablespoon serving', () => {
    const r = toGrams(2, 'cup', portionsFromLabel('2 tbsp (30 g)', 30));
    expect(r.ok && Math.round(r.grams)).toBe(480);
  });
});

describe('typical weights', () => {
  it('knows common kitchen foods', () => {
    const d = (n: string) => typicalDensity(n)?.density;
    expect(d('Rice vinegar')).toBe(1);
    expect(d('Oil, avocado')).toBe(0.92);
    expect(d('2% Reduced Fat Ultra-filtered Milk')).toBe(1.03);
    expect(d('Real Mayonnaise')).toBe(0.94);
    expect(d('Dijon Mustard')).toBe(1.05);
    expect(d('Sweet chili sauce')).toBe(1.08);
    expect(d('Peanut butter')).toBe(1.05);
    expect(d('Shredded parmesan cheese')).toBe(0.48);
    expect(d('Panko bread crumbs')).toBe(0.23);
  });
  it('does not guess for look-alikes', () => {
    for (const n of ['Milk chocolate', 'Grass Fed Whey Protein', 'Honey roasted peanuts', 'Water chestnuts', 'Sugar snap peas', 'Butter crackers', 'Tomatoes, sun-dried, packed in oil, drained', 'Powdered milk', 'Buttermilk pancake mix', 'Broccoli, raw', 'Butter lettuce', 'Milk, dry'])
      expect([n, typicalDensity(n)]).toEqual([n, null]);
  });
});

describe('similar USDA foods', () => {
  it('keeps the same kind of food and drops others', () => {
    const rows = ['Hummus, commercial', 'Bread, white, commercial', 'Hummus, home prepared'].map((name) => ({ name }));
    expect(similarFoods('Roasted Pine Nut Hummus', rows).map((r) => r.name)).toEqual(['Hummus, commercial', 'Hummus, home prepared']);
    expect(similarFoods('Broccoli, raw', [{ name: 'Tomatoes, raw' }])).toEqual([]);
    expect(similarFoods('Cherry tomatoes', [{ name: 'Cherries, sweet, raw' }, { name: 'Tomatoes, grape, raw' }])).toEqual([{ name: 'Tomatoes, grape, raw' }]);
  });
  it('finds the weight of one piece', () => {
    const p = [{ label: '1 cup', amount: 1, unit: 'cup', grams: 124 }, { label: '1 medium', amount: 1, unit: 'medium', grams: 196 }];
    expect(pieceFromPortions(p, 'medium')).toBe(196);
    expect(pieceFromPortions(p, 'piece')).toBe(196);
    expect(pieceFromPortions(p, 'clove')).toBeNull();
  });
});
