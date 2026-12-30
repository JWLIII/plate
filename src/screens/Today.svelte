<script lang="ts">
  import { store, isoDate, addDays, dateLabel } from '../lib/store.svelte';
  import Summary from '../components/Summary.svelte';
  import SwipeRow from '../components/SwipeRow.svelte';
  import Icon from '../components/Icon.svelte';
  import SyncDot from '../components/SyncDot.svelte';
  import { targetGrams } from '../lib/nutrition';
  import type { LogRow } from '../lib/types';

  let { date: initial = null }: { date?: string | null } = $props();
  let date = $state(initial ?? isoDate());
  let isRoot = initial === null;

  // keep "Today" fresh if the app stays open past midnight
  $effect(() => {
    if (!isRoot) return;
    const t = setInterval(() => { if (date !== isoDate() && date === addDays(isoDate(), -1)) date = isoDate(); }, 60_000);
    return () => clearInterval(t);
  });

  let entries = $derived(store.entries(date));
  let totals = $derived(store.dayTotals(date));
  // Each meal's protein is shown against the whole day's gram target.
  let proteinTarget = $derived(targetGrams(store.settings.calorie_max, {
    protein: store.settings.protein_pct, carbs: store.settings.carbs_pct, fat: store.settings.fat_pct }).protein);
  let next = $derived(store.nextMeal(date));
  let yesterday = $derived(addDays(date, -1));
  let yEntries = $derived(store.entries(yesterday));

  function add(meal: string) { store.openSheet('AddFood', { meal, date }); }
  function open(e: LogRow) {
    if (e.ref_type === 'recipe') store.openSheet('Portion', { recipeId: e.ref_id, meal: e.meal, date, existing: e });
    else {
      const f = store.food(e.ref_type, e.ref_id);
      if (f) store.openSheet('Amount', { food: f, meal: e.meal, date, existing: e });
    }
  }
  function mealMenu(meal: string, rows: LogRow[]) {
    store.openSheet('SaveTemplate', { meal, rows });
  }
</script>

<div class="page" class:pushed={!isRoot}>
  <div class="navbar">
    <div class="left">
      {#if !isRoot}<button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Log</button>{/if}
    </div>
    <div class="right">
      <SyncDot />
    </div>
  </div>

  <div class="daynav">
    <button class="icon-btn" aria-label="Previous day" onclick={() => (date = addDays(date, -1))}><Icon name="back" /></button>
    <h1 class="large-title">{dateLabel(date)}</h1>
    <button class="icon-btn" aria-label="Next day" onclick={() => (date = addDays(date, 1))} disabled={date >= isoDate()}><Icon name="next" /></button>
  </div>
  {#if date !== isoDate()}<div class="subtitle">{date} · <button class="link" onclick={() => (date = isoDate())}>Back to today</button></div>{/if}

  <Summary {totals} settings={store.settings} />

  <div class="pad primary-add">
    <button class="btn primary" onclick={() => add(next)}><Icon name="plus" /> Add to {store.mealName(next)}</button>
  </div>

  {#each store.meals as m (m.id)}
    {@const rows = entries.filter((e) => e.meal === m.id)}
    {@const mealKcal = rows.reduce((s, r) => s + r.kcal, 0)}
    {@const mealProtein = rows.reduce((s, r) => s + r.protein, 0)}
    {@const yRows = yEntries.filter((e) => e.meal === m.id)}
    {@const tpls = store.templatesFor(m.id)}
    <div class="section">
      <div class="section-header plain">
        <span>{m.name}{#if rows.length}<span class="meal-protein num">{Math.round(mealProtein)} g protein{proteinTarget > 0 ? ` · ${Math.round((mealProtein / proteinTarget) * 100)}%` : ''}</span>{/if}</span>
        <span class="muted small num">{rows.length ? `${Math.round(mealKcal)} kcal` : ''}</span>
      </div>
      <div class="group">
        {#each rows as e (e.id)}
          <SwipeRow onopen={() => open(e)} onedit={() => open(e)} ondelete={() => store.deleteEntries([e])}>
            <div class="row">
              <div class="main">
                <div class="name">{e.name}</div>
                <div class="sub">{e.amount_label}{e.added_sugar == null && (e.sugar ?? 0) > 0 ? ' · added sugar unknown' : ''}</div>
              </div>
              <div class="value">{Math.round(e.kcal)}</div>
            </div>
          </SwipeRow>
        {/each}
        {#if !rows.length && (tpls.length || yRows.length)}
          <div class="quick">
            {#each tpls as t (t.id)}
              <button class="chip" onclick={() => store.applyTemplate(t, date, m.id)}>
                <span><Icon name="repeat" size={15} /> {t.name}</span><small>{t.items.length} items</small>
              </button>
            {/each}
            {#if yRows.length}
              <button class="chip" onclick={() => store.repeatMeal(yesterday, date, m.id)}>
                <span><Icon name="copy" size={15} /> Same as yesterday</span>
                <small>{yRows.length} item{yRows.length === 1 ? '' : 's'} · {Math.round(yRows.reduce((s, r) => s + r.kcal, 0))} kcal</small>
              </button>
            {/if}
          </div>
        {/if}
        <div class="row-actions">
          <button class="row action left" onclick={() => add(m.id)}><Icon name="plus" size={20} /> Add food</button>
          {#if rows.length}
            <button class="more icon-btn" aria-label="Save {m.name} as template" onclick={() => mealMenu(m.id, rows)}><Icon name="more" /></button>
          {/if}
        </div>
      </div>
    </div>
  {/each}

  <div class="section">
    <div class="group">
      <button class="row action left" onclick={() => store.openSheet('RepeatDay', { toDate: date })}><Icon name="repeat" size={20} /> Repeat a past day</button>
    </div>
    {#if !entries.length}
      <div class="section-footer">Nothing logged {date === isoDate() ? 'yet today' : 'this day'}. Tap “Add to {store.mealName(next)}”, or repeat a meal from yesterday.</div>
    {/if}
  </div>
</div>

<style>
  .daynav { display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
  .daynav .large-title { flex: 1; margin: 0 4px; font-size: 30px; }
  .daynav button:disabled { color: var(--text-3); }
  .link { color: var(--accent); font-size: 15px; }
  .primary-add { margin: -6px 0 22px; }
  .meal-protein { margin-left: 8px; font-size: 13px; font-weight: 500; color: var(--protein); white-space: nowrap; }
  .quick { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 12px 2px; }
  .quick .chip { background: var(--card-2); }
  .quick .chip span { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; }
  .row-actions { display: flex; align-items: center; border-top: 0.5px solid var(--sep); }
  .group > .row-actions:first-child { border-top: 0; }
  .row-actions .row { flex: 1; gap: 6px; }
  .row-actions .row::after { display: none; }
  .more { margin-right: 6px; }
</style>
