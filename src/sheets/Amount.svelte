<script lang="ts">
  // Choose how much: my standard amounts first, then units, then a custom amount.
  import { store } from '../lib/store.svelte';
  import { fiberLine, macroSplit, prettyNumber, round, scale } from '../lib/nutrition';
  import { fmtGrams, isVolume, toGrams, UNIT_LABEL, VOLUME_ML } from '../lib/units';
  import type { Food, LogRow } from '../lib/types';
  import Icon from '../components/Icon.svelte';

  let { food, meal = 'breakfast', date = '', existing = null, mode = 'log', initialGrams = null, onpick }: {
    food: Food; meal?: string; date?: string; existing?: LogRow | null; mode?: 'log' | 'pick';
    initialGrams?: number | null; onpick?: (grams: number, label: string) => void;
  } = $props();

  let amounts = $derived(store.amountsFor(food.type, food.id));
  let qty = $state<number | null>(existing?.grams ?? initialGrams ?? null);
  // Foods entered from a label that gave only cups, mL or pieces have no known weight: hide grams and ounces.
  const wk = food.weightKnown !== false;
  const servingIdx = food.portions.findIndex((p) => p.unit === 'serving');
  let unit = $state(wk || servingIdx < 0 ? 'g' : `portion:${servingIdx}`);
  if (!wk && servingIdx >= 0 && qty != null) qty = Math.round((qty / food.portions[servingIdx].grams) * 100) / 100;
  let chosen = $state<string | null>(null); // standard amount id
  let chosenLabel = $state<string>(existing?.amount_label ?? '');
  let densityAnswer = $state<number | null>(null);
  let saveAs = $state(false);
  let saveLabel = $state('');

  // food-specific portions from USDA ("1 medium", "1 fillet")
  let portionUnits = $derived(food.portions.filter((p) => !['g', 'oz', 'cup', 'tbsp', 'tsp', 'ml', 'floz', 'l'].includes(p.unit)));
  const VOL = ['cup', 'tbsp', 'tsp', 'ml', 'floz'];
  const volumeServing = food.portions.some((p) => VOL.includes(p.unit));
  const UNITS = wk ? ['g', 'oz', ...VOL, 'piece'] : volumeServing ? VOL : [];

  let conv = $derived.by(() => {
    if (chosen) return { ok: true as const, grams: amounts.find((a) => a.id === chosen)?.grams ?? 0 };
    if (qty == null || !(qty > 0)) return null;
    if (unit.startsWith('portion:')) {
      const p = food.portions[Number(unit.slice(8))];
      return { ok: true as const, grams: (qty * p.grams) / p.amount };
    }
    return toGrams(qty, unit, food.portions, store.density(food.type, food.id), store.pieceWeight(food.type, food.id));
  });
  let grams = $derived(conv && conv.ok ? conv.grams : null);
  let n = $derived(grams != null ? scale(food.per100, grams) : null);
  let split = $derived(n ? macroSplit(n) : null);

  // Opening with first standard amount pre-selected (fewest taps), unless editing.
  $effect.pre(() => {
    if (!existing && initialGrams == null && amounts.length && chosen === null && qty === null) {
      chosen = amounts[0].id; chosenLabel = amounts[0].label;
    }
  });

  function pickAmount(id: string, label: string) { chosen = id; chosenLabel = label; }
  function pickUnit(u: string) { unit = u; chosen = null; if (qty == null) qty = u === 'g' ? 100 : 1; }

  function label(): string {
    if (chosen) { const a = amounts.find((x) => x.id === chosen)!; return wk ? `${a.label} (${fmtGrams(a.grams)})` : a.label; }
    if (unit === 'g') return fmtGrams(grams!);
    if (unit.startsWith('portion:')) { const p = food.portions[Number(unit.slice(8))]; return `${prettyNumber(qty!)} × ${p.label}`; }
    return `${prettyNumber(qty!)} ${UNIT_LABEL[unit] ?? unit}` + (wk ? ` (${fmtGrams(grams!)})` : '');
  }

  async function rememberDensity() {
    if (!densityAnswer || !conv || conv.ok || qty == null) return;
    if (conv.need === 'density') {
      // answer is grams for 1 of the chosen unit
      await store.rememberDensity(food.type, food.id, 'ml', densityAnswer / VOLUME_ML[unit]);
    } else {
      await store.rememberDensity(food.type, food.id, 'piece', densityAnswer);
    }
    densityAnswer = null;
  }

  async function done() {
    if (grams == null) return;
    const l = label();
    if (saveAs && saveLabel.trim()) await store.addAmount(food.type, food.id, saveLabel.trim(), round(grams, 1));
    if (mode === 'pick') { onpick?.(grams, l); return; }
    await store.logFood(food, grams, l, meal, date, existing ?? undefined);
    store.closeAllSheets();
    store.showToast(existing ? 'Updated' : `Added to ${store.mealName(meal)}`);
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>{mode === 'pick' ? 'Back' : 'Cancel'}</button></div>
  <div class="title">{existing ? 'Edit' : 'Amount'}</div>
  <div class="right">
    <button class="icon-btn" aria-label="Favorite" onclick={() => store.toggleFavorite(food.type, food.id)}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill={store.isFavorite(food.type, food.id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" /></svg>
    </button>
  </div>
</div>

<div class="pad head">
  <div class="fname">{food.name}</div>
  <div class="small muted">{[food.brand, food.dataType].filter(Boolean).join(' · ')}</div>
</div>

{#if amounts.length}
  <div class="section">
    <div class="section-header">My amounts</div>
    <div class="chips">
      {#each amounts as a (a.id)}
        <button class="chip big" class:selected={chosen === a.id} onclick={() => pickAmount(a.id, a.label)}>
          <span>{a.label}</span><small>{wk ? fmtGrams(a.grams) + ' · ' : ''}{Math.round(scale(food.per100, a.grams).kcal)} kcal</small>
        </button>
      {/each}
    </div>
  </div>
{/if}

<div class="section">
  <div class="section-header">{amounts.length ? 'Or another amount' : 'How much?'}</div>
  <div class="group">
    <div class="row qty">
      <input type="number" inputmode="decimal" min="0" step="any" placeholder="Amount" value={chosen ? '' : qty ?? ''}
        oninput={(e) => { const v = parseFloat((e.target as HTMLInputElement).value); qty = Number.isFinite(v) ? v : null; chosen = null; }} />
      <span class="muted">{unit.startsWith('portion:') ? food.portions[Number(unit.slice(8))].label : UNIT_LABEL[unit] ?? unit}</span>
    </div>
  </div>
  <div class="chips units">
    {#each UNITS as u}
      <button class="chip" class:selected={!chosen && unit === u} onclick={() => pickUnit(u)}>{UNIT_LABEL[u]}</button>
    {/each}
    {#each portionUnits as p}
      {@const idx = food.portions.indexOf(p)}
      <button class="chip" class:selected={!chosen && unit === `portion:${idx}`} onclick={() => pickUnit(`portion:${idx}`)}>{p.label}</button>
    {/each}
  </div>

  {#if conv && !conv.ok}
    <div class="ask">
      <div>{conv.need === 'density' ? `How many grams is 1 ${UNIT_LABEL[unit]} of ${food.name}?` : `How many grams is 1 ${unit === 'piece' ? 'piece' : unit}?`}</div>
      <div class="small muted">I’ll ask once and remember it.</div>
      <div class="askrow">
        <input class="field" type="number" inputmode="decimal" placeholder="grams" bind:value={densityAnswer} />
        <button class="btn secondary" style="width:auto" onclick={rememberDensity} disabled={!densityAnswer}>Save</button>
      </div>
    </div>
  {/if}
</div>

{#if n && split}
  <div class="section">
    <div class="group preview">
      <div class="kcal"><span class="num">{Math.round(n.kcal)}</span> kcal {#if wk}<span class="muted small">· {fmtGrams(grams!)}</span>{/if}</div>
      <div class="macros small num">
        <span><span class="dot bg-p"></span> {round(n.protein, 1)} g protein</span>
        <span><span class="dot bg-c"></span> {round(n.carbs, 1)} g carbs</span>
        <span><span class="dot bg-f"></span> {round(n.fat, 1)} g fat</span>
      </div>
      <div class="small muted">
        {#if n.unknownItems}Added sugar unknown ({round(n.unknownSugar, 1)} g sugar){:else}Added sugar {round(n.added, 1)} g · natural {round(n.natural, 1)} g{/if}
      </div>
      <div class="small muted">{fiberLine(n)}</div>
    </div>
    {#if !chosen}
      <label class="saveas">
        <input type="checkbox" bind:checked={saveAs} /> Save as one of my amounts
      </label>
      {#if saveAs}<input class="field" placeholder="Name, e.g. “1 fillet” or “my bowl”" bind:value={saveLabel} />{/if}
    {/if}
  </div>
{/if}

<div class="pad">
  <button class="btn primary" disabled={grams == null || grams <= 0} onclick={done}>
    {mode === 'pick' ? 'Use this amount' : existing ? 'Save' : `Add to ${store.mealName(meal)}`}
  </button>
  {#if existing}
    <button class="btn plain" style="color:var(--danger)" onclick={() => { store.deleteEntries([existing!]); store.closeAllSheets(); }}>Delete entry</button>
  {/if}
  {#if mode === 'log' && !existing}
    <button class="btn plain small-btn" onclick={() => { store.closeSheet(); store.selectTab('log'); store.push('FoodDetail', { type: food.type, id: food.id }); store.closeAllSheets(); }}>
      Food details & my amounts <Icon name="next" size={16} />
    </button>
  {/if}
</div>

<style>
  .head { margin: 4px 0 18px; }
  .fname { font-size: 22px; font-weight: 700; line-height: 1.2; }
  .qty input { flex: 1; border: 0; outline: none; background: transparent; font-size: 22px; font-weight: 600; min-width: 0; }
  .units { margin-top: 10px; }
  .units .chip { min-height: 40px; }
  .ask { background: var(--card); border-radius: 12px; padding: 12px 14px; margin-top: 12px; }
  .askrow { display: flex; gap: 8px; margin-top: 8px; }
  .askrow .field { background: var(--card-2); }
  .preview { padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
  .kcal { font-size: 17px; } .kcal .num { font-size: 28px; font-weight: 700; }
  .macros { display: flex; gap: 14px; flex-wrap: wrap; }
  .macros span { display: inline-flex; align-items: center; gap: 5px; }
  .saveas { display: flex; align-items: center; gap: 8px; margin: 12px 4px 8px; font-size: 15px; min-height: 44px; }
  .saveas input { width: 20px; height: 20px; accent-color: var(--accent); }
  .small-btn { font-size: 15px; font-weight: 500; }
</style>
