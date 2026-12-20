// Parse a recipe ingredient line into amount, unit and food.
import { MASS_G, normUnit } from './units';

const UNICODE_FRAC: Record<string, number> = {
  '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8,
  '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875
};
const FRAC_CHARS = Object.keys(UNICODE_FRAC).join('');
const WORD_NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, half: 0.5, quarter: 0.25
};

// one number: "1", "1.5", "1/2", "1 1/2", "1½", "½"
const NUM = `(?:\\d+(?:\\.\\d+)?\\s*[${FRAC_CHARS}]|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|[${FRAC_CHARS}])`;

export function parseNumber(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (t in WORD_NUM) return WORD_NUM[t];
  let m = t.match(new RegExp(`^(\\d+(?:\\.\\d+)?)?\\s*([${FRAC_CHARS}])$`));
  if (m) return (m[1] ? parseFloat(m[1]) : 0) + UNICODE_FRAC[m[2]];
  m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return parseInt(m[1]) + parseInt(m[2]) / parseInt(m[3]);
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m) return parseInt(m[1]) / parseInt(m[2]);
  m = t.match(/^\d+(?:\.\d+)?$/);
  if (m) return parseFloat(t);
  return null;
}

export interface ParsedLine {
  original: string;
  amount: number | null;
  amountMax: number | null; // set for ranges like "1 to 1½ lb"
  unit: string | null; // normalised
  /** Net weight in grams from a parenthetical like "1 jar (8.5 oz)". */
  packageGrams: number | null;
  food: string;
  alternatives: string[]; // "blue cheese or feta" → ["blue cheese", "feta"]
  optional: boolean;
  toTaste: boolean;
  drained: boolean;
  note: string;
}

const UNIT_WORDS = 'cups?|c\\.?|tablespoons?|tbsps?|tbs\\.?|tbl\\.?|T|teaspoons?|tsps?|t|grams?|g|kilograms?|kg|ounces?|oz\\.?|pounds?|lbs?\\.?|lb\\.?|milliliters?|millilitres?|ml|liters?|litres?|l|fl\\.? ?oz|fluid ounces?|pinch(?:es)?|dash(?:es)?|cloves?|fillets?|filets?|slices?|cans?|jars?|packages?|pkgs?|bags?|bunch(?:es)?|heads?|sticks?|pieces?|handfuls?|large|medium|small|whole';

export function parseIngredient(line: string): ParsedLine {
  const original = line.trim();
  let s = original
    .replace(/^[-•*·▢☐\s]+/, '')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\s+/g, ' ');

  let optional = /\boptional\b/i.test(s) || /^\(optional\)/i.test(s);
  const toTaste = /\bto taste\b|\bas needed\b/i.test(s);
  const drained = /\bdrained\b/i.test(s);
  s = s.replace(/\(optional\)|,?\s*optional\b/gi, '').trim();

  // "zest and juice of 1 lemon" → treat as "1 lemon (zest and juice)"
  let note = '';
  const ofMatch = s.match(new RegExp(`^(.*?)\\bof\\s+(${NUM}|a|an|one|two|half)\\s+(.*)$`, 'i'));
  if (ofMatch && !/^\s*\d/.test(s)) {
    note = ofMatch[1].trim();
    s = `${ofMatch[2]} ${ofMatch[3]}`;
  }

  let amount: number | null = null;
  let amountMax: number | null = null;
  let unit: string | null = null;
  let packageGrams: number | null = null;

  const range = new RegExp(`^(${NUM}|a|an|one|two|three|four|half)(?:\\s*(?:-|to|or)\\s*(${NUM}))?\\s*`, 'i');
  const m = s.match(range);
  if (m) {
    amount = parseNumber(m[1]);
    if (m[2]) amountMax = parseNumber(m[2]);
    s = s.slice(m[0].length);
  }

  // parenthetical package size: "(8.5 oz)" or "(15-ounce)"
  const pkg = s.match(new RegExp(`^\\(?\\s*(${NUM})[\\s-]*(oz|ounce|ounces|g|grams?|lb|pounds?|ml)\\.?\\s*\\)?\\s*`, 'i'));
  if (pkg && amount != null) {
    const n = parseNumber(pkg[1]);
    const u = normUnit(pkg[2]);
    if (n != null && u && u in MASS_G) packageGrams = n * MASS_G[u];
    s = s.slice(pkg[0].length);
  }

  const um = s.match(new RegExp(`^(${UNIT_WORDS})(?=[\\s.,)]|$)\\.?\\s*(?:of\\s+)?`, ''));
  const umi = um ?? s.match(new RegExp(`^(${UNIT_WORDS})(?=[\\s.,)]|$)\\.?\\s*(?:of\\s+)?`, 'i'));
  if (umi) {
    const u = normUnit(umi[1]);
    if (u) { unit = u; s = s.slice(umi[0].length); }
  }

  // a second parenthetical after the unit: "1 jar (8.5 oz) sun-dried tomatoes"
  const pkg2 = s.match(new RegExp(`^\\(\\s*(${NUM})[\\s-]*(oz|ounce|ounces|g|grams?|lb|pounds?)\\.?\\s*\\)\\s*`, 'i'));
  if (pkg2) {
    const n = parseNumber(pkg2[1]);
    const u = normUnit(pkg2[2]);
    if (n != null && u && u in MASS_G) packageGrams = n * MASS_G[u] * (amount ?? 1);
    s = s.slice(pkg2[0].length);
  }

  // split notes after a comma or in brackets: "salmon fillets, skin removed"
  let food = s;
  const paren = food.match(/\(([^)]*)\)/);
  if (paren) { note = [note, paren[1]].filter(Boolean).join('; '); food = food.replace(paren[0], ' '); }
  const comma = food.indexOf(',');
  if (comma > 0) { note = [note, food.slice(comma + 1).trim()].filter(Boolean).join('; '); food = food.slice(0, comma); }
  food = food.replace(/\s+/g, ' ').replace(/\bto taste\b|\bas needed\b/gi, '').trim();
  if (/\boptional\b/i.test(note)) optional = true;

  // "salt and pepper" stays together; "blue cheese or feta" → alternatives
  let alternatives: string[] = [];
  if (/\s+or\s+/i.test(food)) {
    alternatives = food.split(/\s+or\s+/i).map((x) => x.trim()).filter(Boolean);
    // "pink or kosher salt": share the trailing noun
    if (alternatives.length === 2 && !alternatives[0].includes(' ')) {
      const tail = alternatives[1].split(' ').slice(1).join(' ');
      if (tail) alternatives[0] = `${alternatives[0]} ${tail}`;
    }
  }

  return { original, amount, amountMax, unit, packageGrams, food, alternatives, optional, toTaste, drained, note };
}

/** Packaged products worth scanning (brand-specific values matter). */
const PACKAGED = /\b(mustard|dijon|panko|bread ?crumbs|butter|sun[- ]dried|brown sugar|ketchup|mayo|mayonnaise|sauce|salsa|broth|stock|pasta|noodles|tortillas?|yogurt|cream cheese|crumbles|pesto|hummus|bacon|sausage|jam|syrup|dressing|tahini|peanut butter|coconut milk|canned|jarred)\b/i;

export function looksPackaged(food: string): boolean {
  return PACKAGED.test(food);
}

/** Split a pasted recipe into title, servings, ingredient lines and directions. */
export function splitRecipeText(text: string): { name: string; servings: number | null; ingredients: string[]; directions: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  let name = '';
  let servings: number | null = null;
  const ingredients: string[] = [];
  const directions: string[] = [];
  let mode: 'auto' | 'ing' | 'dir' = 'auto';
  for (const l of lines) {
    if (!l) continue;
    const sv = l.match(/\b(?:serves|servings|yield|makes)\s*:?\s*(\d+)/i);
    if (sv && !servings) { servings = parseInt(sv[1]); continue; }
    if (/^ingredients\b/i.test(l)) { mode = 'ing'; continue; }
    if (/^(directions|instructions|method|steps|preparation)\b/i.test(l)) { mode = 'dir'; continue; }
    if (!name && mode === 'auto' && !new RegExp(`^${NUM}`).test(l)) { name = l; continue; }
    if (mode === 'dir') { directions.push(l); continue; }
    const startsWithAmount = new RegExp(`^[-•*▢]?\\s*(${NUM}|a |an |one |two |half )`, 'i').test(l);
    if (mode === 'ing' || startsWithAmount || /\b(to taste|optional)\b/i.test(l)) ingredients.push(l);
    else if (mode === 'auto' && ingredients.length) directions.push(l);
  }
  return { name: name || 'New recipe', servings, ingredients, directions: directions.join('\n') };
}

/** How many direction steps mention this food (for "used in two steps" questions). */
export function stepMentions(food: string, directions: string): number {
  const key = food.toLowerCase().replace(/\b(fresh|chopped|minced|diced|large|small|medium)\b/g, '').trim().split(' ').slice(-2).join(' ');
  if (!key) return 0;
  const steps = directions.split(/\n|(?<=\.)\s+(?=[A-Z])/).filter(Boolean);
  return steps.filter((st) => st.toLowerCase().includes(key)).length;
}
