<script lang="ts">
  // Meal "…" menu: save the meal as a template, copy it, or clear it.
  import { store, isoDate, addDays } from '../lib/store.svelte';
  import type { LogRow } from '../lib/types';
  let { meal, rows }: { meal: string; rows: LogRow[] } = $props();
  const existing = store.templatesFor(meal);
  let name = $state(`My usual ${store.mealName(meal).toLowerCase()}`);
  let replaceId = $state<string | null>(null);

  async function save() {
    const t = existing.find((x) => x.id === replaceId);
    await store.saveTemplate(name.trim() || store.mealName(meal), meal, rows, t);
    store.closeSheet();
    store.showToast(`Saved “${name}”`);
  }
  async function copyTomorrow() {
    await store.copyEntries(rows, addDays(rows[0].date, 1));
    store.closeSheet();
    store.showToast('Copied to the next day');
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">{store.mealName(meal)}</div>
  <div class="right"></div>
</div>

<div class="section">
  <div class="section-header">Save as a template</div>
  <input class="field" bind:value={name} />
  <div class="section-footer">{rows.map((r) => `${r.name} (${r.amount_label})`).join(', ')}</div>
</div>
{#if existing.length}
  <div class="section">
    <div class="section-header">Or replace</div>
    <div class="group">
      {#each existing as t (t.id)}
        <button class="row" onclick={() => { replaceId = replaceId === t.id ? null : t.id; name = t.name; }}>
          <div class="main">{t.name}</div>{#if replaceId === t.id}<span class="tick">✓</span>{/if}
        </button>
      {/each}
    </div>
  </div>
{/if}
<div class="pad stack">
  <button class="btn primary" onclick={save}>{replaceId ? 'Replace template' : 'Save template'}</button>
  <button class="btn gray" onclick={copyTomorrow}>Copy this meal to the next day</button>
  <button class="btn plain" style="color:var(--danger)" onclick={() => { store.deleteEntries(rows); store.closeSheet(); }}>Clear {store.mealName(meal)}</button>
</div>
<style>.tick { color: var(--accent); font-weight: 700; }</style>
