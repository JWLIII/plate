<script lang="ts">
  import { store, uid } from '../lib/store.svelte';
  import Icon from '../components/Icon.svelte';
  import type { MealDef } from '../lib/types';
  let meals = $state<MealDef[]>(store.meals.map((m) => ({ ...m })));
  function move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= meals.length) return;
    const copy = meals.slice();
    [copy[i], copy[j]] = [copy[j], copy[i]];
    meals = copy;
  }
  async function save() {
    const clean = meals.filter((m) => m.name.trim()).map((m) => ({ id: m.id, name: m.name.trim() }));
    if (!clean.length) return;
    const cur = store.settings;
    await store.put('settings', { ...cur, id: cur.id === 'none' ? store.profileId! : cur.id, profile_id: store.profileId!, meals: clean });
    store.pop();
  }
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">Meals</div>
    <div class="right"><button class="navbtn strong" onclick={save}>Save</button></div>
  </div>
  <div class="spacer"></div>
  <div class="section">
    <div class="group">
      {#each meals as m, i (m.id)}
        <div class="row">
          <input class="main nm" bind:value={m.name} />
          <button class="icon-btn" aria-label="Move up" onclick={() => move(i, -1)} disabled={i === 0}>↑</button>
          <button class="icon-btn" aria-label="Move down" onclick={() => move(i, 1)} disabled={i === meals.length - 1}>↓</button>
          {#if meals.length > 1}<button class="icon-btn del" aria-label="Remove" onclick={() => (meals = meals.filter((x) => x.id !== m.id))}>✕</button>{/if}
        </div>
      {/each}
      <button class="row action left" onclick={() => (meals = [...meals, { id: uid().slice(0, 8), name: 'New meal' }])}><Icon name="plus" size={19} /> Add a meal</button>
    </div>
    <div class="section-footer">Rename, reorder or add meals. Past entries keep their meal. Items you repeat always stay in their own meal.</div>
  </div>
</div>

<style>
  .nm { border: 0; background: transparent; outline: none; font-size: 17px; }
  .icon-btn:disabled { color: var(--text-3); }
  .del { color: var(--danger); }
</style>
