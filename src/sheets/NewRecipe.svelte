<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { splitRecipeText } from '../lib/parse';
  import { draftFromText } from '../lib/interview';

  let text = $state('');
  let name = $state('');
  let servings = $state<number | null>(null);

  function start() {
    const s = splitRecipeText(text);
    const draft = draftFromText(name.trim() || s.name, servings ?? s.servings, s.ingredients, s.directions, store.readyRecipes.map((r) => ({ id: r.id, name: r.name })));
    if (!draft.lines.length) return;
    store.closeSheet();
    store.openSheet('Interview', { draft });
  }
  let preview = $derived(splitRecipeText(text));
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">New recipe</div>
  <div class="right"><button class="navbtn strong" disabled={!preview.ingredients.length} onclick={start}>Next</button></div>
</div>

<div class="section">
  <div class="group">
    <label class="row"><span class="main">Name</span><input class="inline wide" bind:value={name} placeholder={preview.name !== 'New recipe' ? preview.name : 'Recipe name'} /></label>
    <label class="row"><span class="main">Servings it makes</span><input class="inline" type="number" inputmode="decimal" bind:value={servings} placeholder={preview.servings ? String(preview.servings) : 'e.g. 4'} /></label>
  </div>
</div>

<div class="section">
  <div class="section-header">Paste or type the recipe</div>
  <textarea class="field" bind:value={text} placeholder={'1½ lb salmon fillets\n2 Tbsp Dijon mustard\n3 Tbsp basil pesto\n…\n\nDirections (optional)\nBrush the salmon…'}></textarea>
  <div class="section-footer">
    One ingredient per line. Include the directions if you have them; they help spot ingredients used twice.
    {#if preview.ingredients.length}<br /><strong>{preview.ingredients.length} ingredients found.</strong>{/if}
  </div>
</div>

<div class="pad"><button class="btn primary" disabled={!preview.ingredients.length} onclick={start}>Start questions</button></div>

<style>
  .inline.wide { width: 60%; }
  textarea.field { min-height: 240px; }
</style>
