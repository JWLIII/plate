<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { round } from '../lib/nutrition';
  import { fmtGrams } from '../lib/units';
  import Icon from '../components/Icon.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';
  import type { CustomRow, OffRow, RefType } from '../lib/types';

  let { type, id }: { type: RefType; id: string } = $props();
  let food = $derived(store.food(type, id));
  let amounts = $derived(store.amountsFor(type, id));
  let newLabel = $state('');
  let newGrams = $state<number | null>(null);
  let addedPerServing = $state<number | null>(null);

  async function addAmount() {
    if (!newLabel.trim() || !newGrams) return;
    await store.addAmount(type, id, newLabel.trim(), newGrams);
    newLabel = ''; newGrams = null;
  }
  async function saveAdded() {
    if (addedPerServing == null || !food) return;
    const base = food.servingG || 100;
    const per100 = (addedPerServing * 100) / base;
    if (type === 'off') {
      const r = store.tables.off.find((x) => x.id === id) as OffRow;
      await store.put('off', { ...r, added_sugar: per100 });
    } else if (type === 'custom') {
      const r = store.tables.custom.find((x) => x.id === id) as CustomRow;
      await store.put('custom', { ...r, added_sugar: per100 });
    } else {
      const r = store.tables.usda.find((x) => x.id === id)!;
      await store.put('usda', { ...r, added_sugar: per100 });
    }
    addedPerServing = null;
    store.showToast('Added sugar saved');
  }
  const source = (t: RefType) => (t === 'usda' ? 'USDA FoodData Central' : t === 'off' ? 'Open Food Facts (ODbL)' : 'Entered from label');
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Back</button></div>
    <div class="right">
      <button class="icon-btn" aria-label="Favorite" onclick={() => store.toggleFavorite(type, id)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill={store.isFavorite(type, id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" /></svg>
      </button>
      {#if type === 'custom'}
        <button class="navbtn" onclick={() => store.openSheet('LabelEntry', { existing: store.tables.custom.find((x) => x.id === id) })}>Edit</button>
      {/if}
    </div>
  </div>

  {#if food}
    <h1 class="large-title t">{food.name}</h1>
    <div class="subtitle">{[food.brand, food.dataType, food.barcode].filter(Boolean).join(' · ')}</div>

    <div class="section">
      <div class="section-header">Per 100 g</div>
      <div class="group">
        <div class="row"><span class="main">Calories</span><span class="value">{round(food.per100.kcal)} kcal</span></div>
        <div class="row"><span class="main"><span class="dot bg-p"></span> Protein</span><span class="value">{round(food.per100.protein, 1)} g</span></div>
        <div class="row"><span class="main"><span class="dot bg-c"></span> Carbohydrate</span><span class="value">{round(food.per100.carbs, 1)} g</span></div>
        <div class="row"><span class="main"><span class="dot bg-f"></span> Fat</span><span class="value">{round(food.per100.fat, 1)} g</span></div>
        <div class="row"><span class="main">Total sugar</span><span class="value">{food.per100.sugar == null ? '—' : round(food.per100.sugar, 1) + ' g'}</span></div>
        <div class="row"><span class="main">Added sugar</span>
          <span class="value">{#if food.per100.addedSugar == null}<span class="badge warn">unknown</span>{:else}{round(food.per100.addedSugar, 1)} g{/if}</span></div>
      </div>
      <div class="section-footer">Source: {source(type)}{food.servingLabel ? ` · serving ${food.servingLabel}` : ''}</div>
    </div>

    {#if food.per100.addedSugar == null && type !== 'recipe'}
      <div class="section">
        <div class="section-header">Enter added sugar from the label</div>
        <div class="group">
          <label class="row"><span class="main">Added sugars per {food.servingG ? `serving (${fmtGrams(food.servingG)})` : '100 g'}</span>
            <input class="inline" type="number" inputmode="decimal" bind:value={addedPerServing} placeholder="g" /></label>
          <button class="row action" disabled={addedPerServing == null} onclick={saveAdded}>Save</button>
        </div>
      </div>
    {/if}

    <div class="section">
      <div class="section-header">My amounts</div>
      <div class="group">
        {#each amounts as a (a.id)}
          <SwipeRow ondelete={() => store.remove('amounts', a.id)}>
            <div class="row"><span class="main">{a.label}</span><span class="value">{fmtGrams(a.grams)} · {Math.round(food.per100.kcal * a.grams / 100)} kcal</span></div>
          </SwipeRow>
        {/each}
        <div class="row addrow">
          <input class="grow" placeholder="Name, e.g. 1 fillet" bind:value={newLabel} />
          <input class="g" type="number" inputmode="decimal" placeholder="grams" bind:value={newGrams} />
          <button class="navbtn strong" disabled={!newLabel.trim() || !newGrams} onclick={addAmount}>Add</button>
        </div>
      </div>
      <div class="section-footer">Your amounts appear first as big buttons whenever you add this food. Swipe left to delete one. They’re just for you.</div>
    </div>

    {#if food.portions.length}
      <div class="section">
        <div class="section-header">Household measures</div>
        <div class="group">
          {#each food.portions as p}<div class="row"><span class="main">{p.label}</span><span class="value">{fmtGrams(p.grams)}</span></div>{/each}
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
  .addrow .g { width: 70px; text-align: right; }
  .main .dot { margin-right: 6px; }
</style>
