// App state: local tables (IndexedDB copy of the Sheet), sync, navigation and all actions.
import { call, getConnection, ApiError, friendly } from './api';
import { clearSent, enqueue, getMeta, loadAll, outbox, putRows, setMeta, TABLES, type OutboxItem } from './db';
import {
  macroSplit, portionLabel, portionServings, recipePer100, recipeTotals, round, scale, sum, times, ZERO,
  type RecipeTotals
} from './nutrition';
import { seedTables, DEFAULT_MEALS } from './seed';
import { moveStarterFoods } from './migrate';
import { barcodeCandidates, offToRow, sameGtin, usdaToRow } from './sources';
import { densityFromPortions, fmtGrams, toGrams, VOLUME_ML } from './units';
import { pieceFromPortions, portionsFromLabel, similarFoods, typicalDensity } from './weights';
import type { Ref } from './interview';
import {
  JSON_FIELDS, NUMBER_FIELDS,
  type AmountRow, type CustomRow, type Food, type IngredientRow, type LogRow, type MealDef, type Nutr, type OffRow,
  type Per100, type PortionChoice, type ProfileRow, type RecipeRow, type RefType, type SettingsRow, type TableName,
  type Tables, type TemplateItem, type TemplateRow, type UsdaRow
} from './types';

// ------------------------------------------------------------------ helpers

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function isoDate(d = new Date()): string {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

export function dateLabel(iso: string): string {
  const today = isoDate();
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  if (iso === addDays(today, 1)) return 'Tomorrow';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

const refKey = (t: RefType, id: string) => `${t}:${id}`;

/** Server rows come back with numbers and JSON as text; turn them back into proper values. */
export function decodeRow(table: TableName, raw: any): any {
  const row: any = { ...raw };
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (NUMBER_FIELDS.has(k)) row[k] = v === '' || v === null || v === undefined ? null : Number(v);
  }
  row.deleted = raw.deleted === true || raw.deleted === 'TRUE' || raw.deleted === 'true';
  if ('is_sugar' in row) row.is_sugar = raw.is_sugar === true || raw.is_sugar === 'TRUE' || raw.is_sugar === 'true';
  for (const k of JSON_FIELDS[table] ?? []) {
    if (typeof row[k] === 'string') {
      try { row[k] = row[k] ? JSON.parse(row[k]) : null; } catch { row[k] = null; }
    }
  }
  for (const k of ['id', 'profile_id', 'ref_id', 'recipe_id', 'barcode', 'gtin', 'date', 'meal', 'name', 'brand']) {
    if (k in row && row[k] !== null && row[k] !== undefined) row[k] = String(row[k]);
  }
  if (table === 'ingredients' && !Array.isArray(row.flags)) row.flags = [];
  if (table === 'ingredients' && (!row.answers || typeof row.answers !== 'object')) row.answers = {};
  if (['usda', 'off', 'custom'].includes(table) && !Array.isArray(row.portions)) row.portions = [];
  if (table === 'templates' && !Array.isArray(row.items)) row.items = [];
  if (table === 'settings') {
    if (!Array.isArray(row.meals) || !row.meals.length) row.meals = DEFAULT_MEALS;
    if (!row.recipe_portions || typeof row.recipe_portions !== 'object') row.recipe_portions = {};
  }
  return row;
}

const empty = (): Tables => ({
  profiles: [], settings: [], usda: [], off: [], custom: [], amounts: [], recipes: [], ingredients: [],
  templates: [], log: [], favorites: [], densities: []
});

export type Tab = 'today' | 'log' | 'recipes' | 'settings';
export interface Page { key: number; view: string; props: Record<string, any> }
export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'unconfigured';

let pageKey = 1;

// ------------------------------------------------------------------ store

class Store {
  tables = $state.raw<Tables>(empty());
  ready = $state(false);
  profileId = $state<string | null>(localStorage.getItem('plate.profile'));
  connected = $state(!!getConnection());

  sync = $state<{ state: SyncState; pending: number; last: number; message: string }>({
    state: getConnection() ? 'idle' : 'unconfigured', pending: 0, last: 0, message: ''
  });

  tab = $state<Tab>('today');
  stacks = $state<Record<Tab, Page[]>>({ today: [], log: [], recipes: [], settings: [] });
  sheets = $state<Page[]>([]);
  toast = $state<{ text: string; action?: { label: string; run: () => void }; key: number } | null>(null);

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private syncing: Promise<void> | null = null;
  private resyncAfter = false;
  private indexCache = new WeakMap<object, Map<string, any>>();

  // ---------------------------------------------------------------- startup

  async init() {
    let data = await loadAll();
    const isNew = !(await getMeta<boolean>('seeded'));
    if (isNew) {
      const seed = seedTables();
      const items: OutboxItem[] = [];
      for (const t of TABLES) {
        const rows = seed[t] as any[];
        if (!rows.length) continue;
        await putRows(t, rows);
        rows.forEach((row) => items.push({ key: `${t}:${row.id}`, table: t, row }));
      }
      await enqueue(items);
      await setMeta('seeded', true);
      data = await loadAll();
    }
    const t = empty();
    for (const k of TABLES) (t as any)[k] = data[k] ?? [];
    this.tables = t;
    this.sync.pending = (await outbox()).length;
    this.ready = true;
    if (this.profileId && !this.profile) this.profileId = null;
    await this.fixStarterFoods();
    await this.fillFiber();

    window.addEventListener('online', () => this.scheduleSync(200));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.scheduleSync(300); });
    setInterval(() => { if (document.visibilityState === 'visible') this.scheduleSync(0); }, 60_000);
    this.scheduleSync(300);
  }

  // ---------------------------------------------------------------- indexes

  private index<T extends { id: string }>(rows: T[]): Map<string, T> {
    let m = this.indexCache.get(rows);
    if (!m) {
      m = new Map(rows.map((r) => [r.id, r]));
      this.indexCache.set(rows, m);
    }
    return m as Map<string, T>;
  }

  live<T extends { deleted?: boolean }>(rows: T[]): T[] {
    return rows.filter((r) => !r.deleted);
  }

  // ---------------------------------------------------------------- writes

  async put<K extends TableName>(table: K, input: Tables[K][number] | Tables[K][number][], opts: { silent?: boolean } = {}) {
    // $state.snapshot turns reactive proxies into plain objects that IndexedDB can store.
    const rows = (Array.isArray(input) ? input : [input]).map((r) => ({ ...($state.snapshot(r) as any), updated_at: Date.now() }));
    this.merge(table, rows);
    await putRows(table, rows);
    await enqueue(rows.map((row) => ({ key: `${table}:${row.id}`, table, row })));
    this.sync.pending = (await outbox()).length;
    if (!opts.silent) this.scheduleSync(1500);
    return rows;
  }

  async remove(table: TableName, ids: string | string[]) {
    const list = Array.isArray(ids) ? ids : [ids];
    const idx = this.index(this.tables[table] as any[]);
    const rows = list.map((id) => idx.get(id)).filter(Boolean).map((r: any) => ({ ...r, deleted: true }));
    if (rows.length) await this.put(table, rows as any);
  }

  private merge(table: TableName, rows: any[]) {
    const cur = this.tables[table] as any[];
    const idx = new Map(cur.map((r, i) => [r.id, i]));
    const next = cur.slice();
    for (const r of rows) {
      const i = idx.get(r.id);
      if (i === undefined) { idx.set(r.id, next.length); next.push(r); } else next[i] = r;
    }
    this.tables = { ...this.tables, [table]: next };
  }

  // ---------------------------------------------------------------- sync

  scheduleSync(delay = 1500) {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => this.runSync(), delay);
  }

  async runSync(): Promise<void> {
    if (!getConnection()) { this.sync.state = 'unconfigured'; return; }
    if (this.syncing) { this.resyncAfter = true; return this.syncing; }
    this.syncing = (async () => {
      this.sync.state = 'syncing';
      try {
        const pending = await outbox();
        const since = (await getMeta<number>('cursor')) ?? 0;
        const res = await call<{ rows: Partial<Record<TableName, any[]>>; cursor: number }>('sync', {
          since, changes: pending.map((p) => ({ table: p.table, row: p.row }))
        }, undefined, 60000);
        await clearSent(pending);
        const stillPending = new Set((await outbox()).map((o) => o.key));
        for (const t of TABLES) {
          const incoming = res.rows?.[t];
          if (!incoming?.length) continue;
          const idx = this.index(this.tables[t] as any[]);
          const accept = incoming.map((r) => decodeRow(t, r)).filter((r) => {
            if (stillPending.has(`${t}:${r.id}`)) return false; // a newer local edit is waiting to go up
            const mine = idx.get(r.id) as any;
            return !mine || (r.updated_at ?? 0) >= (mine.updated_at ?? 0);
          });
          if (accept.length) { this.merge(t, accept); await putRows(t, accept); }
        }
        if (TABLES.some((t) => res.rows?.[t]?.length)) { await this.fixStarterFoods(); await this.fillFiber(); }
        await setMeta('cursor', res.cursor);
        this.sync.pending = stillPending.size;
        this.sync.last = Date.now();
        this.sync.state = 'idle';
        this.sync.message = '';
        if (this.profileId && !this.profile) this.profileId = null;
      } catch (e) {
        const err = e as ApiError;
        this.sync.state = err.code === 'offline' || err.code === 'network' ? 'offline'
          : err.code === 'not_configured' ? 'unconfigured' : 'error';
        this.sync.message = err.message;
        if (this.sync.state === 'offline') this.scheduleSync(30_000);
      } finally {
        this.syncing = null;
        if (this.resyncAfter) { this.resyncAfter = false; this.scheduleSync(500); }
      }
    })();
    return this.syncing;
  }

  /**
   * Fiber arrived after launch: give the starter foods their fiber values, and work out fiber for
   * entries logged before then (those have no fiber_unknown_items). Other logged values stay as they were.
   */
  /** Move starter foods that were saved under the wrong USDA ID (see migrate.ts). */
  async fixStarterFoods() {
    const changes = moveStarterFoods(this.tables);
    for (const [table, rows] of Object.entries(changes)) {
      if (rows?.length) await this.put(table as TableName, rows as any, { silent: true });
    }
  }

  private fillingFiber = false;
  async fillFiber() {
    if (this.fillingFiber) return;
    this.fillingFiber = true;
    try {
      const idx = this.index(this.tables.usda);
      const foods = seedTables().usda.flatMap((seedRow) => {
        const cur = idx.get(seedRow.id);
        return cur && cur.fiber == null && seedRow.fiber != null
          ? [{ ...cur, fiber: seedRow.fiber, soluble_fiber: cur.soluble_fiber ?? seedRow.soluble_fiber }] : [];
      });
      if (foods.length) await this.put('usda', foods, { silent: true });
      const logs = this.live(this.tables.log).filter((l) => l.fiber_unknown_items == null).flatMap((l): LogRow[] => {
        let n: Nutr | null = null;
        if (l.ref_type === 'recipe') { if (this.recipe(l.ref_id)) n = this.recipePortion(l.ref_id, l.servings ?? 1); }
        else { const f = this.food(l.ref_type, l.ref_id); if (f && l.grams) n = scale(f.per100, l.grams); }
        if (!n) return [{ ...l, fiber: null, soluble_fiber: null, fiber_unknown_items: 1, soluble_unknown_g: 0 }];
        return [{ ...l, fiber: round(n.fiber, 2), soluble_fiber: round(n.soluble, 2), fiber_unknown_items: n.unknownFiberItems, soluble_unknown_g: round(n.unknownSolubleFiber, 2) }];
      });
      if (logs.length) await this.put('log', logs, { silent: true });
    } finally {
      this.fillingFiber = false;
    }
  }

  setConnected(v: boolean) {
    this.connected = v;
    this.sync.state = v ? 'idle' : 'unconfigured';
    if (v) this.scheduleSync(0);
  }

  // ---------------------------------------------------------------- navigation

  push(view: string, props: Record<string, any> = {}) {
    this.stacks[this.tab] = [...this.stacks[this.tab], { key: pageKey++, view, props }];
  }
  pop() {
    this.stacks[this.tab] = this.stacks[this.tab].slice(0, -1);
  }
  selectTab(t: Tab) {
    if (this.tab === t) this.stacks[t] = [];
    this.tab = t;
  }
  openSheet(view: string, props: Record<string, any> = {}) {
    this.sheets = [...this.sheets, { key: pageKey++, view, props }];
  }
  closeSheet() {
    this.sheets = this.sheets.slice(0, -1);
  }
  closeAllSheets() {
    this.sheets = [];
  }
  showToast(text: string, action?: { label: string; run: () => void }) {
    const key = pageKey++;
    this.toast = { text, action, key };
    setTimeout(() => { if (this.toast?.key === key) this.toast = null; }, action ? 5000 : 2500);
  }

  // ---------------------------------------------------------------- profiles & settings

  get profiles(): ProfileRow[] {
    return this.live(this.tables.profiles).sort((a, b) => a.sort - b.sort);
  }
  get profile(): ProfileRow | undefined {
    return this.profiles.find((p) => p.id === this.profileId);
  }
  get otherProfile(): ProfileRow | undefined {
    return this.profiles.find((p) => p.id !== this.profileId);
  }
  chooseProfile(id: string) {
    this.profileId = id;
    localStorage.setItem('plate.profile', id);
    this.stacks = { today: [], log: [], recipes: [], settings: [] };
    this.tab = 'today';
  }
  settingsFor(profileId: string | null = this.profileId): SettingsRow {
    const s = this.live(this.tables.settings).find((x) => x.profile_id === profileId);
    return s ?? {
      id: profileId ?? 'none', updated_at: 0, profile_id: profileId ?? '', calorie_max: 2000,
      protein_pct: 30, carbs_pct: 40, fat_pct: 30, meals: DEFAULT_MEALS, recipe_portions: {}
    };
  }
  get settings(): SettingsRow {
    return this.settingsFor();
  }
  get meals(): MealDef[] {
    return this.settings.meals?.length ? this.settings.meals : DEFAULT_MEALS;
  }
  mealName(id: string): string {
    return this.meals.find((m) => m.id === id)?.name ?? id;
  }

  // ---------------------------------------------------------------- foods

  food(type: RefType, id: string): Food | null {
    if (type === 'recipe') return this.recipeAsFood(id);
    const rows = type === 'usda' ? this.tables.usda : type === 'off' ? this.tables.off : this.tables.custom;
    const r = this.index(rows as any[]).get(id) as (UsdaRow | OffRow | CustomRow) | undefined;
    if (!r) return null;
    const known = type !== 'custom' || (r as CustomRow).weight_known !== 0;
    const portions = r.portions ?? [];
    // "2 tbsp (30 g)" on a package also tells us what a tablespoon weighs
    const printed = known ? portionsFromLabel(r.serving_label || '', r.serving_g).filter((x) => !portions.some((p) => p.unit === x.unit)) : [];
    return {
      type, id, name: r.name, brand: r.brand || '',
      per100: {
        kcal: r.kcal, protein: r.protein, fat: r.fat, carbs: r.carbs, sugar: r.sugar, addedSugar: r.added_sugar,
        fiber: r.fiber ?? null, solubleFiber: r.soluble_fiber ?? null
      },
      portions: [...portions, ...printed],
      servingG: r.serving_g, servingLabel: r.serving_label || '',
      weightKnown: known,
      dataType: type === 'usda' ? (r as UsdaRow).data_type : type === 'off' ? 'Open Food Facts' : 'Custom',
      barcode: type === 'off' ? (r as OffRow).barcode : type === 'custom' ? (r as CustomRow).barcode : (r as UsdaRow).gtin
    };
  }

  recipe(id: string): RecipeRow | undefined {
    return this.index(this.tables.recipes).get(id);
  }

  ingredientsOf(recipeId: string): IngredientRow[] {
    return this.live(this.tables.ingredients).filter((i) => i.recipe_id === recipeId).sort((a, b) => a.sort - b.sort);
  }

  per100Of(type: RefType, id: string, depth = 0): Per100 | null {
    if (type === 'recipe') {
      if (depth > 4) return null;
      return recipePer100(this.totals(id, {}, depth + 1));
    }
    return this.food(type, id)?.per100 ?? null;
  }

  /** Totals for a recipe. `overrides` supplies weights for weigh-on-log ingredients. */
  totals(recipeId: string, overrides: Record<string, number> = {}, depth = 0): RecipeTotals {
    const r = this.recipe(recipeId);
    const lines = this.ingredientsOf(recipeId).map((i) => ({
      per100: this.per100Of(i.ref_type, i.ref_id, depth) ?? { kcal: 0, protein: 0, fat: 0, carbs: 0, sugar: 0, addedSugar: 0 },
      grams: i.id in overrides ? overrides[i.id] : i.grams
    }));
    return recipeTotals(lines, r?.servings || 1);
  }

  recipeAsFood(id: string): Food | null {
    const r = this.recipe(id);
    if (!r) return null;
    const t = this.totals(id);
    const servingG = t.grams / (r.servings || 1);
    return {
      type: 'recipe', id, name: r.name, brand: '', per100: recipePer100(t),
      portions: servingG > 0 ? [{ label: '1 serving', amount: 1, unit: 'serving', grams: servingG }] : [],
      servingG, servingLabel: '1 serving', weightKnown: true, dataType: 'Recipe', barcode: ''
    };
  }

  density(type: RefType, id: string): number | null {
    const d = this.live(this.tables.densities).find((x) => x.ref_type === type && x.ref_id === id && x.unit === 'ml');
    if (d) return d.grams;
    const f = this.food(type, id);
    return f ? densityFromPortions(f.portions) : null;
  }

  pieceWeight(type: RefType, id: string): number | null {
    return this.live(this.tables.densities).find((x) => x.ref_type === type && x.ref_id === id && x.unit === 'piece')?.grams ?? null;
  }

  async rememberDensity(type: RefType, id: string, unit: 'ml' | 'piece', grams: number) {
    const existing = this.live(this.tables.densities).find((x) => x.ref_type === type && x.ref_id === id && x.unit === unit);
    await this.put('densities', { id: existing?.id ?? uid(), updated_at: 0, ref_type: type, ref_id: id, unit, grams });
  }

  /** Units this food can be entered in. A label with no printed weight can't be used by weight. */
  unitsFor(f: Food): string[] {
    const vol = ['cup', 'tbsp', 'tsp', 'floz', 'ml'];
    const own = f.portions.map((p) => p.unit);
    const base = f.type === 'recipe' ? ['serving', 'g', 'oz', 'lb']
      : f.weightKnown !== false ? ['oz', 'lb', 'g', ...vol, 'piece']
      : own.some((u) => vol.includes(u)) ? vol : [];
    return [...new Set([...base, ...own])];
  }

  /** The unit to start with: the package's serving, else ounces. */
  defaultUnit(f: Food): string {
    if (f.portions.some((p) => p.unit === 'serving')) return 'serving';
    const units = this.unitsFor(f);
    return units.includes('oz') ? 'oz' : units[0] ?? 'g';
  }

  gramsFor(f: Food, qty: number, unit: string) {
    return toGrams(qty, unit, f.portions, this.density(f.type, f.id), this.pieceWeight(f.type, f.id));
  }

  /** What 1 cup, Tbsp or piece of a food probably weighs, and where that comes from. */
  async estimateWeight(f: Food, need: 'density' | 'piece', unit: string): Promise<{ grams: number; source: string } | null> {
    if (need === 'density') {
      const t = typicalDensity(f.name);
      if (t) return { grams: t.density * VOLUME_ML[unit], source: `Typical for ${t.kind}` };
    }
    if (!this.connected) return null;
    try {
      const rows = similarFoods(f.name, (await this.searchUsda(f.name)).filter((x) => x.id !== f.id || f.type !== 'usda'));
      const details = await Promise.all(rows.map((x) => call<{ food: any }>('usda_food', { fdcId: x.fdc_id }).then((d) => usdaToRow(d.food)).catch(() => null)));
      for (const d of details) {
        if (!d) continue;
        const per = need === 'density' ? densityFromPortions(d.portions) : pieceFromPortions(d.portions, unit);
        if (per) return { grams: need === 'density' ? per * VOLUME_ML[unit] : per, source: `From USDA: ${d.name}` };
      }
    } catch { /* offline or USDA is down: ask instead */ }
    return null;
  }

  /** Is `target` the recipe itself or somewhere inside it? */
  recipeUses(id: string, target: string, depth = 0): boolean {
    if (id === target) return true;
    return depth < 6 && this.ingredientsOf(id).some((i) => i.ref_type === 'recipe' && this.recipeUses(i.ref_id, target, depth + 1));
  }

  async removeIngredient(i: IngredientRow) {
    await this.remove('ingredients', i.id);
    this.showToast(`Removed ${i.name}`, { label: 'Undo', run: () => { this.put('ingredients', { ...i, deleted: false }); } });
  }

  amountsFor(type: RefType, id: string): AmountRow[] {
    return this.live(this.tables.amounts)
      .filter((a) => a.profile_id === this.profileId && a.ref_type === type && a.ref_id === id)
      .sort((a, b) => a.sort - b.sort);
  }

  async addAmount(type: RefType, id: string, label: string, grams: number) {
    const n = this.amountsFor(type, id).length;
    await this.put('amounts', {
      id: uid(), updated_at: 0, profile_id: this.profileId!, ref_type: type, ref_id: id, label, grams, sort: n + 1
    });
  }

  isFavorite(type: RefType, id: string) {
    return this.live(this.tables.favorites).some((f) => f.profile_id === this.profileId && f.ref_type === type && f.ref_id === id);
  }

  async toggleFavorite(type: RefType, id: string) {
    const f = this.live(this.tables.favorites).find((x) => x.profile_id === this.profileId && x.ref_type === type && x.ref_id === id);
    if (f) await this.remove('favorites', f.id);
    else await this.put('favorites', { id: uid(), updated_at: 0, profile_id: this.profileId!, ref_type: type, ref_id: id });
  }

  get favorites(): Food[] {
    return this.live(this.tables.favorites)
      .filter((f) => f.profile_id === this.profileId)
      .map((f) => this.food(f.ref_type, f.ref_id))
      .filter(Boolean) as Food[];
  }

  /** Most recently logged distinct foods and recipes for this profile. */
  recents(limit = 12): { food: Food; last: LogRow }[] {
    const seen = new Set<string>();
    const out: { food: Food; last: LogRow }[] = [];
    const mine = this.live(this.tables.log).filter((l) => l.profile_id === this.profileId)
      .sort((a, b) => (b.date + String(b.updated_at)).localeCompare(a.date + String(a.updated_at)));
    for (const l of mine) {
      const k = refKey(l.ref_type, l.ref_id);
      if (seen.has(k)) continue;
      seen.add(k);
      const f = this.food(l.ref_type, l.ref_id);
      if (f) out.push({ food: f, last: l });
      if (out.length >= limit) break;
    }
    return out;
  }

  /** Search everything stored locally: Pantry first, then custom, cached USDA, recipes. */
  searchLocal(q: string, limit = 30): Food[] {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const match = (s: string) => { const t = s.toLowerCase(); return words.every((w) => t.includes(w)); };
    const out: Food[] = [];
    const add = (type: RefType, rows: any[]) => {
      for (const r of this.live(rows)) {
        if (match(`${r.name} ${r.brand ?? ''}`)) { const f = this.food(type, r.id); if (f) out.push(f); }
      }
    };
    add('off', this.tables.off);
    add('custom', this.tables.custom);
    add('usda', this.tables.usda);
    add('recipe', this.tables.recipes.filter((r) => r.status === 'ready'));
    return out.slice(0, limit);
  }

  async saveUsda(row: UsdaRow) {
    const existing = this.index(this.tables.usda).get(row.id);
    // keep the richer record (detail has portions)
    if (existing && existing.portions?.length && !row.portions?.length) return existing;
    await this.put('usda', row);
    return row;
  }

  async searchUsda(query: string, branded = false): Promise<UsdaRow[]> {
    const res = await call<{ foods: any[] }>('usda_search', {
      query, dataTypes: branded ? ['Branded'] : ['Foundation', 'SR Legacy'], pageSize: 25
    });
    return res.foods.map((f) => usdaToRow(f));
  }

  /** Fetch full detail (portions) for a USDA food and cache it. Falls back to the search result offline. */
  async fetchUsda(row: UsdaRow): Promise<UsdaRow> {
    const cached = this.index(this.tables.usda).get(row.id);
    if (cached && !cached.deleted && cached.portions?.length) return cached;
    try {
      const res = await call<{ food: any }>('usda_food', { fdcId: row.fdc_id });
      return await this.saveUsda(usdaToRow(res.food));
    } catch {
      return await this.saveUsda(row);
    }
  }

  /**
   * Barcode lookup: local Pantry → Open Food Facts → USDA Branded by GTIN.
   * Returns the food, or null if no source has it (then the label entry form opens).
   */
  async lookupBarcode(code: string): Promise<Food | null> {
    const cands = barcodeCandidates(code);
    const off = this.live(this.tables.off).find((r) => cands.some((c) => sameGtin(c, r.barcode)));
    if (off) return this.food('off', off.id);
    const custom = this.live(this.tables.custom).find((r) => r.barcode && cands.some((c) => sameGtin(c, r.barcode)));
    if (custom) return this.food('custom', custom.id);
    const usda = this.live(this.tables.usda).find((r) => r.gtin && cands.some((c) => sameGtin(c, r.gtin)));
    if (usda) return this.food('usda', usda.id);

    for (const c of cands) {
      const res = await call<{ found: boolean; product?: any }>('off_product', { barcode: c });
      if (res.found && res.product) {
        const row = offToRow(res.product, c);
        if (row) { await this.put('off', row); return this.food('off', row.id); }
      }
    }
    // USDA Branded is a fallback: if USDA is down, fall through to "enter from the label".
    const g = await call<{ found: boolean; food?: any }>('usda_gtin', { gtin: cands[0] }).catch(() => ({ found: false, food: undefined }));
    if (g.found && g.food) {
      const row = await this.saveUsda(usdaToRow(g.food));
      return this.food('usda', row.id);
    }
    return null;
  }

  /** The database row behind a packaged product (Open Food Facts or USDA Branded), else null. */
  packagedRow(type: RefType, id: string): OffRow | UsdaRow | null {
    if (type === 'off') return this.index(this.tables.off).get(id) ?? null;
    const u = type === 'usda' ? this.index(this.tables.usda).get(id) : undefined;
    return u?.data_type === 'Branded' ? u : null;
  }

  /** Database values can be wrong, so the first scan asks whether they match the package. */
  needsLabelCheck(f: Food): boolean {
    const r = this.packagedRow(f.type, f.id);
    return !!r && !r.checked;
  }

  async confirmLabel(f: Food) {
    const r = this.packagedRow(f.type, f.id);
    if (r) await this.put(f.type as 'off' | 'usda', { ...r, checked: 1 } as any);
  }

  // ---------------------------------------------------------------- log

  entries(date: string, profileId = this.profileId): LogRow[] {
    return this.live(this.tables.log).filter((l) => l.profile_id === profileId && l.date === date)
      .sort((a, b) => a.sort - b.sort || a.updated_at - b.updated_at);
  }

  entryNutr(l: LogRow): Nutr {
    const sugar = l.sugar ?? 0;
    const unknown = l.added_sugar == null;
    return {
      kcal: l.kcal, protein: l.protein, fat: l.fat, carbs: l.carbs, sugar,
      added: l.added_sugar ?? 0, natural: l.natural_sugar ?? 0,
      unknownSugar: unknown ? sugar : 0, unknownItems: unknown && sugar > 0 ? 1 : 0,
      fiber: l.fiber ?? 0,
      unknownFiberItems: l.fiber_unknown_items ?? (l.fiber == null ? 1 : 0),
      soluble: l.soluble_fiber ?? 0,
      unknownSolubleFiber: l.soluble_unknown_g ?? (l.soluble_fiber == null ? (l.fiber ?? 0) : 0)
    };
  }

  dayTotals(date: string, profileId = this.profileId): Nutr {
    return sum(this.entries(date, profileId).map((l) => this.entryNutr(l)));
  }

  /** The meal "Add to …" should point at: by time of day, moving on if that meal is already logged. */
  nextMeal(date: string): string {
    const meals = this.meals.map((m) => m.id);
    const entries = this.entries(date);
    const has = (m: string) => entries.some((e) => e.meal === m);
    if (date !== isoDate()) return meals.find((m) => !has(m)) ?? meals[0];
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    const byTime = h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snacks';
    let i = Math.max(0, meals.indexOf(byTime));
    if (meals.indexOf(byTime) < 0) i = Math.min(meals.length - 1, Math.floor((h / 24) * meals.length));
    if (!has(meals[i])) return meals[i];
    for (let j = i + 1; j < meals.length; j++) if (!has(meals[j])) return meals[j];
    return meals[i];
  }

  private nextSort(date: string, meal: string, profileId = this.profileId) {
    const e = this.entries(date, profileId).filter((x) => x.meal === meal);
    return e.length ? Math.max(...e.map((x) => x.sort)) + 1 : 1;
  }

  private entryFrom(base: Partial<LogRow>, n: Nutr): LogRow {
    const unknown = n.unknownItems > 0;
    return {
      id: uid(), updated_at: 0, profile_id: this.profileId!, date: isoDate(), meal: 'breakfast',
      ref_type: 'usda', ref_id: '', name: '', grams: null, servings: null, amount_label: '', sort: 1,
      ...base,
      kcal: round(n.kcal, 1), protein: round(n.protein, 2), fat: round(n.fat, 2), carbs: round(n.carbs, 2),
      sugar: round(n.sugar, 2),
      added_sugar: unknown ? null : round(n.added, 2),
      natural_sugar: unknown ? null : round(n.natural, 2),
      fiber: round(n.fiber, 2),
      soluble_fiber: round(n.soluble, 2),
      fiber_unknown_items: n.unknownFiberItems,
      soluble_unknown_g: round(n.unknownSolubleFiber, 2)
    } as LogRow;
  }

  async logFood(food: Food, grams: number, label: string, meal: string, date: string, existing?: LogRow) {
    const n = scale(food.per100, grams);
    const row = this.entryFrom({
      ...(existing ?? {}),
      id: existing?.id ?? uid(), profile_id: existing?.profile_id ?? this.profileId!, date, meal,
      ref_type: food.type, ref_id: food.id, name: food.brand ? `${food.name} (${food.brand})` : food.name,
      grams: round(grams, 1), servings: null, amount_label: label || fmtGrams(grams),
      sort: existing?.sort ?? this.nextSort(date, meal)
    }, n);
    await this.put('log', row);
    return row;
  }

  /** Nutrients for a recipe portion; `weights` fills weigh-on-log ingredients. */
  recipePortion(recipeId: string, servings: number, weights: Record<string, number> = {}): Nutr {
    return times(this.totals(recipeId, weights).perServing, servings);
  }

  async logRecipe(recipeId: string, choice: PortionChoice, meal: string, date: string, opts: { profileId?: string; weights?: Record<string, number>; existing?: LogRow } = {}) {
    const r = this.recipe(recipeId)!;
    const pid = opts.profileId ?? this.profileId!;
    const servings = portionServings(choice, r.servings);
    const n = this.recipePortion(recipeId, servings, opts.weights);
    const row = this.entryFrom({
      ...(opts.existing ?? {}),
      id: opts.existing?.id ?? uid(), profile_id: pid, date, meal, ref_type: 'recipe', ref_id: recipeId, name: r.name,
      grams: null, servings: round(servings, 4), amount_label: portionLabel(choice),
      sort: opts.existing?.sort ?? this.nextSort(date, meal, pid)
    }, n);
    await this.put('log', row);
    // remember this profile's choice for this recipe
    const s = this.settingsFor(pid);
    await this.put('settings', { ...s, id: s.id === 'none' ? pid : s.id, profile_id: pid, recipe_portions: { ...s.recipe_portions, [recipeId]: choice } }, { silent: true });
    return row;
  }

  async deleteEntries(rows: LogRow[]) {
    await this.remove('log', rows.map((r) => r.id));
    this.showToast(rows.length === 1 ? `Deleted ${rows[0].name}` : `Deleted ${rows.length} items`, {
      label: 'Undo',
      run: () => this.put('log', rows.map((r) => ({ ...r, deleted: false })))
    });
  }

  /** Copy entries to another day/meal, keeping each item's meal unless `toMeal` is given. */
  async copyEntries(rows: LogRow[], toDate: string, toMeal?: string) {
    const copies = rows.map((r, i) => ({
      ...r, id: uid(), date: toDate, meal: toMeal ?? r.meal, profile_id: this.profileId!,
      sort: this.nextSort(toDate, toMeal ?? r.meal) + i, deleted: false
    }));
    await this.put('log', copies);
    return copies;
  }

  async repeatMeal(fromDate: string, toDate: string, meal: string) {
    const rows = this.entries(fromDate).filter((e) => e.meal === meal);
    const copies = await this.copyEntries(rows, toDate);
    this.undoable(copies, `Added ${copies.length} item${copies.length === 1 ? '' : 's'} to ${this.mealName(meal)}`);
  }

  async repeatDay(fromDate: string, toDate: string) {
    const copies = await this.copyEntries(this.entries(fromDate), toDate);
    this.undoable(copies, `Copied ${copies.length} items, each in its own meal`);
  }

  private undoable(rows: LogRow[], text: string) {
    this.showToast(text, { label: 'Undo', run: () => this.remove('log', rows.map((r) => r.id)) });
  }

  // ---------------------------------------------------------------- templates

  templatesFor(meal?: string): TemplateRow[] {
    return this.live(this.tables.templates)
      .filter((t) => t.profile_id === this.profileId && (!meal || t.meal === meal))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveTemplate(name: string, meal: string, rows: LogRow[], existing?: TemplateRow) {
    const items: TemplateItem[] = rows.map((r) => ({
      ref_type: r.ref_type, ref_id: r.ref_id, name: r.name, grams: r.grams, servings: r.servings, amount_label: r.amount_label
    }));
    await this.put('templates', {
      id: existing?.id ?? uid(), updated_at: 0, profile_id: this.profileId!, meal, name, items
    });
  }

  async applyTemplate(t: TemplateRow, date: string, meal = t.meal) {
    const rows: LogRow[] = [];
    let sort = this.nextSort(date, meal);
    for (const it of t.items) {
      let n: Nutr | null = null;
      if (it.ref_type === 'recipe' && it.servings) n = this.recipePortion(it.ref_id, it.servings);
      else if (it.grams != null) {
        const p = this.per100Of(it.ref_type, it.ref_id);
        if (p) n = scale(p, it.grams);
      }
      if (!n) continue;
      rows.push(this.entryFrom({
        id: uid(), profile_id: this.profileId!, date, meal, ref_type: it.ref_type, ref_id: it.ref_id, name: it.name,
        grams: it.grams, servings: it.servings, amount_label: it.amount_label, sort: sort++
      }, n));
    }
    await this.put('log', rows);
    this.undoable(rows, `Logged ${t.name}`);
  }

  // ---------------------------------------------------------------- recipes

  get readyRecipes(): RecipeRow[] {
    return this.live(this.tables.recipes).filter((r) => r.status === 'ready').sort((a, b) => a.name.localeCompare(b.name));
  }
  get draftRecipes(): RecipeRow[] {
    return this.live(this.tables.recipes).filter((r) => r.status === 'needs_answers').sort((a, b) => a.name.localeCompare(b.name));
  }

  interviewCtx() {
    return {
      recipes: this.readyRecipes.map((r) => ({ id: r.id, name: r.name })),
      portionsOf: (ref: Ref) => this.food(ref.type, ref.id)?.portions ?? [],
      densityOf: (ref: Ref) => this.density(ref.type, ref.id),
      pieceOf: (ref: Ref) => this.pieceWeight(ref.type, ref.id)
    };
  }

  async replaceIngredients(recipeId: string, rows: IngredientRow[]) {
    const old = this.ingredientsOf(recipeId).filter((o) => !rows.some((r) => r.id === o.id));
    if (old.length) await this.remove('ingredients', old.map((o) => o.id));
    await this.put('ingredients', rows);
  }

  get recipeMacroSplit() {
    return macroSplit;
  }

  /** Ingredients whose weight must be entered when logging. */
  weighOnLog(recipeId: string) {
    return this.ingredientsOf(recipeId).filter((i) => i.grams == null || i.flags.includes('weigh_each_log'));
  }

  zero() {
    return { ...ZERO };
  }
}

export const store = new Store();
export { friendly };
