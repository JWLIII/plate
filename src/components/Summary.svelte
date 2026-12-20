<script lang="ts">
  import Ring from './Ring.svelte';
  import MacroBar from './MacroBar.svelte';
  import Icon from './Icon.svelte';
  import { macroSplit, solubleText, targetGrams } from '../lib/nutrition';
  import type { Nutr, SettingsRow } from '../lib/types';
  import { store } from '../lib/store.svelte';

  let { totals, settings }: { totals: Nutr; settings: SettingsRow } = $props();
  let split = $derived(macroSplit(totals));
  let tg = $derived(targetGrams(settings.calorie_max, { protein: settings.protein_pct, carbs: settings.carbs_pct, fat: settings.fat_pct }));
</script>

<div class="section">
  <div class="group card">
    <div class="hero">
      <Ring value={totals.kcal} max={settings.calorie_max} />
      <div class="facts">
        <div><div class="small muted">Eaten</div><div class="n num">{Math.round(totals.kcal).toLocaleString()}</div></div>
        <div><div class="small muted">Daily max</div><div class="n num">{settings.calorie_max.toLocaleString()}</div></div>
        <button class="why small" onclick={() => store.openSheet('Info')}><Icon name="info" size={16} /> How it’s counted</button>
      </div>
    </div>
    <MacroBar label="Protein" cls="p" grams={totals.protein} kcal={split.proteinKcal} pct={split.proteinPct} targetPct={settings.protein_pct} targetGrams={tg.protein} />
    <MacroBar label="Carbs" cls="c" grams={totals.carbs} kcal={split.carbsKcal} pct={split.carbsPct} targetPct={settings.carbs_pct} targetGrams={tg.carbs} />
    <MacroBar label="Fat" cls="f" grams={totals.fat} kcal={split.fatKcal} pct={split.fatPct} targetPct={settings.fat_pct} targetGrams={tg.fat} />
    <div class="sugar">
      <div><span class="small muted">Added sugar</span><div class="num"><strong>{Math.round(totals.added)} g</strong></div></div>
      <div><span class="small muted">Natural sugar</span><div class="num"><strong>{Math.round(totals.natural)} g</strong></div></div>
      {#if totals.unknownItems > 0}
        <div class="unknown small"><span class="badge warn">{Math.round(totals.unknownSugar)} g unknown</span>
          <div class="muted">{totals.unknownItems} item{totals.unknownItems === 1 ? '' : 's'} without an added-sugar value</div></div>
      {/if}
    </div>
    <div class="sugar fiber">
      <div><span class="small muted">Fiber</span><div class="num"><strong>{Math.round(totals.fiber)} g</strong></div></div>
      <div><span class="small muted">Soluble fiber</span><div class="num"><strong>{solubleText(totals, 0)}</strong></div></div>
      {#if totals.unknownFiberItems > 0}
        <div class="unknown small"><span class="badge warn">fiber unknown</span>
          <div class="muted">{totals.unknownFiberItems} item{totals.unknownFiberItems === 1 ? '' : 's'} without a fiber value</div></div>
      {/if}
    </div>
  </div>
</div>

<style>
  .hero { display: flex; align-items: center; gap: 20px; padding: 18px 16px 8px; }
  .facts { display: flex; flex-direction: column; gap: 10px; }
  .n { font-size: 22px; font-weight: 600; }
  .why { color: var(--accent); display: inline-flex; align-items: center; gap: 4px; min-height: 32px; }
  .sugar { display: flex; gap: 24px; padding: 12px 16px 14px; border-top: 0.5px solid var(--sep); flex-wrap: wrap; align-items: flex-start; }
  .unknown { flex-basis: 100%; display: flex; gap: 8px; align-items: center; }
</style>
