<script lang="ts">
  // The guided recipe interview: one question at a time, tap-to-answer. Progress is saved after
  // every answer, so you can close it and resume from Recipes → Needs answers.
  import { store, uid } from '../lib/store.svelte';
  import {
    answer, nextStep, openQuestionCount, setLine, setRef, settle, toIngredients, type Draft, type Ref
  } from '../lib/interview';
  import { fiberLine, macroSplit, prettyNumber, recipeTotals, round, scale, kcalTag } from '../lib/nutrition';
  import { fmtGrams, MASS_G, UNIT_LABEL } from '../lib/units';
  import { ApiError } from '../lib/api';
  import Icon from '../components/Icon.svelte';
  import Quantity from '../components/Quantity.svelte';
  import WeightHelp from '../components/WeightHelp.svelte';
  import type { Food, RecipeRow, UsdaRow } from '../lib/types';

  let { recipeId = null, draft: initialDraft = null }: { recipeId?: string | null; draft?: Draft | null } = $props();

  const existing = recipeId ? store.recipe(recipeId) : undefined;
  let id = recipeId ?? uid();
  let draft = $state<Draft>(settle((existing?.draft as Draft) ?? initialDraft!, store.interviewCtx()));
  let step = $derived(nextStep(draft, store.interviewCtx()));
  let remaining = $derived(openQuestionCount(draft));

  async function persist(d: Draft) {
    draft = settle(d, store.interviewCtx());
    const row: RecipeRow = {
      id, updated_at: 0, name: draft.name, servings: draft.servings ?? 0, notes: draft.notes ?? '',
      source_file: draft.source_file, status: 'needs_answers', draft: $state.snapshot(draft)
    };
    await store.put('recipes', row);
  }
  // make sure a new draft exists in the list right away
  if (!existing) persist(draft);

  // ---- servings
  let customServings = $state<number | null>(null);

  // ---- match step
  let q = $state('');
  let remote = $state<UsdaRow[]>([]);
  let remoteState = $state<'idle' | 'loading' | 'done' | 'error'>('idle');
  let remoteMsg = $state('');
  let lastLine = '';

  $effect(() => {
    if (step.type === 'match' && step.line.key !== lastLine) {
      lastLine = step.line.key;
      q = step.line.usdaQuery ?? step.line.food;
      search();
    }
  });

  function localCands(query: string): Food[] {
    let r = store.searchLocal(query, 8);
    if (!r.length) {
      const last = query.toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).pop() ?? '';
      if (last.length > 2) r = store.searchLocal(last.replace(/(es|s)$/, ''), 8);
    }
    return r;
  }
  let local = $derived(step.type === 'match' ? localCands(q) : []);

  async function search() {
    const query = q.trim();
    if (!query || !store.connected) { remote = []; remoteState = store.connected ? 'idle' : 'error'; remoteMsg = 'Connect Plate in Settings to search USDA.'; return; }
    remoteState = 'loading';
    try {
      remote = (await store.searchUsda(query, false)).slice(0, 8);
      remoteState = 'done';
    } catch (e) {
      remoteState = 'error';
      remoteMsg = (e as ApiError).message;
    }
  }

  async function pickFood(f: Food) {
    if (step.type !== 'match') return;
    const line = step.line;
    const generic = line.packaged && f.type === 'usda' && f.dataType !== 'Branded';
    await persist(setRef(draft, line.key, { type: f.type, id: f.id, name: f.brand ? `${f.name} (${f.brand})` : f.name }, generic ? ['scan_later'] : []));
  }
  async function pickUsda(r: UsdaRow) {
    const saved = await store.fetchUsda(r);
    const f = store.food('usda', saved.id);
    if (f) await pickFood(f);
  }
  function scan() {
    store.openSheet('Scanner', { mode: 'barcode', onfood: (f: Food) => { store.closeSheet(); pickFood(f); } });
  }
  function fromLabel() {
    store.openSheet('LabelEntry', { name: step.type === 'match' ? step.line.food : '', onsaved: (f: Food) => { store.closeSheet(); pickFood(f); } });
  }

  // ---- number / grams answers
  let num = $state<number | null>(null);
  let massUnit = $state('oz');
  let gQty = $state<number | null>(null);
  let gUnit = $state('oz');
  let gFood = $derived(step.type === 'grams' && step.line.ref ? store.food(step.line.ref.type, step.line.ref.id) : null);
  let gLine = '';
  $effect(() => {
    if (step.type === 'grams' && gFood && step.line.key !== gLine) { gLine = step.line.key; gQty = null; gUnit = store.defaultUnit(gFood); }
  });
  let gConv = $derived(gFood && gQty && gQty > 0 ? store.gramsFor(gFood, Number(gQty), gUnit) : null);
  async function answerNumber() {
    if (step.type !== 'question' || !num) return;
    const qn = step.question;
    const weight = qn.sets !== 'amount';
    const set = weight ? { grams: num * MASS_G[massUnit] } : { amount: num };
    const label = weight ? `${num} ${massUnit}` : `${num}${qn.unit ? ' ' + qn.unit : ''}`;
    num = null;
    await persist(answer(draft, step.line.key, qn, label, set, store.interviewCtx().recipes));
  }
  async function answerGrams() {
    if (step.type !== 'grams' || !gConv?.ok) return;
    const l = step.line;
    await persist(setLine(draft, l.key, { grams: gConv.grams }));
  }

  // ---- review
  let review = $derived.by(() => {
    if (step.type !== 'review') return null;
    const ctx = store.interviewCtx();
    const rows = toIngredients(draft, id, ctx);
    const lines = rows.map((r) => ({ per100: store.per100Of(r.ref_type, r.ref_id) ?? { kcal: 0, protein: 0, fat: 0, carbs: 0, sugar: 0, addedSugar: 0 }, grams: r.grams }));
    const t = recipeTotals(lines, draft.servings || 1);
    return { rows, t, split: macroSplit(t.perServing) };
  });

  async function finish() {
    if (!review) return;
    await store.replaceIngredients(id, review.rows);
    await store.put('recipes', {
      id, updated_at: 0, name: draft.name, servings: draft.servings!, notes: draft.notes ?? '',
      source_file: draft.source_file, status: 'ready', draft: null
    });
    store.closeAllSheets();
    store.selectTab('recipes');
    store.stacks.recipes = [];
    store.push('RecipeDetail', { id });
    store.showToast(`Saved ${draft.name}`);
  }

  const amt = (l: { amount: number | null; unit: string | null }) => (l.amount != null ? `${prettyNumber(l.amount)} ${l.unit ? UNIT_LABEL[l.unit] ?? l.unit : ''}`.trim() : '');
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>{step.type === 'review' ? 'Later' : 'Pause'}</button></div>
  <div class="title">{draft.name}</div>
  <div class="right">{#if step.type !== 'review'}<span class="small muted pr">{remaining} left</span>{/if}</div>
</div>

{#if step.type === 'servings'}
  <div class="q pad">
    <h2>How many servings does it make?</h2>
    <div class="chips">
      {#each [1, 2, 4, 6, 8] as n}<button class="chip big" onclick={() => persist({ ...draft, servings: n })}>{n}</button>{/each}
    </div>
    <div class="askrow">
      <input class="field" type="number" inputmode="decimal" placeholder="Other" bind:value={customServings} />
      <button class="btn secondary" style="width:auto" disabled={!customServings} onclick={() => persist({ ...draft, servings: customServings })}>Use</button>
    </div>
  </div>

{:else if step.type === 'question'}
  {@const qn = step.question}
  <div class="q pad">
    <div class="orig small muted">“{step.line.original}”</div>
    <h2>{qn.text}</h2>
    {#if qn.kind === 'choice'}
      <div class="stack">
        {#each qn.options ?? [] as o}
          <button class="btn gray answer" onclick={() => persist(answer(draft, step.line.key, qn, o.label, o.set, store.interviewCtx().recipes))}>{o.label}</button>
        {/each}
      </div>
    {:else}
      <div class="askrow">
        <input class="field" type="number" inputmode="decimal" placeholder={qn.sets === 'amount' ? qn.unit ?? 'amount' : 'weight'} bind:value={num} onkeydown={(e) => e.key === 'Enter' && answerNumber()} />
        {#if qn.sets !== 'amount'}<select class="unit" bind:value={massUnit} aria-label="Weight unit"><option value="g">g</option><option value="oz">oz</option><option value="lb">lb</option></select>{/if}
        <button class="btn primary" style="width:auto" disabled={!num} onclick={answerNumber}>Save</button>
      </div>
      {#if qn.later}
        <button class="btn plain" onclick={() => persist(answer(draft, step.line.key, qn, qn.later!.label, qn.later!.set))}>{qn.later.label}</button>
      {/if}
    {/if}
  </div>

{:else if step.type === 'match'}
  {@const line = step.line}
  <div class="q pad">
    <div class="orig small muted">“{line.original}”</div>
    <h2>Which {line.food}?</h2>
    {#if line.packaged || line.wantScan}
      <button class="btn primary" onclick={scan}><Icon name="barcode" /> Scan it</button>
      <p class="small muted">Packaged item: scanning saves it to the Pantry, so future recipes reuse it without asking.</p>
    {/if}
  </div>
  <div class="pad"><div class="search">
    <span class="glyph"><Icon name="search" size={18} /></span>
    <input bind:value={q} onkeydown={(e) => e.key === 'Enter' && search()} enterkeyhint="search" />
    <button class="navbtn" onclick={search}>Search</button>
  </div></div>
  <div class="spacer"></div>
  {#if local.length}
    <div class="section">
      <div class="section-header">Pantry & saved foods</div>
      <div class="group">
        {#each local as f (f.type + f.id)}
          <button class="row" onclick={() => pickFood(f)}>
            <div class="main"><div class="name">{f.name}</div><div class="sub">{[f.brand, f.dataType].filter(Boolean).join(' · ')} · {kcalTag(f)}</div></div>
          </button>
        {/each}
      </div>
    </div>
  {/if}
  <div class="section">
    <div class="section-header">USDA{line.packaged ? ' (generic, scan later)' : ''}</div>
    <div class="group">
      {#if remoteState === 'loading'}<div class="row muted">Searching…</div>{/if}
      {#if remoteState === 'error'}<div class="row muted small">{remoteMsg}</div>{/if}
      {#if remoteState === 'done' && !remote.length}<div class="row muted small">No matches. Try a simpler word.</div>{/if}
      {#each remote as r (r.id)}
        <button class="row" onclick={() => pickUsda(r)}>
          <div class="main"><div class="name">{r.name}</div><div class="sub">{r.data_type} · {Math.round(r.kcal)} kcal/100 g</div></div>
        </button>
      {/each}
    </div>
  </div>
  <div class="section"><div class="group">
    <button class="row action left" onclick={fromLabel}><Icon name="edit" size={19} /> Enter it from the label</button>
    {#if line.optional}<button class="row action left" onclick={() => persist(setLine(draft, line.key, { include: false }))}>Leave it out</button>{/if}
  </div></div>

{:else if step.type === 'grams'}
  {@const line = step.line}
  <div class="q pad">
    <div class="orig small muted">“{line.original}”</div>
    {#if step.need === 'amount'}
      <h2>How much {line.food} goes in?</h2>
      <p class="small muted">The recipe doesn’t say; your best estimate is fine. Use any unit.</p>
      {#if gFood}
        <Quantity food={gFood} bind:qty={gQty} bind:unit={gUnit} />
        <div class="askrow"><button class="btn primary" disabled={!gConv?.ok} onclick={answerGrams}>Save</button></div>
      {/if}
    {:else}
      <h2>Converting {amt(line)} {line.food}</h2>
      {#if gFood}{#key line.key}<WeightHelp food={gFood} need={step.need} unit={line.unit ?? 'piece'} ondone={() => persist(draft)} />{/key}{/if}
    {/if}
    <button class="btn plain" onclick={() => persist(answer(draft, line.key, { id: 'weigh', kind: 'number', text: '' }, 'Weigh on first log', { weigh_on_log: true }))}>Weigh the first time I log it</button>
  </div>

{:else if review}
  <div class="pad"><h2 class="rt">Review</h2><p class="muted small">Calculated from the ingredients. Nutrition panels printed on recipe pages are ignored.</p></div>
  <div class="section">
    <div class="section-header">Per serving · makes {draft.servings}</div>
    <div class="group card">
      <div class="kc"><span class="num">{Math.round(review.t.perServing.kcal)}</span> kcal</div>
      <div class="mac small num">
        <span><span class="dot bg-p"></span> P {round(review.t.perServing.protein, 1)} g · {Math.round(review.split.proteinPct)}%</span>
        <span><span class="dot bg-c"></span> C {round(review.t.perServing.carbs, 1)} g · {Math.round(review.split.carbsPct)}%</span>
        <span><span class="dot bg-f"></span> F {round(review.t.perServing.fat, 1)} g · {Math.round(review.split.fatPct)}%</span>
      </div>
      <div class="small muted pl">Added sugar {round(review.t.perServing.added, 1)} g · natural {round(review.t.perServing.natural, 1)} g</div>
      <div class="small muted pl">{fiberLine(review.t.perServing)}</div>
      {#if review.t.missing}<div class="small pl warnline">+ {review.t.missing} ingredient{review.t.missing === 1 ? '' : 's'} weighed when you first log it</div>{/if}
    </div>
  </div>
  <div class="section">
    <div class="section-header">Ingredients</div>
    <div class="group">
      {#each review.rows as r (r.id)}
        <div class="row">
          <div class="main">
            <div class="name">{r.name}</div>
            <div class="sub">{r.original_text}</div>
          </div>
          <div class="value small">
            {r.grams == null ? 'weigh later' : fmtGrams(r.grams)}
            {#if r.flags.includes('scan_later')}<br /><span class="badge warn">scan later</span>{/if}
          </div>
        </div>
      {/each}
    </div>
  </div>
  <div class="pad"><button class="btn primary" onclick={finish}>Save recipe</button></div>
{/if}

<style>
  .q { padding-top: 12px; padding-bottom: 12px; }
  h2 { font-size: 24px; line-height: 1.25; margin: 6px 0 18px; }
  .rt { margin-bottom: 4px; }
  .orig { margin-top: 4px; }
  .answer { justify-content: flex-start; min-height: 54px; font-weight: 500; background: var(--card); }
  .askrow { display: flex; gap: 8px; margin: 12px 0; }
  .unit { font: inherit; color: var(--accent); background: transparent; border: 0; min-height: 44px; }
  .pr { padding-right: 12px; }
  .kc { padding: 14px 16px 4px; } .kc .num { font-size: 30px; font-weight: 700; }
  .mac { display: flex; gap: 12px; flex-wrap: wrap; padding: 4px 16px 8px; }
  .mac span { display: inline-flex; align-items: center; gap: 5px; }
  .pl { padding: 0 16px 12px; }
  .warnline { color: var(--warn); }
</style>
