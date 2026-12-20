<script lang="ts">
  // Enter a packaged food from its nutrition label. Saved as a shared custom Pantry item.
  import { store, uid } from '../lib/store.svelte';
  import { isSugarFood, resolveAddedSugar } from '../lib/nutrition';
  import type { CustomRow, Food } from '../lib/types';

  let { barcode = '', name: initialName = '', existing = null, onsaved }: {
    barcode?: string; name?: string; existing?: CustomRow | null; onsaved?: (f: Food) => void;
  } = $props();

  const per = (v: number | null | undefined, g: number) => (v == null ? null : Math.round((v * g) / 100 * 100) / 100);
  const sg = existing?.serving_g ?? null;
  let name = $state(existing?.name ?? initialName);
  let brand = $state(existing?.brand ?? '');
  let servingG = $state<number | null>(sg ?? null);
  let servingLabel = $state(existing?.serving_label ?? '');
  let kcal = $state<number | null>(sg ? per(existing!.kcal, sg) : null);
  let fat = $state<number | null>(sg ? per(existing!.fat, sg) : null);
  let carbs = $state<number | null>(sg ? per(existing!.carbs, sg) : null);
  let sugar = $state<number | null>(sg ? per(existing!.sugar, sg) : null);
  let added = $state<number | null>(sg ? per(existing!.added_sugar, sg) : null);
  let protein = $state<number | null>(sg ? per(existing!.protein, sg) : null);
  let fiber = $state<number | null>(sg ? per(existing!.fiber, sg) : null);
  let soluble = $state<number | null>(sg ? per(existing!.soluble_fiber, sg) : null);
  const blank = (v: number | null) => v == null || (v as any) === '';
  let photo = $state<string | null>(null);

  let valid = $derived(!!name.trim() && !!servingG && servingG > 0 && kcal != null);

  function onPhoto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) photo = URL.createObjectURL(f);
  }

  async function save() {
    if (!valid) return;
    const k = 100 / servingG!;
    const s = sugar == null || (sugar as any) === '' ? null : sugar * k;
    const isSugar = isSugarFood(name);
    const row: CustomRow = {
      id: existing?.id ?? uid(), updated_at: 0, name: name.trim(), brand: brand.trim(), barcode: existing?.barcode ?? barcode,
      kcal: kcal! * k, protein: (protein ?? 0) * k, fat: (fat ?? 0) * k, carbs: (carbs ?? 0) * k,
      sugar: s,
      added_sugar: resolveAddedSugar({ sugar: s, labelAdded: added == null || (added as any) === '' ? null : added * k, dataType: 'Label', isSugar, carbs: (carbs ?? 0) * k }),
      is_sugar: isSugar,
      fiber: blank(fiber) ? null : fiber! * k,
      soluble_fiber: blank(soluble) ? (!blank(fiber) && Number(fiber) === 0 ? 0 : null) : soluble! * k,
      serving_g: servingG, serving_label: servingLabel || `${servingG} g`,
      portions: [{ label: `1 serving (${servingLabel || servingG + ' g'})`, amount: 1, unit: 'serving', grams: servingG! }]
    };
    await store.put('custom', row);
    const f = store.food('custom', row.id)!;
    if (onsaved) onsaved(f); else store.closeSheet();
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">{existing ? 'Edit food' : 'From the label'}</div>
  <div class="right"><button class="navbtn strong" disabled={!valid} onclick={save}>Save</button></div>
</div>

<div class="section">
  <div class="group">
    <label class="row"><span class="main">Name</span><input class="inline wide" bind:value={name} placeholder="Required" /></label>
    <label class="row"><span class="main">Brand</span><input class="inline wide" bind:value={brand} placeholder="Optional" /></label>
    {#if barcode || existing?.barcode}<div class="row"><span class="main">Barcode</span><span class="value">{barcode || existing?.barcode}</span></div>{/if}
  </div>
</div>

<div class="section">
  <div class="section-header">Per serving, as printed</div>
  <div class="group">
    <label class="row"><span class="main">Serving size (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={servingG} placeholder="Required" /></label>
    <label class="row"><span class="main">Serving name</span><input class="inline wide" bind:value={servingLabel} placeholder="e.g. 1 tsp" /></label>
    <label class="row"><span class="main">Calories</span><input class="inline" type="number" inputmode="decimal" bind:value={kcal} placeholder="Required" /></label>
    <label class="row"><span class="main">Total fat (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={fat} /></label>
    <label class="row"><span class="main">Total carbohydrate (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={carbs} /></label>
    <label class="row"><span class="main indent">Dietary fiber (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={fiber} placeholder="If listed" /></label>
    <label class="row"><span class="main indent">Soluble fiber (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={soluble} placeholder="If listed" /></label>
    <label class="row"><span class="main">Total sugars (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={sugar} /></label>
    <label class="row"><span class="main">Added sugars (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={added} placeholder="If listed" /></label>
    <label class="row"><span class="main">Protein (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={protein} /></label>
  </div>
  <div class="section-footer">Leave “Added sugars” or a fiber line blank if the label doesn’t show it; Plate shows it as unknown instead of guessing. Many labels don’t list soluble fiber.</div>
</div>

<div class="section">
  <div class="group">
    <label class="row action left">
      📷 {photo ? 'Retake label photo' : 'Photograph the label (for reference)'}
      <input type="file" accept="image/*" capture="environment" onchange={onPhoto} hidden />
    </label>
  </div>
  {#if photo}<img class="photo" src={photo} alt="Nutrition label" />{/if}
  <div class="section-footer">The photo stays on this phone while you type; it isn’t uploaded.</div>
</div>

<style>
  .inline.wide { width: 60%; }
  .photo { width: 100%; border-radius: 12px; margin-top: 10px; }
</style>
