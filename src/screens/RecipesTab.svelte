<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { openQuestionCount, type Draft } from '../lib/interview';
  import Icon from '../components/Icon.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';

  let q = $state('');
  let ready = $derived(store.readyRecipes.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase())));
  let drafts = $derived(store.draftRecipes);
</script>

<div class="page">
  <div class="navbar"><div class="left"></div><div class="right">
    <button class="icon-btn" aria-label="New recipe" onclick={() => store.openSheet('NewRecipe')}><Icon name="plus" /></button>
  </div></div>
  <h1 class="large-title">Recipes</h1>
  <div class="pad sr"><div class="search"><span class="glyph"><Icon name="search" size={18} /></span><input placeholder="Search recipes" bind:value={q} /></div></div>

  {#if drafts.length && !q}
    <div class="section">
      <div class="section-header">Needs answers</div>
      <div class="group">
        {#each drafts as r (r.id)}
          {@const n = r.draft ? openQuestionCount(r.draft as Draft) : 0}
          <SwipeRow onopen={() => store.openSheet('Interview', { recipeId: r.id })} ondelete={() => store.remove('recipes', r.id)}>
            <div class="row">
              <div class="main"><div class="name">{r.name}</div><div class="sub">{n} question{n === 1 ? '' : 's'} left</div></div>
              <span class="badge warn">Continue</span>
            </div>
          </SwipeRow>
        {/each}
      </div>
      <div class="section-footer">Tap to pick up where you left off.</div>
    </div>
  {/if}

  <div class="section">
    {#if drafts.length && !q}<div class="section-header">Ready</div>{/if}
    <div class="group">
      {#each ready as r (r.id)}
        {@const t = store.totals(r.id)}
        <button class="row" onclick={() => store.push('RecipeDetail', { id: r.id })}>
          <div class="main">
            <div class="name">{r.name}</div>
            <div class="sub">{Math.round(t.perServing.kcal)}{t.missing ? '+' : ''} kcal · {Math.round(t.perServing.protein)} g protein per serving · serves {r.servings}</div>
          </div>
          <span class="chev">›</span>
        </button>
      {/each}
    </div>
    {#if !ready.length}
      <div class="empty"><strong>{q ? 'No match' : 'No recipes yet'}</strong>{q ? 'Try another word.' : 'Tap + to paste a recipe, or import a file in Settings → Import recipes.'}</div>
    {/if}
  </div>
</div>

<style>.sr { margin-bottom: 16px; }</style>
