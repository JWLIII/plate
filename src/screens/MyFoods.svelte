<script lang="ts">
  import { kcalTag } from '../lib/nutrition';
  import { store } from '../lib/store.svelte';
  import Icon from '../components/Icon.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';
  import type { Food } from '../lib/types';

  let seg = $state<'pantry' | 'mine' | 'usda' | 'favs'>('pantry');
  let q = $state('');
  const by = (rows: any[]) => store.live(rows).filter((r) => !q || `${r.name} ${r.brand ?? ''}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  let pantry = $derived([
    ...by(store.tables.off).map((r) => store.food('off', r.id)!),
    ...by(store.tables.custom).filter((r) => r.barcode).map((r) => store.food('custom', r.id)!),
    ...by(store.tables.usda).filter((r) => r.data_type === 'Branded').map((r) => store.food('usda', r.id)!)
  ]);
  let mine = $derived(by(store.tables.custom).map((r) => store.food('custom', r.id)!));
  let usda = $derived(by(store.tables.usda).filter((r) => r.data_type !== 'Branded').map((r) => store.food('usda', r.id)!));
  let list = $derived<Food[]>(seg === 'pantry' ? pantry : seg === 'mine' ? mine : seg === 'usda' ? usda : store.favorites);
  const open = (f: Food) => store.push('FoodDetail', { type: f.type, id: f.id });
  const unknownAdded = (f: Food) => f.per100.addedSugar == null && (f.per100.sugar ?? 0) > 0;
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Log</button></div>
    <div class="right">
      <button class="icon-btn" aria-label="Scan a product" onclick={() => store.openSheet('Scanner', { mode: 'barcode', onfood: (f: Food) => { store.closeSheet(); open(f); } })}><Icon name="barcode" /></button>
      <button class="icon-btn" aria-label="Add a food" onclick={() => store.openSheet('LabelEntry', { onsaved: (f: Food) => { store.closeSheet(); open(f); } })}><Icon name="plus" /></button>
    </div>
  </div>
  <h1 class="large-title">My Foods</h1>
  <div class="pad"><div class="segmented">
    <button class:on={seg === 'pantry'} onclick={() => (seg = 'pantry')}>Pantry</button>
    <button class:on={seg === 'mine'} onclick={() => (seg = 'mine')}>My foods</button>
    <button class:on={seg === 'usda'} onclick={() => (seg = 'usda')}>USDA</button>
    <button class:on={seg === 'favs'} onclick={() => (seg = 'favs')}>Favorites</button>
  </div></div>
  <div class="pad sr"><div class="search"><span class="glyph"><Icon name="search" size={18} /></span><input placeholder="Filter" bind:value={q} /></div></div>

  <div class="section">
    <div class="group">
      {#each list as f (f.type + f.id)}
        <SwipeRow onopen={() => open(f)} ondelete={f.type === 'custom' || f.type === 'off' ? () => store.remove(f.type === 'off' ? 'off' : 'custom', f.id) : undefined}>
          <div class="row">
            <div class="main">
              <div class="name">{f.name}</div>
              <div class="sub">{[f.brand, kcalTag(f)].filter(Boolean).join(' · ')}</div>
            </div>
            {#if unknownAdded(f)}<span class="badge warn">added sugar?</span>{/if}
            <span class="chev">›</span>
          </div>
        </SwipeRow>
      {/each}
    </div>
    {#if !list.length}
      <div class="empty">
        {#if seg === 'pantry'}<strong>No scanned products yet</strong>Tap the barcode button to scan something from your kitchen. It’s shared with everyone in the household.
        {:else if seg === 'mine'}<strong>No foods of your own yet</strong>Tap + to add one from its label.
        {:else if seg === 'favs'}<strong>No favorites yet</strong>Tap the star when adding a food.
        {:else}<strong>Nothing cached</strong>USDA foods you use are saved here so they load instantly.{/if}
      </div>
    {/if}
    {#if seg === 'pantry' && pantry.length}<div class="section-footer">Product data from Open Food Facts (ODbL) and USDA FoodData Central.</div>{/if}
  </div>
</div>

<style>.sr { margin: 12px 0 16px; }</style>
