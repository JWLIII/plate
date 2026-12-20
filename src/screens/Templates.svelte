<script lang="ts">
  import { store, isoDate } from '../lib/store.svelte';
  import Icon from '../components/Icon.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';
  let byMeal = $derived(store.meals.map((m) => ({ m, list: store.templatesFor(m.id) })));
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Back</button></div>
    <div class="title">Meal templates</div>
    <div class="right"></div>
  </div>
  <div class="spacer"></div>
  {#each byMeal as g (g.m.id)}
    {#if g.list.length}
      <div class="section">
        <div class="section-header">{g.m.name}</div>
        <div class="group">
          {#each g.list as t (t.id)}
            <SwipeRow ondelete={() => store.remove('templates', t.id)}>
              <div class="row">
                <div class="main"><div class="name">{t.name}</div><div class="sub">{t.items.map((i) => `${i.name} (${i.amount_label})`).join(', ')}</div></div>
                <button class="navbtn" onclick={(e) => { e.stopPropagation(); store.applyTemplate(t, isoDate()); }}>Log today</button>
              </div>
            </SwipeRow>
          {/each}
        </div>
      </div>
    {/if}
  {/each}
  {#if !store.templatesFor().length}
    <div class="empty"><strong>No templates yet</strong>Log your usual breakfast once, then tap ••• next to Breakfast on Today and choose “Save template”. After that it’s one tap.</div>
  {:else}
    <p class="pad small muted">Swipe left to delete. To change one, log it, adjust the items, then save it again with “Replace”.</p>
  {/if}
</div>
