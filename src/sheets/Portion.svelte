<script lang="ts">
  // Log a recipe: 1 serving, ¼, ⅓, ½ of the recipe, or custom. Pre-selects my last choice.
  import { store } from '../lib/store.svelte';
  import { fiberLine, macroSplit, portionLabel, portionServings, prettyNumber, round } from '../lib/nutrition';
  import { MASS_G } from '../lib/units';
  import type { LogRow, PortionChoice } from '../lib/types';

  let { recipeId, meal: initialMeal = 'dinner', date = '', existing = null }: {
    recipeId: string; meal?: string; date?: string; existing?: LogRow | null;
  } = $props();

  let recipe = $derived(store.recipe(recipeId)!);
  let meal = $state(initialMeal);
  const presets: PortionChoice[] = [
    { kind: 'servings', value: 1 },
    { kind: 'fraction', value: 1 / 4 },
    { kind: 'fraction', value: 1 / 3 },
    { kind: 'fraction', value: 1 / 2 }
  ];
  const last = store.settings.recipe_portions?.[recipeId] ?? null;
  const fromExisting: PortionChoice | null = existing?.servings ? { kind: 'servings', value: existing.servings } : null;
  let choice = $state<PortionChoice | null>(fromExisting ?? last);
  let customMode = $state<'servings' | 'fraction'>('servings');
  let customText = $state('');

  // Weigh-on-log ingredients (e.g. drained sun-dried tomatoes)
  let toWeigh = $derived(store.weighOnLog(recipeId));
  let typedWeights = $state<Record<string, number | null>>({});
  let massUnit = $state('oz');
  let weights = $derived(Object.fromEntries(Object.entries(typedWeights).map(([k, v]) => [k, v ? Number(v) * MASS_G[massUnit] : null])) as Record<string, number | null>);
  let weighOk = $derived(toWeigh.every((i) => (weights[i.id] ?? 0) > 0));

  let other = $derived(store.otherProfile);
  let alsoOther = $state(false);
  let otherChoice = $derived<PortionChoice>(store.settingsFor(other?.id ?? null).recipe_portions?.[recipeId] ?? { kind: 'servings', value: 1 });

  const same = (a: PortionChoice | null, b: PortionChoice) => !!a && a.kind === b.kind && Math.abs(a.value - b.value) < 1e-6;
  let isCustom = $derived(!!choice && !presets.some((p) => same(choice, p)));

  let servings = $derived(choice ? portionServings(choice, recipe.servings) : 0);
  let w = $derived(Object.fromEntries(Object.entries(weights).filter(([, v]) => v && v > 0)) as Record<string, number>);
  let n = $derived(store.recipePortion(recipeId, servings, w));
  let split = $derived(macroSplit(n));

  function parseCustom(t: string): number | null {
    const s = t.trim();
    const m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m) return parseInt(m[1]) / parseInt(m[2]);
    const v = parseFloat(s);
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  function applyCustom() {
    const v = parseCustom(customText);
    if (v) choice = { kind: customMode, value: v };
  }

  async function log() {
    if (!choice || !weighOk) return;
    const remembered: Record<string, number> = {};
    // save drained weights for weigh-on-log (once) ingredients
    for (const i of toWeigh) {
      const g = weights[i.id]!;
      remembered[i.id] = g;
      if (!i.flags.includes('weigh_each_log')) {
        await store.put('ingredients', { ...i, grams: g, flags: i.flags.filter((f) => f !== 'weigh_on_log') });
      }
    }
    await store.logRecipe(recipeId, choice, meal, date, { weights: remembered, existing: existing ?? undefined });
    if (alsoOther && other && !existing) {
      await store.logRecipe(recipeId, otherChoice, meal, date, { profileId: other.id, weights: remembered });
    }
    store.closeAllSheets();
    store.showToast(alsoOther && other ? `Logged for you and ${other.name}` : existing ? 'Updated' : `Added to ${store.mealName(meal)}`);
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">{existing ? 'Edit portion' : 'Log recipe'}</div>
  <div class="right"></div>
</div>

<div class="pad head">
  <div class="fname">{recipe.name}</div>
  <div class="small muted">Makes {recipe.servings} servings · {Math.round(store.totals(recipeId, w).perServing.kcal)} kcal per serving</div>
</div>

{#if !existing}
  <div class="pad"><div class="segmented">
    {#each store.meals as m}<button class:on={meal === m.id} onclick={() => (meal = m.id)}>{m.name}</button>{/each}
  </div></div>
  <div class="spacer"></div>
{/if}

{#if toWeigh.length}
  <div class="section">
    <div class="section-header">Weigh first</div>
    <div class="group">
      {#each toWeigh as i (i.id)}
        <div class="row">
          <div class="main"><div class="name">{i.name}</div><div class="sub">{i.flags.includes('weigh_each_log') ? 'Weigh each time' : 'Weigh once; I’ll remember'}</div></div>
          <input class="inline" type="number" inputmode="decimal" placeholder="weight" bind:value={typedWeights[i.id]} />
          <select class="unit" bind:value={massUnit} aria-label="Weight unit"><option value="g">g</option><option value="oz">oz</option><option value="lb">lb</option></select>
        </div>
      {/each}
    </div>
    <div class="section-footer">{toWeigh[0].original_text}</div>
  </div>
{/if}

<div class="section">
  <div class="section-header">How much did you have?</div>
  <div class="chips">
    {#each presets as p}
      <button class="chip big" class:selected={same(choice, p)} onclick={() => (choice = p)}>
        <span>{p.kind === 'servings' ? '1 serving' : `${prettyNumber(p.value)} of the recipe`}</span>
        <small>{prettyNumber(portionServings(p, recipe.servings))} serving{portionServings(p, recipe.servings) === 1 ? '' : 's'} · {Math.round(store.recipePortion(recipeId, portionServings(p, recipe.servings), w).kcal)} kcal</small>
      </button>
    {/each}
  </div>
  <div class="custom">
    <div class="segmented">
      <button class:on={customMode === 'servings'} onclick={() => (customMode = 'servings')}>Servings</button>
      <button class:on={customMode === 'fraction'} onclick={() => (customMode = 'fraction')}>Fraction of recipe</button>
    </div>
    <div class="askrow">
      <input class="field" placeholder={customMode === 'servings' ? 'e.g. 1.5' : 'e.g. 2/5'} bind:value={customText} inputmode="decimal" onkeydown={(e) => e.key === 'Enter' && applyCustom()} />
      <button class="btn secondary" style="width:auto" onclick={applyCustom}>Use</button>
    </div>
    {#if isCustom && choice}<div class="small muted">Custom: {portionLabel(choice)}</div>{/if}
  </div>
  {#if !choice}<div class="section-footer">Pick a portion. Your choice is remembered for next time.</div>{/if}
</div>

{#if choice}
  <div class="section">
    <div class="group preview">
      <div class="kcal"><span class="num">{Math.round(n.kcal)}</span> kcal <span class="muted small">· {portionLabel(choice)}</span></div>
      <div class="macros small num">
        <span><span class="dot bg-p"></span> {round(n.protein, 1)} g · {Math.round(split.proteinPct)}%</span>
        <span><span class="dot bg-c"></span> {round(n.carbs, 1)} g · {Math.round(split.carbsPct)}%</span>
        <span><span class="dot bg-f"></span> {round(n.fat, 1)} g · {Math.round(split.fatPct)}%</span>
      </div>
      <div class="small muted">Added sugar {round(n.added, 1)} g · natural {round(n.natural, 1)} g{n.unknownItems ? ' · some unknown' : ''}</div>
      <div class="small muted">{fiberLine(n)}</div>
    </div>
  </div>
{/if}

{#if other && !existing}
  <div class="section">
    <div class="group">
      <label class="row">
        <div class="main"><div class="name">Also log for {other.name}?</div><div class="sub">{portionLabel(otherChoice)} (their usual) · {Math.round(store.recipePortion(recipeId, portionServings(otherChoice, recipe.servings), w).kcal)} kcal</div></div>
        <input type="checkbox" class="toggle" bind:checked={alsoOther} />
      </label>
    </div>
  </div>
{/if}

<div class="pad">
  <button class="btn primary" disabled={!choice || !weighOk} onclick={log}>{existing ? 'Save' : `Add to ${store.mealName(meal)}`}</button>
  {#if existing}<button class="btn plain" style="color:var(--danger)" onclick={() => { store.deleteEntries([existing!]); store.closeAllSheets(); }}>Delete entry</button>{/if}
</div>

<style>
  .head { margin: 4px 0 16px; }
  .unit { font: inherit; color: var(--accent); background: transparent; border: 0; min-height: 44px; }
  .fname { font-size: 22px; font-weight: 700; line-height: 1.2; }
  .custom { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
  .askrow { display: flex; gap: 8px; }
  .preview { padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
  .kcal .num { font-size: 28px; font-weight: 700; }
  .macros { display: flex; gap: 14px; flex-wrap: wrap; }
  .macros span { display: inline-flex; align-items: center; gap: 5px; }
  .toggle { appearance: none; -webkit-appearance: none; width: 51px; height: 31px; border-radius: 16px; background: var(--fill-2); position: relative; transition: background .2s; flex: none; }
  .toggle::after { content: ''; position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 14px; background: #fff; box-shadow: 0 2px 4px rgba(0,0,0,.2); transition: transform .2s; }
  .toggle:checked { background: var(--accent); }
  .toggle:checked::after { transform: translateX(20px); }
</style>
