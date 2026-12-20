<script lang="ts">
  import { store, uid } from '../lib/store.svelte';
  import { parseImport } from '../lib/importer';
  import { openQuestionCount, settle, type Draft } from '../lib/interview';
  import Icon from '../components/Icon.svelte';

  let text = $state('');
  let result = $state<{ added: number; errors: string[] } | null>(null);

  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) text = await f.text();
  }

  async function importNow() {
    const recipes = store.readyRecipes.map((r) => ({ id: r.id, name: r.name }));
    const { drafts, errors } = parseImport(text, recipes);
    const ctx = store.interviewCtx();
    const rows = drafts.map((d: Draft) => {
      const draft = settle(autoMatch(d), ctx);
      return { id: uid(), updated_at: 0, name: d.name, servings: d.servings ?? 0, notes: d.notes ?? '', source_file: d.source_file, status: 'needs_answers' as const, draft };
    });
    if (rows.length) await store.put('recipes', rows);
    result = { added: rows.length, errors };
    text = '';
  }

  /** Pre-match ingredients that are already in the Pantry or saved foods by exact name or usda_query. */
  function autoMatch(d: Draft): Draft {
    return {
      ...d,
      lines: d.lines.map((l) => {
        const q = (l.usdaQuery ?? l.food).toLowerCase();
        const hit = store.searchLocal(q, 5).find((f) => f.name.toLowerCase() === q);
        return hit && !l.questions.length ? { ...l, ref: { type: hit.type, id: hit.id, name: hit.name } } : l;
      })
    };
  }
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">Import recipes</div>
    <div class="right"></div>
  </div>
  <div class="spacer"></div>

  {#if store.draftRecipes.length}
    <div class="section">
      <div class="section-header">Needs answers</div>
      <div class="group">
        {#each store.draftRecipes as r (r.id)}
          {@const n = r.draft ? openQuestionCount(r.draft as Draft) : 0}
          <button class="row" onclick={() => store.openSheet('Interview', { recipeId: r.id })}>
            <div class="main"><div class="name">{r.name}</div><div class="sub">{n} question{n === 1 ? '' : 's'} left</div></div>
            <span class="chev">›</span>
          </button>
        {/each}
      </div>
      <div class="section-footer">Answer a few at a time; progress is saved after every tap.</div>
    </div>
  {/if}

  <div class="section">
    <div class="section-header">Import file</div>
    <div class="group">
      <label class="row action left">Choose a JSON file<input type="file" accept=".json,application/json,text/plain" onchange={onFile} hidden /></label>
    </div>
    <div class="spacer"></div>
    <textarea class="field" placeholder="…or paste the JSON here" bind:value={text}></textarea>
    <div class="section-footer">The file format is described in docs/recipe-import-schema.md in the Plate repository.</div>
  </div>
  <div class="pad"><button class="btn primary" disabled={!text.trim()} onclick={importNow}>Import</button></div>
  {#if result}
    <div class="pad small">
      <p>{result.added ? `Added ${result.added} recipe${result.added === 1 ? '' : 's'} to “Needs answers”.` : 'Nothing was imported.'}</p>
      {#each result.errors as e}<p class="bad">{e}</p>{/each}
    </div>
  {/if}
</div>

<style>.bad { color: var(--danger); }</style>
