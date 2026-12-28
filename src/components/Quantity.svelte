<script lang="ts">
  // An amount in whatever unit you like, for one food. The parent reads grams with store.gramsFor().
  import { store } from '../lib/store.svelte';
  import { UNIT_LABEL } from '../lib/units';
  import WeightHelp from './WeightHelp.svelte';
  import type { Food } from '../lib/types';

  let { food, qty = $bindable(), unit = $bindable(), placeholder = 'Amount' }: {
    food: Food; qty: number | null; unit: string; placeholder?: string;
  } = $props();
  let units = $derived(store.unitsFor(food));
  let r = $derived(qty && qty > 0 ? store.gramsFor(food, Number(qty), unit) : null);
</script>

<div class="group">
  <div class="row">
    <span class="main">Amount</span>
    <input class="inline" type="number" inputmode="decimal" step="any" bind:value={qty} {placeholder} aria-label="Amount" />
    <select class="unit" bind:value={unit} aria-label="Unit">
      {#each units as u}<option value={u}>{UNIT_LABEL[u] ?? u}</option>{/each}
    </select>
  </div>
</div>
{#if r && !r.ok}<WeightHelp {food} need={r.need} {unit} />{/if}

<style>.unit { font: inherit; color: var(--accent); background: transparent; border: 0; padding: 0 4px; min-height: 44px; margin-left: 6px; }</style>
