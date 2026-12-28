<script lang="ts">
  // Enter a packaged food from its nutrition label. Saved as a shared custom Pantry item.
  import { store, uid } from '../lib/store.svelte';
  import { isSugarFood, prettyNumber, resolveAddedSugar } from '../lib/nutrition';
  import { isMass, servingGrams, SERVING_UNITS, UNIT_LABEL } from '../lib/units';
  import { servingFromRow } from '../lib/sources';
  import type { CustomRow, Food, OffRow, UsdaRow } from '../lib/types';

  let { barcode = '', name: initialName = '', existing = null, table = 'custom', onsaved }: {
    barcode?: string; name?: string; existing?: CustomRow | OffRow | UsdaRow | null;
    /** Where `existing` lives. 'off' and 'usda' correct a scanned product in place, so recipes using it update too. */
    table?: 'custom' | 'off' | 'usda'; onsaved?: (f: Food) => void;
  } = $props();

  const per = (v: number | null | undefined, g: number) => (v == null ? null : Math.round((v * g) / 100 * 100) / 100);
  const sg = existing?.serving_g ?? null;
  const old = existing as CustomRow | null;
  const code = barcode || (existing as CustomRow | null)?.barcode || (existing as UsdaRow | null)?.gtin || '';
  const guess = existing && !existing.serving_unit ? servingFromRow(existing) : null;
  let name = $state(existing?.name ?? initialName);
  let brand = $state(existing?.brand ?? '');
  // The serving as printed: an amount and a unit, plus its weight in grams when the label gives it.
  let servingQty = $state<number | null>(guess ? guess.qty : old ? (old.serving_qty ?? sg) : null);
  let servingUnit = $state(guess?.unit ?? (existing?.serving_unit || 'g'));
  let servingWeight = $state<number | null>(old && old.serving_unit && !isMass(old.serving_unit) && old.weight_known !== 0 ? sg : null);
  let custom = existing?.serving_label && (table !== 'custom' && guess ? true : !/^[\d.\/ ]+\s*(g|oz|mL|fl oz|cup|Tbsp|tsp|piece|slice)\b/.test(existing.serving_label));
  let servingLabel = $state(custom ? existing!.serving_label : '');
  let sv = $derived(servingGrams(num(servingQty), servingUnit, num(servingWeight)));
  function num(v: number | null): number | null { return v == null || (v as any) === '' ? null : Number(v); }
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

  let valid = $derived(!!name.trim() && !!sv && kcal != null && (kcal as any) !== '');

  function onPhoto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) photo = URL.createObjectURL(f);
  }

  async function save() {
    if (!valid) return;
    const servingG = sv!.grams;
    const k = 100 / servingG;
    const printed = `${prettyNumber(Number(servingQty))} ${UNIT_LABEL[servingUnit] ?? servingUnit}`;
    const shown = isMass(servingUnit) || !sv!.known ? printed : `${printed} (${prettyNumber(servingG)} g)`;
    const label = servingLabel.trim() || shown;
    const portions = [{ label: `1 serving (${label})`, amount: 1, unit: 'serving', grams: servingG }];
    if (!isMass(servingUnit)) portions.push({ label: printed, amount: Number(servingQty), unit: servingUnit, grams: servingG });
    const s = sugar == null || (sugar as any) === '' ? null : sugar * k;
    const isSugar = isSugarFood(name);
    const values = {
      name: name.trim(), brand: brand.trim(),
      kcal: kcal! * k, protein: (protein ?? 0) * k, fat: (fat ?? 0) * k, carbs: (carbs ?? 0) * k,
      sugar: s,
      added_sugar: resolveAddedSugar({ sugar: s, labelAdded: added == null || (added as any) === '' ? null : added * k, dataType: 'Label', isSugar, carbs: (carbs ?? 0) * k }),
      is_sugar: isSugar,
      fiber: blank(fiber) ? null : fiber! * k,
      soluble_fiber: blank(soluble) ? (!blank(fiber) && Number(fiber) === 0 ? 0 : null) : soluble! * k,
      serving_g: servingG, serving_label: label,
      serving_qty: Number(servingQty), serving_unit: servingUnit, weight_known: sv!.known ? 1 : 0,
      portions
    };
    let id: string;
    if (existing && table !== 'custom') {
      id = existing.id;
      const extra = table === 'off' ? { serving_kcal: Number(kcal) } : {};
      await store.put(table, { ...existing, ...values, ...extra, checked: 2 } as any);
    } else {
      id = existing?.id ?? uid();
      await store.put('custom', { id, updated_at: 0, barcode: code, ...values } as CustomRow);
    }
    const f = store.food(table, id)!;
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
    {#if code}<div class="row"><span class="main">Barcode</span><span class="value">{code}</span></div>{/if}
  </div>
</div>

<div class="section">
  <div class="section-header">Per serving, as printed</div>
  <div class="group">
    <div class="row"><span class="main">Serving size</span>
      <input class="inline qty" type="number" inputmode="decimal" bind:value={servingQty} placeholder="Amount" aria-label="Serving amount" />
      <select class="unit" bind:value={servingUnit} aria-label="Serving unit">
        {#each SERVING_UNITS as u}<option value={u}>{UNIT_LABEL[u]}</option>{/each}
      </select>
    </div>
    {#if !isMass(servingUnit)}
      <label class="row"><span class="main indent">Weight, if listed (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={servingWeight} placeholder="Optional" /></label>
    {/if}
    <label class="row"><span class="main">Serving name</span><input class="inline wide" bind:value={servingLabel} placeholder="Optional, e.g. 1 bar" /></label>
    <label class="row"><span class="main">Calories</span><input class="inline" type="number" inputmode="decimal" bind:value={kcal} placeholder="Required" /></label>
    <label class="row"><span class="main">Total fat (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={fat} /></label>
    <label class="row"><span class="main">Total carbohydrate (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={carbs} /></label>
    <label class="row"><span class="main indent">Dietary fiber (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={fiber} placeholder="If listed" /></label>
    <label class="row"><span class="main indent">Soluble fiber (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={soluble} placeholder="If listed" /></label>
    <label class="row"><span class="main">Total sugars (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={sugar} /></label>
    <label class="row"><span class="main">Added sugars (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={added} placeholder="If listed" /></label>
    <label class="row"><span class="main">Protein (g)</span><input class="inline" type="number" inputmode="decimal" bind:value={protein} /></label>
  </div>
  <div class="section-footer">{#if !isMass(servingUnit)}Many labels print the weight in brackets, like “2 Tbsp (30 g)”. Without it, you can still log this food in {['ml','floz','cup','tbsp','tsp'].includes(servingUnit) ? 'cups, Tbsp, tsp, mL or fl oz' : `servings or ${UNIT_LABEL[servingUnit]}s`}, just not in grams or ounces.<br />{/if}Leave “Added sugars” or a fiber line blank if the label doesn’t show it; Plate shows it as unknown instead of guessing. Many labels don’t list soluble fiber.</div>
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
  .inline.qty { width: 80px; }
  .unit { font: inherit; color: var(--accent); background: transparent; border: 0; padding: 0 4px; min-height: 44px; margin-left: 6px; }
  .photo { width: 100%; border-radius: 12px; margin-top: 10px; }
</style>
