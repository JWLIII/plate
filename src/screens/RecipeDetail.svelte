<script lang="ts">
  import { store, isoDate } from '../lib/store.svelte';
  import { fiberLine, macroSplit, round } from '../lib/nutrition';
  import { fmtGrams } from '../lib/units';
  import Icon from '../components/Icon.svelte';
  import type { Food, Nutr } from '../lib/types';

  let { id }: { id: string } = $props();
  let r = $derived(store.recipe(id));
  let ings = $derived(store.ingredientsOf(id));
  let t = $derived(store.totals(id));
  let ps = $derived(macroSplit(t.perServing));
  let editing = $state(false);
  let name = $state('');
  let editingServings = $state(false);
  let servings = $state<number | null>(null);
  let toScan = $derived(ings.filter((i) => i.flags.includes('scan_later')));

  async function saveServings() {
    if (!r || !servings) return;
    await store.put('recipes', { ...r, servings });
    editingServings = false;
  }
  async function toggleEdit() {
    if (!r) return;
    if (editing && name.trim() && name.trim() !== r.name) await store.put('recipes', { ...r, name: name.trim() });
    name = r.name;
    editing = !editing;
  }
  function addIngredient() {
    store.openSheet('AddFood', {
      mode: 'pick', title: 'Add ingredient',
      onpick: (f: Food) => {
        if (f.type === 'recipe' && store.recipeUses(f.id, id)) { store.showToast('A recipe can’t contain itself'); return; }
        store.openSheet('EditIngredient', { recipeId: id, newFood: f });
      }
    });
  }
  async function del() {
    if (!r || !confirm(`Delete “${r.name}”? Past log entries keep their numbers.`)) return;
    await store.remove('recipes', id);
    store.pop();
  }
</script>

{#snippet card(title: string, n: Nutr, split: ReturnType<typeof macroSplit>)}
  <div class="section">
    <div class="section-header">{title}</div>
    <div class="group card">
      <div class="kc"><span class="num">{Math.round(n.kcal).toLocaleString()}</span> kcal</div>
      <div class="mac small num">
        <span><span class="dot bg-p"></span> {round(n.protein, 1)} g protein · {Math.round(split.proteinKcal)} kcal · {Math.round(split.proteinPct)}%</span>
        <span><span class="dot bg-c"></span> {round(n.carbs, 1)} g carbs · {Math.round(split.carbsKcal)} kcal · {Math.round(split.carbsPct)}%</span>
        <span><span class="dot bg-f"></span> {round(n.fat, 1)} g fat · {Math.round(split.fatKcal)} kcal · {Math.round(split.fatPct)}%</span>
      </div>
      <div class="small muted pl">Added sugar {round(n.added, 1)} g · natural {round(n.natural, 1)} g{n.unknownItems ? ` · ${round(n.unknownSugar, 1)} g unknown` : ''}</div>
      <div class="small muted pl">{fiberLine(n)}</div>
    </div>
  </div>
{/snippet}

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Recipes</button></div>
    <div class="right">{#if r}<button class="navbtn" class:strong={editing} onclick={toggleEdit}>{editing ? 'Done' : 'Edit'}</button>{/if}</div>
  </div>
  {#if r}
    {#if editing}<div class="pad"><input class="field nm" bind:value={name} aria-label="Recipe name" /></div>
    {:else}<h1 class="large-title t">{r.name}</h1>{/if}
    <div class="subtitle">
      {#if editingServings}
        Makes <input class="sv" type="number" inputmode="decimal" bind:value={servings} /> servings
        <button class="navbtn strong" onclick={saveServings}>Save</button>
      {:else}
        Makes {r.servings} servings · <button class="link" onclick={() => { servings = r!.servings; editingServings = true; }}>Change</button>
      {/if}
    </div>

    <div class="pad"><button class="btn primary" onclick={() => store.openSheet('Portion', { recipeId: id, meal: store.nextMeal(isoDate()), date: isoDate() })}>
      <Icon name="plus" /> Log this
    </button></div>
    <div class="spacer"></div>

    {#if t.missing}
      <div class="pad note warnbox small">Weigh the drained ingredient the first time you log this; totals below leave it out until then.</div>
    {/if}
    {@render card('Per serving', t.perServing, ps)}
    {@render card('Whole recipe', t.total, macroSplit(t.total))}

    {#if toScan.length}
      <div class="section">
        <div class="group">
          {#each toScan as i (i.id)}
            <button class="row" onclick={() => store.openSheet('EditIngredient', { ingredient: i })}>
              <span class="badge warn">scan</span>
              <div class="main"><div class="name">Scan your {i.name}</div><div class="sub">Using a generic USDA match until you do</div></div>
              <span class="chev">›</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <div class="section">
      <div class="section-header">Ingredients</div>
      <div class="group">
        {#each ings as i (i.id)}
          {@const p = store.per100Of(i.ref_type, i.ref_id)}
          <div class="irow">
          {#if editing}<button class="minus" aria-label={`Remove ${i.name}`} onclick={() => store.removeIngredient(i)}><span>−</span></button>{/if}
          <button class="row" onclick={() => store.openSheet('EditIngredient', { ingredient: i })}>
            <div class="main">
              <div class="name">{i.name}</div>
              <div class="sub">{i.original_text}</div>
            </div>
            <div class="value small right">
              {i.grams == null ? 'weigh on log' : fmtGrams(i.grams)}<br />
              {#if i.grams != null && p}<span class="muted">{Math.round((p.kcal * i.grams) / 100)} kcal</span>{/if}
            </div>
          </button>
          </div>
        {/each}
        <button class="row action left" onclick={addIngredient}><Icon name="plus" size={19} /> Add ingredient</button>
      </div>
      <div class="section-footer">Tap an ingredient to change its amount, scan the package or swap the food. Tap Edit at the top to remove ingredients or rename the recipe. Meals already logged keep their numbers.</div>
    </div>

    {#if r.notes}
      <div class="section"><div class="section-header">Notes</div><div class="group"><div class="row">{r.notes}</div></div></div>
    {/if}
    {#if r.source_file && r.source_file !== 'starter' && r.source_file !== 'typed'}<p class="pad small muted">Source: {r.source_file}</p>{/if}

    <div class="section"><div class="group"><button class="row destructive" onclick={del}>Delete recipe</button></div></div>
  {:else}
    <div class="empty">This recipe was deleted.</div>
  {/if}
</div>

<style>
  .t { font-size: 28px; line-height: 1.2; }
  .link { color: var(--accent); font-size: 15px; }
  .sv { width: 56px; border: 0; background: var(--card); border-radius: 8px; padding: 4px 8px; }
  .kc { padding: 14px 16px 4px; } .kc .num { font-size: 30px; font-weight: 700; }
  .mac { display: flex; flex-direction: column; gap: 4px; padding: 4px 16px 8px; }
  .mac span { display: inline-flex; align-items: center; gap: 6px; }
  .pl { padding: 0 16px 12px; }
  .right { text-align: right; }
  .nm { font-size: 20px; font-weight: 700; width: 100%; }
  .irow { display: flex; align-items: center; }
  .irow .row { flex: 1; min-width: 0; }
  .minus { width: 44px; min-height: 44px; flex: none; display: flex; align-items: center; justify-content: center; }
  .minus span { width: 24px; height: 24px; border-radius: 12px; background: var(--danger); color: #fff; font-size: 20px; line-height: 22px; text-align: center; }
  .warnbox { background: rgba(255, 159, 10, 0.12); color: var(--warn); border-radius: 12px; padding: 10px 14px; margin: 0 16px 16px; }
</style>
