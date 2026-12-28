<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { round } from '../lib/nutrition';
  import { fmtGrams, toGrams, UNIT_LABEL } from '../lib/units';
  import Icon from '../components/Icon.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';
  import type { CustomRow, OffRow, RefType } from '../lib/types';

  let { type, id }: { type: RefType; id: string } = $props();
  let food = $derived(store.food(type, id));
  let amounts = $derived(store.amountsFor(type, id));
  let editable = $derived(type === 'custom' ? store.tables.custom.find((x) => x.id === id) ?? null : type === 'recipe' ? null : store.packagedRow(type, id));
  let checked = $derived(type === 'recipe' ? null : store.packagedRow(type, id)?.checked);
  let newLabel = $state('');
  let newGrams = $state<number | null>(null); // the amount typed, in newUnit
  let newUnit = $state('g');
  // Foods whose serving weight isn't known are shown per serving rather than per 100 g.
  let wk = $derived(food?.weightKnown !== false);
  let shown = $derived.by(() => {
    if (!food) return null;
    const f = wk || !food.servingG ? 1 : food.servingG / 100;
    const p = food.per100; const m = (v: number | null | undefined) => (v == null ? v : v * f);
    return { kcal: p.kcal * f, protein: p.protein * f, carbs: p.carbs * f, fat: p.fat * f, sugar: m(p.sugar), addedSugar: m(p.addedSugar), fiber: m(p.fiber), solubleFiber: m(p.solubleFiber) };
  });
  // Units you can save an amount in: the ones this food can convert to grams.
  let unitChoices = $derived.by(() => {
    if (!food) return [] as string[];
    const extra = [...new Set(food.portions.map((p) => p.unit))];
    const all = [...new Set([...(wk ? ['g', 'oz', 'lb'] : []), 'cup', 'tbsp', 'tsp', 'ml', 'floz', ...extra])];
    return all.filter((u) => conv(1, u) != null);
  });
  function conv(qty: number, u: string): number | null {
    if (!food) return null;
    const r = toGrams(qty, u, food.portions, store.density(type, id), store.pieceWeight(type, id));
    return r.ok ? r.grams : null;
  }
  let newG = $derived(newGrams ? conv(Number(newGrams), newUnit) : null);
  $effect(() => { if (unitChoices.length && !unitChoices.includes(newUnit)) newUnit = unitChoices[0]; });
  let entry = $state<Record<'added_sugar' | 'fiber' | 'soluble_fiber', number | null>>({ added_sugar: null, fiber: null, soluble_fiber: null });
  let missing = $derived(food && type !== 'recipe' ? {
    added_sugar: food.per100.addedSugar == null,
    fiber: food.per100.fiber == null && food.per100.carbs > 0,
    // whole foods have no label to read it from, so only offer soluble fiber for packaged items
    soluble_fiber: food.per100.solubleFiber == null && (food.per100.fiber ?? 1) > 0 && (type !== 'usda' || food.dataType === 'Branded')
  } : { added_sugar: false, fiber: false, soluble_fiber: false });
  const has = (v: number | null) => v != null && (v as any) !== '';

  async function addAmount() {
    if (!newLabel.trim() || !newG) return;
    await store.addAmount(type, id, newLabel.trim(), Math.round(newG * 10) / 10);
    newLabel = ''; newGrams = null;
  }
  /** Save the label values typed in (per serving, or per 100 g when there's no serving) as per-100 g values. */
  async function saveFromLabel() {
    if (!food) return;
    const base = food.servingG || 100;
    const patch: Record<string, number> = {};
    for (const k of ['added_sugar', 'fiber', 'soluble_fiber'] as const) {
      if (missing[k] && has(entry[k])) patch[k] = (Number(entry[k]) * 100) / base;
    }
    if (patch.fiber === 0 && !('soluble_fiber' in patch)) patch.soluble_fiber = 0;
    if (!Object.keys(patch).length) return;
    if (type === 'off') {
      const r = store.tables.off.find((x) => x.id === id) as OffRow;
      await store.put('off', { ...r, ...patch });
    } else if (type === 'custom') {
      const r = store.tables.custom.find((x) => x.id === id) as CustomRow;
      await store.put('custom', { ...r, ...patch });
    } else {
      const r = store.tables.usda.find((x) => x.id === id)!;
      await store.put('usda', { ...r, ...patch });
    }
    entry = { added_sugar: null, fiber: null, soluble_fiber: null };
    store.showToast('Saved from the label');
  }
  const fmtOpt = (v: number | null | undefined) => (v == null ? null : round(v, 1) + ' g');
  const source = (t: RefType) => (t === 'usda' ? 'USDA FoodData Central' : t === 'off' ? 'Open Food Facts (ODbL)' : 'Entered from label');
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Back</button></div>
    <div class="right">
      <button class="icon-btn" aria-label="Favorite" onclick={() => store.toggleFavorite(type, id)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill={store.isFavorite(type, id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" /></svg>
      </button>
      {#if editable}
        <button class="navbtn" onclick={() => store.openSheet('LabelEntry', { existing: editable, table: type })}>Edit</button>
      {/if}
    </div>
  </div>

  {#if food}
    <h1 class="large-title t">{food.name}</h1>
    <div class="subtitle">{[food.brand, food.dataType, food.barcode].filter(Boolean).join(' · ')}</div>

    <div class="section">
      <div class="section-header">{wk ? 'Per 100 g' : `Per serving (${food.servingLabel})`}</div>
      <div class="group">
        <div class="row"><span class="main">Calories</span><span class="value">{round(shown!.kcal)} kcal</span></div>
        <div class="row"><span class="main"><span class="dot bg-p"></span> Protein</span><span class="value">{round(shown!.protein, 1)} g</span></div>
        <div class="row"><span class="main"><span class="dot bg-c"></span> Carbohydrate</span><span class="value">{round(shown!.carbs, 1)} g</span></div>
        <div class="row"><span class="main"><span class="dot bg-f"></span> Fat</span><span class="value">{round(shown!.fat, 1)} g</span></div>
        <div class="row"><span class="main">Total sugar</span><span class="value">{shown!.sugar == null ? '—' : round(shown!.sugar, 1) + ' g'}</span></div>
        <div class="row"><span class="main">Added sugar</span>
          <span class="value">{#if shown!.addedSugar == null}<span class="badge warn">unknown</span>{:else}{round(shown!.addedSugar, 1)} g{/if}</span></div>
        <div class="row"><span class="main">Dietary fiber</span>
          <span class="value">{#if missing.fiber}<span class="badge warn">unknown</span>{:else}{fmtOpt(shown!.fiber ?? 0)}{/if}</span></div>
        <div class="row"><span class="main">Soluble fiber</span>
          <span class="value">{#if shown!.solubleFiber == null && (shown!.fiber ?? 1) > 0}<span class="badge warn">unknown</span>{:else}{fmtOpt(shown!.solubleFiber ?? 0)}{/if}</span></div>
      </div>
      <div class="section-footer">Source: {source(type)}{checked === 2 ? ', corrected from the package' : checked === 1 ? ', checked against the package' : ''}{food.servingLabel ? ` · serving ${food.servingLabel}` : ''}</div>
    </div>

    {#if missing.added_sugar || missing.fiber || missing.soluble_fiber}
      <div class="section">
        <div class="section-header">Fill in from the label · per {food.servingG ? `serving (${wk ? fmtGrams(food.servingG) : food.servingLabel})` : '100 g'}</div>
        <div class="group">
          {#if missing.fiber}
            <label class="row"><span class="main">Dietary fiber</span>
              <input class="inline" type="number" inputmode="decimal" bind:value={entry.fiber} placeholder="g" /></label>
          {/if}
          {#if missing.soluble_fiber}
            <label class="row"><span class="main">Soluble fiber</span>
              <input class="inline" type="number" inputmode="decimal" bind:value={entry.soluble_fiber} placeholder="g" /></label>
          {/if}
          {#if missing.added_sugar}
            <label class="row"><span class="main">Added sugars</span>
              <input class="inline" type="number" inputmode="decimal" bind:value={entry.added_sugar} placeholder="g" /></label>
          {/if}
          <button class="row action" disabled={!has(entry.fiber) && !has(entry.soluble_fiber) && !has(entry.added_sugar)} onclick={saveFromLabel}>Save</button>
        </div>
        <div class="section-footer">Fill in whatever the label shows and leave the rest blank. Labels often skip soluble fiber.</div>
      </div>
    {/if}

    <div class="section">
      <div class="section-header">My amounts</div>
      <div class="group">
        {#each amounts as a (a.id)}
          <SwipeRow ondelete={() => store.remove('amounts', a.id)}>
            <div class="row"><span class="main">{a.label}</span><span class="value">{wk ? fmtGrams(a.grams) + ' · ' : ''}{Math.round(food.per100.kcal * a.grams / 100)} kcal</span></div>
          </SwipeRow>
        {/each}
        <div class="row addrow">
          <input class="grow" placeholder="Name" bind:value={newLabel} />
          <input class="g" type="number" inputmode="decimal" placeholder="amount" bind:value={newGrams} aria-label="Amount" />
          <select class="unit" bind:value={newUnit} aria-label="Unit">
            {#each unitChoices as u}<option value={u}>{UNIT_LABEL[u] ?? u}</option>{/each}
          </select>
          <button class="navbtn strong" disabled={!newLabel.trim() || !newG} onclick={addAmount}>Add</button>
        </div>
      </div>
      <div class="section-footer">Your amounts appear first as big buttons whenever you add this food. Swipe left to delete one. They’re just for you. To use a unit not listed here, log the food once in that unit and tick “Save as one of my amounts”.</div>
    </div>

    {#if food.portions.length}
      <div class="section">
        <div class="section-header">Household measures</div>
        <div class="group">
          {#each food.portions as p}<div class="row"><span class="main">{p.label}</span><span class="value">{wk ? fmtGrams(p.grams) : ''}</span></div>{/each}
        </div>
      </div>
    {/if}
  {:else}
    <div class="empty">This food was removed.</div>
  {/if}
</div>

<style>
  .t { font-size: 28px; line-height: 1.2; }
  .addrow input { border: 0; background: transparent; outline: none; min-width: 0; }
  .addrow .grow { flex: 1; }
  .addrow .g { width: 64px; text-align: right; }
  .addrow .unit { font: inherit; color: var(--accent); background: transparent; border: 0; min-height: 44px; padding: 0 2px; }
  .main .dot { margin-right: 6px; }
</style>
