import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseImport } from '../src/lib/importer';

describe('docs/recipe-import-schema.md', () => {
  it('its full example imports cleanly', () => {
    const md = readFileSync('docs/recipe-import-schema.md', 'utf8');
    const blocks = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);
    const full = blocks.find((b) => b.includes('"recipes"') && b.includes('Sun-dried'))!;
    const r = parseImport(full, [{ id: 'r-pesto', name: 'Classic basil pesto' }]);
    expect(r.errors).toEqual([]);
    expect(r.drafts).toHaveLength(1);
    const lines = r.drafts[0].lines;
    expect(lines).toHaveLength(6);
    expect(lines[2].questions[0]).toMatchObject({ kind: 'number', sets: 'grams', later: { set: { weigh_on_log: true } } });
    expect(lines[2].packageGrams).toBe(241);
    expect(lines[4].questions[0].options![0].set).toEqual({ recipe: 'Classic basil pesto' });
    expect(lines[5]).toMatchObject({ optional: true, include: null });
  });
});
