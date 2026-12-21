import { describe, expect, it } from 'vitest';
import { moveStarterFoods } from '../src/lib/migrate';
import { seedTables } from '../src/lib/seed';
import type { Tables } from '../src/lib/types';

/** A phone set up before the fix: starter foods under the old IDs, with things pointing at them. */
function oldPhone(): Tables {
  const t = seedTables();
  const back = (id: string) => (id === '175167' ? '175168' : id === '169384' ? '168567' : id);
  t.usda = t.usda.map((r) => ({ ...r, id: back(r.id), fdc_id: Number(back(r.id)) }));
  t.ingredients = t.ingredients.map((i) => ({ ...i, ref_id: i.ref_type === 'usda' ? back(i.ref_id) : i.ref_id }));
  t.recipes = t.recipes.map((r) => (r.draft ? { ...r, draft: JSON.parse(JSON.stringify(r.draft).split('"175167"').join('"175168"')) } : r));
  const ref = { profile_id: 'p1', ref_type: 'usda' as const, ref_id: '175168', updated_at: 1 };
  t.log = [{ ...ref, id: 'l1', date: '2026-12-20', meal: 'dinner', name: 'Salmon', grams: 170, kcal: 354 } as any];
  t.amounts = [{ ...ref, id: 'a1', label: '1 fillet', grams: 170, sort: 1 } as any];
  t.favorites = [{ ...ref, id: 'f1' } as any];
  t.templates = [{ id: 't1', updated_at: 1, profile_id: 'p1', name: 'Fish night', meal: 'dinner',
    items: [{ ref_type: 'usda', ref_id: '175168', name: 'Salmon', grams: 170 }, { ref_type: 'usda', ref_id: '168462', name: 'Spinach', grams: 30 }] } as any];
  return t;
}

describe('moving starter foods to their real USDA IDs', () => {
  it('moves the foods and repoints everything that uses them', () => {
    const c = moveStarterFoods(oldPhone());
    const usda = c.usda!;
    expect(usda.find((r) => r.id === '175168')!.deleted).toBe(true);
    expect(usda.find((r) => r.id === '168567')!.deleted).toBe(true);
    const salmon = usda.find((r) => r.id === '175167')!;
    expect(salmon).toMatchObject({ fdc_id: 175167, kcal: 208, deleted: false });
    expect(usda.find((r) => r.id === '169384')).toMatchObject({ fdc_id: 169384, kcal: 213 });
    expect(c.ingredients!.map((i) => i.ref_id).sort()).toEqual(['169384', '175167', '175167']);
    // Best Baked Salmon starts as an unfinished draft; its salmon lives in the draft
    const draft = JSON.stringify(c.recipes!.find((r) => r.id === 'r-best-baked')!.draft);
    expect(draft).toContain('"175167"');
    expect(draft).not.toContain('"175168"');
    expect(c.log![0].ref_id).toBe('175167');
    expect(c.log![0].kcal).toBe(354); // logged values are untouched
    expect(c.amounts![0].ref_id).toBe('175167');
    expect(c.favorites![0].ref_id).toBe('175167');
    expect(c.templates![0].items.map((i) => i.ref_id)).toEqual(['175167', '168462']);
  });

  it('does nothing on a phone that is already fixed, or set up fresh', () => {
    expect(moveStarterFoods(seedTables())).toEqual({});
    const t = oldPhone();
    const c = moveStarterFoods(t);
    for (const [k, rows] of Object.entries(c)) {
      const cur = (t as any)[k] as any[];
      for (const r of rows as any[]) { const i = cur.findIndex((x) => x.id === r.id); if (i >= 0) cur[i] = r; else cur.push(r); }
    }
    expect(moveStarterFoods(t)).toEqual({});
  });

  it('leaves a real "cooked" salmon picked from USDA alone', () => {
    const t = seedTables();
    t.usda.push({ ...t.usda[0], id: '175168', fdc_id: 175168, name: 'Fish, salmon, Atlantic, farmed, cooked, dry heat', kcal: 206 });
    t.log = [{ id: 'l1', updated_at: 1, profile_id: 'p1', ref_type: 'usda', ref_id: '175168' } as any];
    expect(moveStarterFoods(t)).toEqual({});
  });
});
