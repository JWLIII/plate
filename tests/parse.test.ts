import { describe, expect, it } from 'vitest';
import { parseIngredient, parseNumber, splitRecipeText } from '../src/lib/parse';
import { answer, draftFromText, nextStep, setRef, settle, toIngredients, type Ctx } from '../src/lib/interview';
import { parseImport } from '../src/lib/importer';
import { barcodeCandidates, expandUpcE, offToRow, usdaToRow } from '../src/lib/sources';

describe('numbers', () => {
  it('parses fractions', () => {
    expect(parseNumber('1½')).toBe(1.5);
    expect(parseNumber('1 1/2')).toBe(1.5);
    expect(parseNumber('¼')).toBe(0.25);
    expect(parseNumber('3/4')).toBe(0.75);
    expect(parseNumber('2.5')).toBe(2.5);
  });
});

describe('ingredient lines from the starter recipes', () => {
  it('1½ lb salmon fillets', () => {
    const p = parseIngredient('1½ lb salmon fillets');
    expect(p).toMatchObject({ amount: 1.5, unit: 'lb', food: 'salmon fillets' });
  });
  it('range: 1 to 1½ lb salmon', () => {
    const p = parseIngredient('1 to 1½ lb salmon');
    expect(p).toMatchObject({ amount: 1, amountMax: 1.5, unit: 'lb', food: 'salmon' });
  });
  it('3 Tbsp basil pesto', () => {
    expect(parseIngredient('3 Tbsp basil pesto')).toMatchObject({ amount: 3, unit: 'tbsp', food: 'basil pesto' });
  });
  it('½ tsp pink or kosher salt → alternatives', () => {
    const p = parseIngredient('½ tsp pink or kosher salt');
    expect(p.unit).toBe('tsp');
    expect(p.alternatives).toEqual(['pink salt', 'kosher salt']);
  });
  it('jar with net weight, drained', () => {
    const p = parseIngredient('1 jar (8.5 oz) sun-dried tomatoes, oil-packed, drained');
    expect(p.amount).toBe(1);
    expect(p.unit).toBe('jar');
    expect(Math.round(p.packageGrams!)).toBe(241);
    expect(p.food).toBe('sun-dried tomatoes');
    expect(p.drained).toBe(true);
  });
  it('optional lemon zest and juice', () => {
    const p = parseIngredient('Optional: zest and juice of 1 lemon');
    expect(p.optional).toBe(true);
    expect(p.amount).toBe(1);
    expect(p.food).toBe('lemon');
  });
  it('to taste', () => {
    const p = parseIngredient('black pepper, to taste');
    expect(p.amount).toBeNull();
    expect(p.toTaste).toBe(true);
    expect(p.food).toBe('black pepper');
  });
  it('splits a pasted recipe', () => {
    const r = splitRecipeText('Test Salmon\nServes 4\nIngredients\n1 lb salmon\n1 Tbsp oil\nDirections\nBake it.');
    expect(r).toMatchObject({ name: 'Test Salmon', servings: 4, ingredients: ['1 lb salmon', '1 Tbsp oil'], directions: 'Bake it.' });
  });
});

const ctx: Ctx = {
  recipes: [{ id: 'r-pesto', name: 'Classic basil pesto' }],
  portionsOf: (ref) => (ref.id === 'oil' ? [{ label: '1 tbsp', amount: 1, unit: 'tbsp', grams: 14 }] : []),
  densityOf: () => null,
  pieceOf: () => null
};

describe('question flow', () => {
  it('asks range, or, optional, homemade and used-twice questions', () => {
    const d = draftFromText('X', 4, [
      '1 to 1½ lb salmon',
      '4 oz blue cheese or feta',
      '1 lemon, optional',
      '3 Tbsp basil pesto',
      '1 Tbsp avocado oil',
      '1 jar (8.5 oz) sun-dried tomatoes, drained'
    ], 'Brush the salmon with avocado oil. Sauté the onion in avocado oil.', ctx.recipes);
    const ids = d.lines.map((l) => l.questions.map((q) => q.id));
    expect(ids).toEqual([['range'], ['or'], ['optional'], ['homemade'], ['used_twice'], ['drained']]);
    expect(d.lines[5].questions[0].kind).toBe('number');
  });

  it('walks to review, one step at a time', () => {
    let d = draftFromText('Y', null, ['1 to 1½ lb salmon', '2 Tbsp avocado oil', '3 Tbsp basil pesto'], '', ctx.recipes);
    expect(nextStep(d, ctx).type).toBe('servings');
    d = { ...d, servings: 4 };
    let s = nextStep(d, ctx);
    expect(s.type).toBe('question');
    if (s.type !== 'question') throw 0;
    d = answer(d, s.line.key, s.question, '1¼ lb', s.question.options![1].set);
    expect(d.lines[0].amount).toBe(1.25);
    s = nextStep(d, ctx);
    expect(s.type).toBe('match');
    d = settle(setRef(d, 'l1', { type: 'usda', id: '175168', name: 'Salmon' }), ctx);
    expect(Math.round(d.lines[0].grams!)).toBe(567);
    d = settle(setRef(d, 'l2', { type: 'usda', id: 'oil', name: 'Oil' }), ctx);
    expect(d.lines[1].grams).toBe(28);
    s = nextStep(d, ctx);
    expect(s.type).toBe('question'); // homemade pesto?
    if (s.type !== 'question') throw 0;
    d = answer(d, s.line.key, s.question, 'Homemade', s.question.options![0].set, ctx.recipes);
    expect(d.lines[2].ref).toMatchObject({ type: 'recipe', id: 'r-pesto' });
    s = nextStep(d, ctx);
    expect(s).toMatchObject({ type: 'grams', need: 'density' });
    d = { ...d, lines: d.lines.map((l) => (l.key === 'l3' ? { ...l, grams: 48 } : l)) };
    expect(nextStep(d, ctx).type).toBe('review');
    const rows = toIngredients(d, 'rx', ctx);
    expect(rows.map((r) => r.grams)).toEqual([d.lines[0].grams, 28, 48]);
  });

  it('weigh-on-log leaves grams empty and flags the ingredient', () => {
    let d = draftFromText('Z', 4, ['1 jar (8.5 oz) sun-dried tomatoes, drained'], '');
    const q = d.lines[0].questions[0];
    d = answer(d, 'l1', q, 'later', q.later!.set);
    d = setRef(d, 'l1', { type: 'usda', id: 't', name: 'Tomatoes' });
    expect(nextStep(d, ctx).type).toBe('review');
    const rows = toIngredients(d, 'rz', ctx);
    expect(rows[0].grams).toBeNull();
    expect(rows[0].flags).toContain('weigh_on_log');
  });
});

describe('import file', () => {
  it('reads recipes and their questions', () => {
    const json = JSON.stringify({
      schema: 'plate-recipes/1',
      recipes: [{
        name: 'Test', servings: 4, source_file: 'Recipes/test.pdf',
        ingredients: [
          { original: '1 to 1½ lb salmon', amount: 1, amount_max: 1.5, unit: 'lb', food: 'salmon',
            questions: [{ id: 'range', kind: 'choice', text: 'How much?', options: [{ label: '1 lb', set: { amount: 1, amount_max: null } }] }] },
          { original: '2 Tbsp Dijon mustard', amount: 2, unit: 'Tbsp', food: 'Dijon mustard', packaged: true }
        ]
      }, { bad: true }]
    });
    const r = parseImport(json);
    expect(r.drafts).toHaveLength(1);
    expect(r.errors).toHaveLength(1);
    expect(r.drafts[0].lines[0].questions[0].options![0].set).toEqual({ amount: 1, amountMax: null });
    expect(r.drafts[0].lines[1]).toMatchObject({ unit: 'tbsp', packaged: true });
  });
  it('rejects bad JSON kindly', () => {
    expect(parseImport('{nope').errors[0]).toMatch(/not valid JSON/);
  });
});

describe('sources', () => {
  it('expands UPC-E and lists barcode candidates', () => {
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(barcodeCandidates('012345678905')).toEqual(['012345678905', '0012345678905']);
  });
  it('reads USDA search and detail shapes, with Foundation energy ids', () => {
    const search = usdaToRow({ fdcId: 1, description: 'Spinach, raw', dataType: 'Foundation',
      foodNutrients: [{ nutrientId: 2047, value: 27, unitName: 'KCAL' }, { nutrientId: 1003, value: 2.9 },
        { nutrientId: 1004, value: 0.6 }, { nutrientId: 1005, value: 2.6 }, { nutrientId: 1063, value: 0.4 }] });
    expect(search).toMatchObject({ kcal: 27, protein: 2.9, sugar: 0.4, added_sugar: 0 });
    const detail = usdaToRow({ fdcId: 2, description: 'Granola', dataType: 'Branded', servingSize: 55, servingSizeUnit: 'g',
      householdServingFullText: '½ cup', foodNutrients: [
        { nutrient: { id: 1008, unitName: 'kcal' }, amount: 450 }, { nutrient: { id: 2000 }, amount: 20 },
        { nutrient: { id: 1235 }, amount: 15 }] });
    expect(detail).toMatchObject({ kcal: 450, sugar: 20, added_sugar: 15, serving_g: 55 });
    const kj = usdaToRow({ fdcId: 3, description: 'X', dataType: 'Foundation', foodNutrients: [{ nutrientId: 1062, value: 418.4, unitName: 'kJ' }] });
    expect(kj.kcal).toBeCloseTo(100);
  });
  it('maps an Open Food Facts product, unknown added sugar stays null', () => {
    const row = offToRow({ product_name: 'Dijon Mustard', brands: 'Maille', serving_quantity: 5, serving_size: '1 tsp (5 g)',
      nutriments: { 'energy-kcal_100g': 151, proteins_100g: 7, fat_100g: 11, carbohydrates_100g: 3.5, sugars_100g: 1.7 } }, '3036810207923')!;
    expect(row).toMatchObject({ kcal: 151, brand: 'Maille', added_sugar: null, serving_g: 5 });
  });
});
