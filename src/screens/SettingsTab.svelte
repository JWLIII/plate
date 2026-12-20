<script lang="ts">
  import { store } from '../lib/store.svelte';
  import SyncDot from '../components/SyncDot.svelte';
  let s = $derived(store.settings);
</script>

<div class="page">
  <div class="navbar"><div class="left"></div><div class="right"><SyncDot /></div></div>
  <h1 class="large-title">Settings</h1>

  <div class="section">
    <div class="section-header">Who’s using this phone</div>
    <div class="group">
      {#each store.profiles as p (p.id)}
        <button class="row" onclick={() => store.chooseProfile(p.id)}>
          <span class="main">{p.name}</span>
          {#if p.id === store.profileId}<span class="tick">✓</span>{/if}
        </button>
      {/each}
    </div>
    <div class="section-footer">Each person has their own log, targets, templates and amounts. Recipes and the Pantry are shared.</div>
  </div>

  <div class="section">
    <div class="section-header">My targets</div>
    <div class="group">
      <button class="row" onclick={() => store.push('Targets')}>
        <span class="main">Calories & macros</span>
        <span class="value">{s.calorie_max.toLocaleString()} kcal · {s.protein_pct}/{s.carbs_pct}/{s.fat_pct}</span><span class="chev">›</span>
      </button>
      <button class="row" onclick={() => store.push('Meals')}>
        <span class="main">Meals</span><span class="value">{store.meals.map((m) => m.name).join(', ')}</span><span class="chev">›</span>
      </button>
      <button class="row" onclick={() => store.push('Templates')}>
        <span class="main">Meal templates</span><span class="value">{store.templatesFor().length}</span><span class="chev">›</span>
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-header">Household</div>
    <div class="group">
      <button class="row" onclick={() => store.push('Connection')}>
        <span class="main">Connection</span><span class="value">{store.connected ? 'Google Sheet' : 'Not set up'}</span><span class="chev">›</span>
      </button>
      <button class="row" onclick={() => store.push('SetupQR')} disabled={!store.connected}>
        <span class="main">Set up another phone</span><span class="chev">›</span>
      </button>
      <button class="row" onclick={() => store.push('ImportRecipes')}>
        <span class="main">Import recipes</span>
        {#if store.draftRecipes.length}<span class="badge warn">{store.draftRecipes.length} need answers</span>{/if}
        <span class="chev">›</span>
      </button>
    </div>
  </div>

  <div class="section">
    <div class="group">
      <button class="row" onclick={() => store.push('About')}><span class="main">About & data sources</span><span class="chev">›</span></button>
    </div>
  </div>
</div>

<style>.tick { color: var(--accent); font-weight: 700; }</style>
