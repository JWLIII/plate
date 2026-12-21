<script lang="ts">
  import { kcalTag } from '../lib/nutrition';
  import { store } from '../lib/store.svelte';
  import { ApiError } from '../lib/api';
  import Icon from '../components/Icon.svelte';
  import type { Food, UsdaRow } from '../lib/types';

  let { meal: initialMeal = 'breakfast', date = '', mode = 'log', query: initialQuery = '', title = '', onpick }: {
    meal?: string; date?: string; mode?: 'log' | 'pick'; query?: string; title?: string; onpick?: (f: Food) => void;
  } = $props();

  let meal = $state(initialMeal);
  let q = $state(initialQuery);
  let branded = $state(false);
  let remote = $state<UsdaRow[]>([]);
  let remoteState = $state<'idle' | 'loading' | 'done' | 'error'>('idle');
  let remoteMsg = $state('');
  let busyId = $state<string | null>(null);

  let local = $derived(store.searchLocal(q));
  let recents = $derived(store.recents(12));
  let favs = $derived(store.favorites);
  let tpls = $derived(mode === 'log' ? store.templatesFor(meal) : []);
  let recipes = $derived(store.readyRecipes);

  let timer: ReturnType<typeof setTimeout>;
  $effect(() => {
    const query = q.trim();
    const b = branded;
    clearTimeout(timer);
    if (query.length < 2) { remote = []; remoteState = 'idle'; return; }
    timer = setTimeout(async () => {
      if (!store.connected) { remoteState = 'error'; remoteMsg = 'Connect Plate in Settings to search USDA. Your saved foods still work.'; return; }
      remoteState = 'loading';
      try {
        const res = await store.searchUsda(query, b);
        if (q.trim() === query) { remote = res; remoteState = 'done'; }
      } catch (e) {
        remoteState = 'error';
        remoteMsg = (e as ApiError).message;
      }
    }, 450);
  });

  function choose(f: Food) {
    if (mode === 'pick') { onpick?.(f); return; }
    if (f.type === 'recipe') store.openSheet('Portion', { recipeId: f.id, meal, date });
    else store.openSheet('Amount', { food: f, meal, date });
  }

  async function chooseUsda(r: UsdaRow) {
    busyId = r.id;
    const saved = await store.fetchUsda(r);
    busyId = null;
    const f = store.food('usda', saved.id);
    if (f) choose(f);
  }

  function scan() {
    store.openSheet('Scanner', {
      mode: 'barcode',
      onfood: (f: Food) => { store.closeSheet(); choose(f); }
    });
  }

  const sub = (f: Food) => [f.brand, f.type === 'recipe' ? 'Recipe' : f.type === 'off' ? 'Pantry' : f.type === 'custom' ? 'My food' : '',
    kcalTag(f)].filter(Boolean).join(' · ');
  const kindTag = (r: UsdaRow) => (r.data_type === 'Branded' ? r.brand || 'Brand' : r.data_type);
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">{title || (mode === 'pick' ? 'Choose food' : `Add to ${store.mealName(meal)}`)}</div>
  <div class="right"></div>
</div>

{#if mode === 'log'}
  <div class="pad"><div class="segmented">
    {#each store.meals as m}<button class:on={meal === m.id} onclick={() => (meal = m.id)}>{m.name}</button>{/each}
  </div></div>
{/if}

<div class="pad searchrow">
  <div class="search">
    <span class="glyph"><Icon name="search" size={18} /></span>
    <input placeholder="Search foods" bind:value={q} autocomplete="off" autocorrect="off" enterkeyhint="search" />
    {#if q}<button class="glyph" aria-label="Clear" onclick={() => (q = '')}><Icon name="close" size={16} /></button>{/if}
  </div>
  <button class="scan" onclick={scan} aria-label="Scan barcode"><Icon name="barcode" /></button>
</div>

{#if !q.trim()}
  {#if tpls.length}
    <div class="section">
      <div class="section-header">Templates</div>
      <div class="group">
        {#each tpls as t (t.id)}
          <button class="row" onclick={() => { store.applyTemplate(t, date, meal); store.closeAllSheets(); }}>
            <span class="tpl"><Icon name="repeat" size={18} /></span>
            <div class="main"><div class="name">{t.name}</div><div class="sub">{t.items.map((i) => i.name).join(', ')}</div></div>
            <span class="value">Log all</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if recents.length}
    <div class="section">
      <div class="section-header">Recent</div>
      <div class="group">
        {#each recents as r (r.food.type + r.food.id)}
          <button class="row" onclick={() => choose(r.food)}>
            <div class="main"><div class="name">{r.food.name}</div><div class="sub">Last: {r.last.amount_label} · {Math.round(r.last.kcal)} kcal</div></div>
            <span class="chev">›</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if favs.length}
    <div class="section">
      <div class="section-header">Favorites</div>
      <div class="group">
        {#each favs as f (f.type + f.id)}
          <button class="row" onclick={() => choose(f)}>
            <div class="main"><div class="name">{f.name}</div><div class="sub">{sub(f)}</div></div><span class="chev">›</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if recipes.length}
    <div class="section">
      <div class="section-header">Recipes</div>
      <div class="group">
        {#each recipes as r (r.id)}
          {@const t = store.totals(r.id)}
          <button class="row" onclick={() => choose(store.recipeAsFood(r.id)!)}>
            <div class="main"><div class="name">{r.name}</div><div class="sub">{Math.round(t.perServing.kcal)} kcal per serving · serves {r.servings}</div></div>
            <span class="chev">›</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if !recents.length && !favs.length}
    <div class="empty"><strong>Search or scan</strong>Type a food (“salmon”, “spinach”), or tap the barcode button to scan a package. Foods you log show up here next time.</div>
  {/if}
{:else}
  {#if local.length}
    <div class="section">
      <div class="section-header">Saved</div>
      <div class="group">
        {#each local as f (f.type + f.id)}
          <button class="row" onclick={() => choose(f)}>
            <div class="main"><div class="name">{f.name}</div><div class="sub">{sub(f)}</div></div><span class="chev">›</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  <div class="section">
    <div class="section-header">
      <span>USDA FoodData Central</span>
    </div>
    <div class="pad-in"><div class="segmented small-seg">
      <button class:on={!branded} onclick={() => (branded = false)}>Whole foods</button>
      <button class:on={branded} onclick={() => (branded = true)}>Brands</button>
    </div></div>
    <div class="group">
      {#if remoteState === 'loading'}
        <div class="row muted">Searching…</div>
      {:else if remoteState === 'error'}
        <div class="row muted small">{remoteMsg}</div>
      {:else if remoteState === 'done' && !remote.length}
        <div class="row muted small">No matches. Try fewer words, or switch to {branded ? 'Whole foods' : 'Brands'}.</div>
      {/if}
      {#each remote as r (r.id)}
        <button class="row" onclick={() => chooseUsda(r)} disabled={busyId === r.id}>
          <div class="main"><div class="name">{r.name}</div><div class="sub">{kindTag(r)} · {Math.round(r.kcal)} kcal/100 g</div></div>
          <span class="chev">{busyId === r.id ? '…' : '›'}</span>
        </button>
      {/each}
    </div>
  </div>
{/if}

<div class="section">
  <div class="group">
    <button class="row action left" onclick={() => store.openSheet('LabelEntry', { name: q, onsaved: (f: Food) => { store.closeSheet(); choose(f); } })}>
      <Icon name="edit" size={19} /> Enter a food from its label
    </button>
  </div>
</div>

<style>
  .searchrow { display: flex; gap: 8px; align-items: center; margin: 12px 0 18px; }
  .searchrow .search { flex: 1; }
  .scan { width: 44px; height: 40px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); display: inline-flex; align-items: center; justify-content: center; }
  .tpl { color: var(--accent); }
  .pad-in { padding: 0 0 8px; }
  .small-seg button { min-height: 28px; font-size: 13px; }
</style>
