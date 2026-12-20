// The recipe "interview": turn ingredient lines into a draft, ask only the questions needed,
// one at a time, then produce ingredient rows. Pure logic; the UI lives in sheets/Interview.svelte.
import { looksPackaged, parseIngredient, stepMentions, type ParsedLine } from './parse';
import { prettyNumber } from './nutrition';
import { toGrams, UNIT_LABEL } from './units';
import type { IngredientRow, Portion, RefType } from './types';

export interface Patch {
  amount?: number;
  amountMax?: number | null;
  unit?: string | null;
  food?: string;
  include?: boolean;
  grams?: number;
  /** Multiply the amount (e.g. listed once, used twice). */
  multiply?: number;
  /** Open the barcode scanner for this ingredient. */
  scan?: boolean;
  /** Use an existing recipe as the ingredient (homemade pesto). Value: recipe id or exact name. */
  recipe?: string;
  /** Search USDA with this text instead of the food name. */
  usda_query?: string;
  /** Leave the weight empty and ask the first time the recipe is logged, then remember it. */
  weigh_on_log?: boolean;
  /** Ask for the weight every time the recipe is logged. */
  weigh_each_log?: boolean;
}

export interface Question {
  id: string;
  kind: 'choice' | 'number';
  text: string;
  options?: { label: string; set: Patch }[];
  /** For kind 'number': what the typed number sets (grams or amount). */
  sets?: 'grams' | 'amount';
  unit?: string;
  /** Extra button on a number question, e.g. "Weigh the first time I log it". */
  later?: { label: string; set: Patch };
}

export interface Ref {
  type: RefType;
  id: string;
  name: string;
}

export interface DraftLine {
  key: string;
  original: string;
  amount: number | null;
  amountMax: number | null;
  unit: string | null;
  packageGrams: number | null;
  food: string;
  alternatives: string[];
  optional: boolean;
  include: boolean | null;
  packaged: boolean;
  wantScan?: boolean;
  usdaQuery?: string;
  ref: Ref | null;
  /** undefined = not worked out yet; null = weigh on log. */
  grams?: number | null;
  flags: string[];
  questions: Question[];
  answers: Record<string, string>;
  notes?: string;
  toTaste?: boolean;
}

export interface Draft {
  version: 1;
  name: string;
  servings: number | null;
  source_file: string;
  notes?: string;
  directions?: string;
  lines: DraftLine[];
}

export interface Ctx {
  /** Existing recipes, for "homemade (use classic pesto)" questions. */
  recipes: { id: string; name: string }[];
  portionsOf(ref: Ref): Portion[];
  densityOf(ref: Ref): number | null;
  pieceOf(ref: Ref): number | null;
}

const amt = (n: number, unit: string | null) =>
  `${prettyNumber(n)}${unit ? ' ' + (UNIT_LABEL[unit] ?? unit) : ''}`;

/** Find an existing recipe whose name contains the food's key word (e.g. "pesto"). */
export function homemadeMatch(food: string, recipes: { id: string; name: string }[]) {
  const words = food.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !['basil', 'fresh', 'homemade', 'store', 'bought'].includes(w));
  return recipes.find((r) => words.some((w) => r.name.toLowerCase().includes(w)));
}

/** Questions for a freshly parsed line. */
export function questionsFor(p: ParsedLine, directions = '', recipes: { id: string; name: string }[] = []): Question[] {
  const qs: Question[] = [];
  if (p.amount != null && p.amountMax != null) {
    const mid = (p.amount + p.amountMax) / 2;
    qs.push({
      id: 'range', kind: 'choice',
      text: `Recipe says ${amt(p.amount, null)} to ${amt(p.amountMax, p.unit)} ${p.food}. How much do you use?`,
      options: [
        { label: amt(p.amount, p.unit), set: { amount: p.amount, amountMax: null } },
        { label: amt(mid, p.unit), set: { amount: mid, amountMax: null } },
        { label: amt(p.amountMax, p.unit), set: { amount: p.amountMax, amountMax: null } },
        { label: 'Weigh each time', set: { amountMax: null, weigh_each_log: true } }
      ]
    });
  }
  if (p.alternatives.length > 1) {
    qs.push({
      id: 'or', kind: 'choice',
      text: `${p.alternatives.map((a, i) => (i === 0 ? a[0].toUpperCase() + a.slice(1) : a)).join(' or ')}?`,
      options: p.alternatives.map((a) => ({ label: a[0].toUpperCase() + a.slice(1), set: { food: a } }))
    });
  }
  if (p.optional) {
    qs.push({
      id: 'optional', kind: 'choice', text: `Include the optional ${p.food}?`,
      options: [{ label: 'Yes', set: { include: true } }, { label: 'No', set: { include: false } }]
    });
  }
  const home = homemadeMatch(p.food, recipes);
  if (home) {
    qs.push({
      id: 'homemade', kind: 'choice', text: `${cap(p.food)}: homemade or store-bought?`,
      options: [
        { label: `Homemade (use ${home.name})`, set: { recipe: home.id } },
        { label: 'Store-bought (scan it)', set: { scan: true } }
      ]
    });
  }
  if (directions && p.amount != null && !/divided/i.test(p.original)) {
    const n = stepMentions(p.food, directions);
    if (n >= 2) {
      qs.push({
        id: 'used_twice', kind: 'choice',
        text: `${cap(p.food)} is listed once (${amt(p.amount, p.unit)}) but used in ${n} steps. Total used?`,
        options: [
          { label: amt(p.amount, p.unit), set: {} },
          { label: amt(p.amount * 2, p.unit), set: { multiply: 2 } }
        ]
      });
    }
  }
  if (p.drained && p.packageGrams) {
    qs.push({
      id: 'drained', kind: 'number', sets: 'grams', unit: 'g',
      text: `How much do the drained ${p.food} weigh? The ${amt(p.amount ?? 1, p.unit)} is ${Math.round(p.packageGrams)} g before draining. (Weigh once; I'll remember.)`,
      later: { label: 'Weigh the first time I log it', set: { weigh_on_log: true } }
    });
  }
  return qs;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function lineFromText(text: string, i: number, directions = '', recipes: { id: string; name: string }[] = []): DraftLine {
  const p = parseIngredient(text);
  return {
    key: `l${i + 1}`,
    original: p.original,
    amount: p.amount,
    amountMax: p.amountMax,
    unit: p.unit,
    packageGrams: p.packageGrams,
    food: p.food,
    alternatives: p.alternatives,
    optional: p.optional,
    include: p.optional ? null : true,
    packaged: looksPackaged(p.food),
    ref: null,
    flags: [],
    questions: questionsFor(p, directions, recipes),
    answers: {},
    notes: p.note,
    toTaste: p.toTaste
  };
}

export function draftFromText(name: string, servings: number | null, lines: string[], directions = '', recipes: Ctx['recipes'] = []): Draft {
  return {
    version: 1, name, servings, source_file: 'typed', directions,
    lines: lines.map((l, i) => lineFromText(l, i, directions, recipes))
  };
}

/** Apply an answer's patch to a line. */
export function applyPatch(line: DraftLine, set: Patch, recipes: Ctx['recipes'] = []): DraftLine {
  const l: DraftLine = { ...line, flags: [...line.flags] };
  if (set.amount !== undefined) l.amount = set.amount;
  if (set.amountMax !== undefined) l.amountMax = set.amountMax;
  if (set.unit !== undefined) l.unit = set.unit;
  if (set.food !== undefined) { l.food = set.food; l.ref = null; l.packaged = looksPackaged(set.food); }
  if (set.include !== undefined) l.include = set.include;
  if (set.multiply !== undefined && l.amount != null) l.amount *= set.multiply;
  if (set.grams !== undefined) l.grams = set.grams;
  if (set.usda_query !== undefined) l.usdaQuery = set.usda_query;
  if (set.scan) { l.wantScan = true; l.packaged = true; }
  if (set.recipe) {
    const r = recipes.find((x) => x.id === set.recipe || x.name.toLowerCase() === set.recipe!.toLowerCase());
    if (r) l.ref = { type: 'recipe', id: r.id, name: r.name };
  }
  if (set.weigh_on_log) { l.grams = null; if (!l.flags.includes('weigh_on_log')) l.flags.push('weigh_on_log'); }
  if (set.weigh_each_log) { l.grams = null; if (!l.flags.includes('weigh_each_log')) l.flags.push('weigh_each_log'); }
  return l;
}

export function answer(draft: Draft, lineKey: string, q: Question, label: string, set: Patch, recipes: Ctx['recipes'] = []): Draft {
  return {
    ...draft,
    lines: draft.lines.map((l) => {
      if (l.key !== lineKey) return l;
      const next = applyPatch(l, set, recipes);
      next.answers = { ...l.answers, [q.id]: label };
      return next;
    })
  };
}

export type Step =
  | { type: 'servings' }
  | { type: 'question'; line: DraftLine; question: Question }
  | { type: 'match'; line: DraftLine }
  | { type: 'grams'; line: DraftLine; need: 'density' | 'piece' | 'amount' }
  | { type: 'review' };

/** Grams for a line once its food is known, or what we still need to ask. */
export function resolveGrams(l: DraftLine, ctx: Ctx): { grams: number } | { need: 'density' | 'piece' | 'amount' } {
  if (l.grams !== undefined && l.grams !== null) return { grams: l.grams };
  if (!l.ref) return { need: 'amount' };
  if (l.amount == null) {
    if (l.toTaste) return { grams: 0 };
    return { need: 'amount' };
  }
  if (l.packageGrams && l.unit && ['jar', 'can', 'package', 'bag'].includes(l.unit)) return { grams: l.packageGrams };
  const unit = l.unit ?? 'piece';
  const r = toGrams(l.amount, unit, ctx.portionsOf(l.ref), ctx.densityOf(l.ref), ctx.pieceOf(l.ref));
  if (r.ok) return { grams: r.grams };
  return { need: r.need };
}

export function nextStep(draft: Draft, ctx: Ctx): Step {
  if (!draft.servings || draft.servings <= 0) return { type: 'servings' };
  for (const l of draft.lines) {
    for (const q of l.questions) {
      if (!(q.id in l.answers)) {
        if (q.id !== 'optional' && l.include === false) continue;
        return { type: 'question', line: l, question: q };
      }
    }
    if (l.include === false) continue;
    if (!l.ref) return { type: 'match', line: l };
    if (l.grams === null && (l.flags.includes('weigh_on_log') || l.flags.includes('weigh_each_log'))) continue;
    if (l.grams === undefined) {
      const g = resolveGrams(l, ctx);
      if ('need' in g) return { type: 'grams', line: l, need: g.need };
    }
  }
  return { type: 'review' };
}

/** Fill in grams that can be computed without asking. Call after each answer. */
export function settle(draft: Draft, ctx: Ctx): Draft {
  return {
    ...draft,
    lines: draft.lines.map((l) => {
      if (l.grams !== undefined || !l.ref || l.include === false) return l;
      const g = resolveGrams(l, ctx);
      return 'grams' in g ? { ...l, grams: g.grams } : l;
    })
  };
}

export function setRef(draft: Draft, lineKey: string, ref: Ref, flags: string[] = []): Draft {
  return {
    ...draft,
    lines: draft.lines.map((l) => (l.key === lineKey
      ? { ...l, ref, wantScan: false, flags: [...new Set([...l.flags.filter((f) => f !== 'scan_later'), ...flags])] }
      : l))
  };
}

export function setLine(draft: Draft, lineKey: string, patch: Partial<DraftLine>): Draft {
  return { ...draft, lines: draft.lines.map((l) => (l.key === lineKey ? { ...l, ...patch } : l)) };
}

/** Ingredient rows for a finished draft. */
export function toIngredients(draft: Draft, recipeId: string, ctx: Ctx, now = Date.now()): IngredientRow[] {
  const rows: IngredientRow[] = [];
  let sort = 0;
  for (const l of draft.lines) {
    if (l.include === false || !l.ref) continue;
    let grams: number | null = null;
    if (l.grams !== undefined) grams = l.grams;
    else {
      const g = resolveGrams(l, ctx);
      grams = 'grams' in g ? g.grams : null;
    }
    sort++;
    rows.push({
      id: `${recipeId}-${l.key}`, updated_at: now, recipe_id: recipeId,
      ref_type: l.ref.type, ref_id: l.ref.id, name: l.ref.name, grams,
      original_text: l.original, answers: l.answers, flags: l.flags, sort
    });
  }
  return rows;
}

export function openQuestionCount(draft: Draft): number {
  let n = draft.servings ? 0 : 1;
  for (const l of draft.lines) {
    if (l.include === false) continue;
    n += l.questions.filter((q) => !(q.id in l.answers)).length;
    if (!l.ref) n++;
  }
  return n;
}
