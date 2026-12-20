<script lang="ts">
  import { store, addDays, dateLabel, isoDate } from '../lib/store.svelte';
  let { toDate = isoDate() }: { toDate?: string } = $props();

  // last 21 days that have entries
  let days = $derived.by(() => {
    const out: { date: string; n: number; kcal: number; meals: string[] }[] = [];
    for (let i = 1; i <= 21; i++) {
      const d = addDays(toDate, -i);
      const e = store.entries(d);
      if (e.length) out.push({ date: d, n: e.length, kcal: e.reduce((s, x) => s + x.kcal, 0), meals: [...new Set(e.map((x) => store.mealName(x.meal)))] });
    }
    return out;
  });
  let picked = $state<string | null>(null);
  let other = $state('');

  async function copy(from: string) {
    await store.repeatDay(from, toDate);
    store.closeSheet();
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">Repeat a past day</div>
  <div class="right"></div>
</div>
<p class="pad muted small">Copies every item into {dateLabel(toDate).toLowerCase() === 'today' ? 'today' : dateLabel(toDate)}, each in the same meal it was in.</p>

<div class="section">
  <div class="group">
    {#each days as d (d.date)}
      <button class="row" onclick={() => (picked = d.date)}>
        <div class="main"><div class="name">{dateLabel(d.date)}</div><div class="sub">{d.n} items · {d.meals.join(', ')}</div></div>
        <span class="value num">{Math.round(d.kcal)} kcal</span>
        {#if picked === d.date}<span class="tick">✓</span>{/if}
      </button>
    {/each}
    {#if !days.length}<div class="row muted">No logged days in the last 3 weeks.</div>{/if}
  </div>
</div>
<div class="section">
  <div class="section-header">Or pick a date</div>
  <input class="field" type="date" bind:value={other} max={addDays(toDate, -1)} onchange={() => (picked = other || null)} />
</div>

{#if picked}
  {@const e = store.entries(picked)}
  <div class="section">
    <div class="section-header">{dateLabel(picked)}</div>
    <div class="group">
      {#each store.meals as m}
        {@const rows = e.filter((x) => x.meal === m.id)}
        {#if rows.length}
          <div class="row"><div class="main"><div class="name">{m.name}</div><div class="sub">{rows.map((r) => r.name).join(', ')}</div></div></div>
        {/if}
      {/each}
      {#if !e.length}<div class="row muted">Nothing logged that day.</div>{/if}
    </div>
  </div>
  <div class="pad"><button class="btn primary" disabled={!e.length} onclick={() => copy(picked!)}>Copy {e.length} items</button></div>
{/if}

<style>.tick { color: var(--accent); font-weight: 700; }</style>
