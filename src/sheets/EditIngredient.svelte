<script lang="ts">
  // Change a recipe ingredient (amount, food, or remove it), or add a new one when given a food.
  import { store, uid } from '../lib/store.svelte';
  import { prettyNumber } from '../lib/nutrition';
  import { parseIngredient } from '../lib/parse';
  import { fmtGrams, UNIT_LABEL } from '../lib/units';
  import Quantity from '../components/Quantity.svelte';
  import type { Food, IngredientRow } from '../lib/types';

  let { ingredient = null, recipeId = '', newFood = null }: {
    ingredient?: IngredientRow | null; recipeId?: string; newFood?: Food | null;
  } = $props();
  let food = $derived(ingredient ? store.food(ingredient.ref_type, ingredient.ref_id) : newFood);

  const start = initial();
  let qty = $state<number | null>(start.qty);
  let unit = $state(start.unit);
  let changed = $derived(Number(qty ?? 0) !== Number(start.qty ?? 0) || unit !== start.unit);
  let conv = $derived(food && qty && qty > 0 ? store.gramsFor(food, Number(qty), unit) : null);
  let grams = $derived(conv?.ok ? conv.grams : null);
  let kcal = $derived(food && grams != null ? Math.round((food.per100.kcal * grams) / 100) : null);
  let canSave = $derived(ingredient ? !qty || grams != null : grams != null);

  /** Start from the recipe's own wording ("2 Tbsp") when it still matches the saved weight. */
  function initial(): { qty: number | null; unit: string } {
    const f = ingredient ? store.food(ingredient.ref_type, ingredient.ref_id) : newFood;
    if (!f) return { qty: ingredient?.grams ?? null, unit: 'g' };
    const units = store.unitsFor(f);
    if (!ingredient) return { qty: null, unit: store.defaultUnit(f) };
    if (ingredient.grams == null) return { qty: null, unit: units.includes('oz') ? 'oz' : units[0] };
    const p = parseIngredient(ingredient.original_text);
    const u = p.unit ?? 'piece';
    if (p.amount && units.includes(u)) {
      const r = store.gramsFor(f, p.amount, u);
      if (r.ok && Math.abs(r.grams - ingredient.grams) <= Math.max(0.5, ingredient.grams * 0.02)) return { qty: Math.round(p.amount * 1000) / 1000, unit: u };
    }
    if (units.includes('g')) return { qty: Math.round(ingredient.grams * 10) / 10, unit: 'g' };
    const r = store.gramsFor(f, 1, units[0]);
    return { qty: r.ok ? Math.round((ingredient.grams / r.grams) * 100) / 100 : null, unit: units[0] };
  }
  const nameOf = (f: Food) => (f.brand ? `${f.name} (${f.brand})` : f.name);

  async function save() {
    if (!canSave) return;
    const text = qty && food ? `${prettyNumber(Number(qty))} ${UNIT_LABEL[unit] ?? unit} ${food.name}` : '';
    if (ingredient) {
      if (changed) {
        const flags = ingredient.flags.filter((f) => f !== 'weigh_on_log' && f !== 'weigh_each_log');
        await store.put('ingredients', { ...ingredient, grams, original_text: grams != null ? text : ingredient.original_text, flags: grams != null ? flags : [...flags, 'weigh_on_log'] });
      }
      store.closeSheet();
    } else if (food) {
      const sort = Math.max(0, ...store.ingredientsOf(recipeId).map((i) => i.sort)) + 1;
      await store.put('ingredients', {
        id: uid(), updated_at: 0, recipe_id: recipeId, ref_type: food.type, ref_id: food.id, name: nameOf(food),
        grams, original_text: text, answers: {}, flags: [], sort
      });
      store.closeAllSheets();
      store.showToast(`Added ${food.name}`);
    }
  }
  async function replaceWith(f: Food) {
    if (!ingredient) return;
    if (f.type === 'recipe' && store.recipeUses(f.id, ingredient.recipe_id)) { store.showToast('A recipe can’t contain itself'); return; }
    await store.put('ingredients', {
      ...ingredient, ref_type: f.type, ref_id: f.id, name: nameOf(f),
      flags: ingredient.flags.filter((x) => x !== 'scan_later')
    });
    store.closeAllSheets();
    store.showToast('Ingredient updated');
  }
  function scan() {
    store.openSheet('Scanner', { mode: 'barcode', onfood: replaceWith });
  }
  function search() {
    store.openSheet('AddFood', { mode: 'pick', query: ingredient!.name, title: 'Replace ingredient', onpick: replaceWith });
  }
  async function remove() {
    await store.removeIngredient(ingredient!);
    store.closeSheet();
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>{ingredient ? 'Cancel' : 'Back'}</button></div>
  <div class="title">{ingredient ? 'Ingredient' : 'Add ingredient'}</div>
  <div class="right"><button class="navbtn strong" disabled={!canSave} onclick={save}>{ingredient ? 'Save' : 'Add'}</button></div>
</div>
<div class="pad"><h2 class="t">{ingredient?.name ?? food?.name}</h2>
  <p class="small muted">{#if ingredient}“{ingredient.original_text}”{food ? ` · ${food.dataType}` : ''}{:else}{[food?.brand, food?.dataType].filter(Boolean).join(' · ')}{/if}</p></div>
<div class="section">
  <div class="section-header">For the whole recipe</div>
  {#if food}<Quantity {food} bind:qty bind:unit placeholder={ingredient && ingredient.grams == null ? 'weigh on log' : 'Amount'} />{/if}
  <div class="section-footer">
    {#if grams != null}{food?.weightKnown !== false ? `${fmtGrams(grams)} · ` : ''}{kcal} kcal<br />{/if}
    {#if ingredient && Object.keys(ingredient.answers ?? {}).length}Answers: {Object.entries(ingredient.answers).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(' · ')}{/if}
  </div>
</div>
{#if ingredient}
  <div class="section">
    <div class="group">
      <button class="row action left" onclick={scan}>Scan the package{ingredient.flags.includes('scan_later') ? ' (recommended)' : ''}</button>
      <button class="row action left" onclick={search}>Replace with another food</button>
      <button class="row destructive" onclick={remove}>Remove from recipe</button>
    </div>
  </div>
{/if}
<style>.t { margin: 4px 0; font-size: 22px; }</style>
