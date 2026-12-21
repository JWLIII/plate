// One-time data fixes that run on each phone at launch and after a sync. Each is safe to run again.
import type { TableName, Tables, UsdaRow } from './types';

/**
 * Two starter foods were saved under the wrong USDA ID (the values were right):
 * the salmon under "cooked, dry heat" and the oil-packed sun-dried tomatoes under plain "sun-dried".
 * Move them to their real IDs and repoint everything that refers to them.
 * Only rows that still carry the starter name are moved, so a real cooked-salmon pick is left alone.
 */
export const MOVED_STARTER_FOODS: { from: string; to: string; name: string }[] = [
  { from: '175168', to: '175167', name: 'Fish, salmon, Atlantic, farmed, raw' },
  { from: '168567', to: '169384', name: 'Tomatoes, sun-dried, packed in oil, drained' }
];

type Changes = Partial<{ [K in TableName]: Tables[K][number][] }>;

/** Work out the rows to write. Returns an empty object when there's nothing to do. */
export function moveStarterFoods(t: Tables): Changes {
  const out: Changes = {};
  const add = <K extends TableName>(k: K, rows: Tables[K][number][]) => {
    if (rows.length) (out as any)[k] = [...((out as any)[k] ?? []), ...rows];
  };
  for (const m of MOVED_STARTER_FOODS) {
    const old = t.usda.find((r) => r.id === m.from);
    if (!old || old.deleted || old.name !== m.name) continue;
    const usda: UsdaRow[] = [{ ...old, deleted: true }];
    const target = t.usda.find((r) => r.id === m.to);
    if (!target || target.deleted) usda.push({ ...old, id: m.to, fdc_id: Number(m.to), deleted: false });
    add('usda', usda);
    const repoint = <R extends { ref_type: string; ref_id: string; deleted?: boolean }>(rows: R[]) =>
      rows.filter((r) => !r.deleted && r.ref_type === 'usda' && r.ref_id === m.from).map((r) => ({ ...r, ref_id: m.to }));
    add('ingredients', repoint(t.ingredients));
    add('log', repoint(t.log));
    add('amounts', repoint(t.amounts));
    add('favorites', repoint(t.favorites));
    add('densities', repoint(t.densities));
    add('templates', t.templates
      .filter((r) => !r.deleted && r.items?.some((i) => i.ref_type === 'usda' && i.ref_id === m.from))
      .map((r) => ({ ...r, items: r.items.map((i) => (i.ref_type === 'usda' && i.ref_id === m.from ? { ...i, ref_id: m.to } : i)) })));
    add('recipes', t.recipes
      .filter((r) => !r.deleted && r.draft && JSON.stringify(r.draft).includes(`"${m.from}"`))
      .map((r) => ({ ...r, draft: JSON.parse(JSON.stringify(r.draft).split(`"${m.from}"`).join(`"${m.to}"`).split(`usda:${m.from}"`).join(`usda:${m.to}"`)) })));
  }
  return out;
}
