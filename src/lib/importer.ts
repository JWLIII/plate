// Recipe import file (docs/recipe-import-schema.md) → interview drafts.
import { looksPackaged, parseIngredient } from './parse';
import { questionsFor, type Draft, type DraftLine, type Patch, type Question } from './interview';
import { normUnit } from './units';

export interface ImportResult {
  drafts: Draft[];
  errors: string[];
}

function toPatch(set: any): Patch {
  const p: Patch = {};
  if (!set || typeof set !== 'object') return p;
  if (typeof set.amount === 'number') p.amount = set.amount;
  if ('amount_max' in set || 'amountMax' in set) p.amountMax = set.amount_max ?? set.amountMax ?? null;
  if (typeof set.unit === 'string') p.unit = normUnit(set.unit) ?? set.unit;
  if (typeof set.food === 'string') p.food = set.food;
  if (typeof set.include === 'boolean') p.include = set.include;
  if (typeof set.grams === 'number') p.grams = set.grams;
  if (typeof set.multiply === 'number') p.multiply = set.multiply;
  if (set.scan === true) p.scan = true;
  if (typeof set.recipe === 'string') p.recipe = set.recipe;
  if (typeof set.usda_query === 'string') p.usda_query = set.usda_query;
  if (set.weigh_on_log === true) p.weigh_on_log = true;
  if (set.weigh_each_log === true) p.weigh_each_log = true;
  return p;
}

function toQuestion(q: any, i: number): Question | null {
  if (!q || typeof q.text !== 'string') return null;
  const kind = q.kind === 'number' || q.kind === 'weigh' ? 'number' : 'choice';
  const out: Question = { id: String(q.id ?? `q${i + 1}`), kind, text: q.text };
  if (kind === 'choice') {
    const opts = Array.isArray(q.options) ? q.options : [];
    out.options = opts.filter((o: any) => o && typeof o.label === 'string').map((o: any) => ({ label: o.label, set: toPatch(o.set) }));
    if (!out.options!.length) return null;
  } else {
    out.sets = q.sets === 'amount' ? 'amount' : 'grams';
    out.unit = typeof q.unit === 'string' ? q.unit : out.sets === 'grams' ? 'g' : undefined;
    if (q.later?.label) out.later = { label: q.later.label, set: toPatch(q.later.set) };
    else if (q.kind === 'weigh') out.later = { label: 'Weigh the first time I log it', set: { weigh_on_log: true } };
  }
  return out;
}

export function parseImport(text: string, recipes: { id: string; name: string }[] = []): ImportResult {
  const errors: string[] = [];
  let data: any;
  try { data = JSON.parse(text); } catch (e) {
    return { drafts: [], errors: ['That file is not valid JSON. Check it was copied completely.'] };
  }
  const list: any[] = Array.isArray(data) ? data : data?.recipes;
  if (!Array.isArray(list)) return { drafts: [], errors: ['No "recipes" list found in the file.'] };
  const drafts: Draft[] = [];
  list.forEach((r, ri) => {
    if (!r || typeof r.name !== 'string' || !Array.isArray(r.ingredients)) {
      errors.push(`Recipe ${ri + 1} is missing a name or ingredients; skipped.`);
      return;
    }
    const lines: DraftLine[] = r.ingredients.map((ing: any, i: number) => {
      const original = String(ing.original ?? ing.text ?? '');
      const parsed = parseIngredient(original || `${ing.amount ?? ''} ${ing.unit ?? ''} ${ing.food ?? ''}`);
      const amount = typeof ing.amount === 'number' ? ing.amount : parsed.amount;
      const amountMax = typeof ing.amount_max === 'number' ? ing.amount_max : (ing.amount_max === null ? null : parsed.amountMax);
      const unit = ing.unit ? normUnit(String(ing.unit)) ?? String(ing.unit).toLowerCase() : parsed.unit;
      const food = String(ing.food ?? parsed.food);
      const optional = typeof ing.optional === 'boolean' ? ing.optional : parsed.optional;
      const pFor = { ...parsed, amount, amountMax, unit, food, optional, packageGrams: ing.package_grams ?? parsed.packageGrams };
      const questions: Question[] = Array.isArray(ing.questions)
        ? ing.questions.map(toQuestion).filter(Boolean) as Question[]
        : questionsFor(pFor, String(r.directions ?? ''), recipes);
      return {
        key: `l${i + 1}`,
        original: original || `${amount ?? ''} ${unit ?? ''} ${food}`.trim(),
        amount, amountMax, unit,
        packageGrams: typeof ing.package_grams === 'number' ? ing.package_grams : parsed.packageGrams,
        food,
        alternatives: parsed.alternatives,
        optional,
        include: optional ? null : true,
        packaged: typeof ing.packaged === 'boolean' ? ing.packaged : looksPackaged(food),
        usdaQuery: typeof ing.usda_query === 'string' ? ing.usda_query : undefined,
        ref: null,
        flags: [],
        questions,
        answers: {},
        notes: String(ing.notes ?? parsed.note ?? ''),
        toTaste: parsed.toTaste
      } satisfies DraftLine;
    });
    drafts.push({
      version: 1,
      name: r.name.trim(),
      servings: typeof r.servings === 'number' && r.servings > 0 ? r.servings : null,
      source_file: String(r.source_file ?? ''),
      notes: String(r.notes ?? ''),
      directions: String(r.directions ?? ''),
      lines
    });
  });
  return { drafts, errors };
}
