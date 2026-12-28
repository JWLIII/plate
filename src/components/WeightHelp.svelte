<script lang="ts">
  // "What does 1 cup of this weigh?" Looks it up and offers the answer; typing a weight is the fallback.
  import { store } from '../lib/store.svelte';
  import { fmtGrams, MASS_G, UNIT_LABEL, VOLUME_ML } from '../lib/units';
  import type { Food } from '../lib/types';

  let { food, need, unit, ondone }: { food: Food; need: 'density' | 'piece'; unit: string; ondone?: () => void } = $props();

  let est = $state<{ grams: number; source: string } | null>(null);
  let looking = $state(true);
  let typed = $state<number | null>(null);
  let typedUnit = $state('g');
  let one = $derived(`1 ${UNIT_LABEL[unit] ?? unit}`);

  $effect(() => {
    const [f, n, u] = [food, need, unit];
    let live = true;
    est = null; looking = true;
    store.estimateWeight(f, n, u).then((r) => { if (live) { est = r; looking = false; } });
    return () => { live = false; };
  });

  async function use(grams: number) {
    if (need === 'density') await store.rememberDensity(food.type, food.id, 'ml', grams / VOLUME_ML[unit]);
    else await store.rememberDensity(food.type, food.id, 'piece', grams);
    ondone?.();
  }
</script>

<div class="ask">
  {#if looking}
    <div class="muted">Looking up what {one} weighs…</div>
  {:else if est}
    <div><strong>{one} is about {fmtGrams(est.grams)}</strong></div>
    <div class="small muted">{est.source}</div>
    <button class="btn primary use" onclick={() => use(est!.grams)}>Use this</button>
    <div class="small muted">Or type the weight of {one}:</div>
  {:else}
    <div>What does {one} of {food.name} weigh?</div>
    <div class="small muted">I couldn’t find this one. Type it in g, oz or lb; I’ll remember it.</div>
  {/if}
  <div class="askrow">
    <input class="field" type="number" inputmode="decimal" placeholder="weight" aria-label={`Weight of ${one}`} bind:value={typed} />
    <select class="unit" bind:value={typedUnit} aria-label="Weight unit"><option value="g">g</option><option value="oz">oz</option><option value="lb">lb</option></select>
    <button class="btn secondary" style="width:auto" disabled={!typed || typed <= 0} onclick={() => use(Number(typed) * MASS_G[typedUnit])}>Save</button>
  </div>
</div>

<style>
  .ask { background: var(--card); border-radius: 12px; padding: 12px 14px; margin-top: 12px; }
  .use { margin: 10px 0; }
  .askrow { display: flex; gap: 8px; margin-top: 8px; }
  .askrow .field { background: var(--card-2); min-width: 0; }
  .unit { font: inherit; color: var(--accent); background: transparent; border: 0; min-height: 44px; }
</style>
