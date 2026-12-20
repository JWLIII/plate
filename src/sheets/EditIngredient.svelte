<script lang="ts">
  // Change a recipe ingredient: its weight, replace the food (search or scan), or remove it.
  import { store } from '../lib/store.svelte';
  import { fmtGrams } from '../lib/units';
  import type { Food, IngredientRow } from '../lib/types';
  let { ingredient }: { ingredient: IngredientRow } = $props();
  let grams = $state<number | null>(ingredient.grams);
  let food = $derived(store.food(ingredient.ref_type, ingredient.ref_id));

  async function saveGrams() {
    await store.put('ingredients', { ...ingredient, grams: grams && grams > 0 ? grams : null,
      flags: grams && grams > 0 ? ingredient.flags.filter((f) => f !== 'weigh_on_log') : ingredient.flags });
    store.closeSheet();
  }
  async function replaceWith(f: Food) {
    await store.put('ingredients', {
      ...ingredient, ref_type: f.type, ref_id: f.id, name: f.brand ? `${f.name} (${f.brand})` : f.name,
      flags: ingredient.flags.filter((x) => x !== 'scan_later')
    });
    store.closeAllSheets();
    store.showToast('Ingredient updated');
  }
  function scan() {
    store.openSheet('Scanner', { mode: 'barcode', onfood: replaceWith });
  }
  function search() {
    store.openSheet('AddFood', { mode: 'pick', query: ingredient.name, title: 'Replace ingredient', onpick: replaceWith });
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">Ingredient</div>
  <div class="right"><button class="navbtn strong" onclick={saveGrams}>Save</button></div>
</div>
<div class="pad"><h2 class="t">{ingredient.name}</h2><p class="small muted">“{ingredient.original_text}”{food ? ` · ${food.dataType}` : ''}</p></div>
<div class="section">
  <div class="group">
    <label class="row"><span class="main">Weight (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={grams} placeholder="weigh on log" /></label>
  </div>
  {#if Object.keys(ingredient.answers ?? {}).length}
    <div class="section-footer">Answers: {Object.entries(ingredient.answers).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(' · ')}</div>
  {/if}
</div>
<div class="section">
  <div class="group">
    <button class="row action left" onclick={scan}>Scan the package{ingredient.flags.includes('scan_later') ? ' (recommended)' : ''}</button>
    <button class="row action left" onclick={search}>Replace with another food</button>
    <button class="row destructive" onclick={async () => { await store.remove('ingredients', ingredient.id); store.closeSheet(); }}>Remove from recipe</button>
  </div>
</div>
<style>.t { margin: 4px 0; font-size: 22px; }</style>
