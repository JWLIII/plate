<script lang="ts">
  import { store, isoDate, addDays } from '../lib/store.svelte';
  import { macroSplit } from '../lib/nutrition';
  import Icon from '../components/Icon.svelte';

  const today = isoDate();
  let month = $state(today.slice(0, 7)); // YYYY-MM

  let logged = $derived.by(() => {
    const m = new Map<string, number>();
    for (const l of store.live(store.tables.log)) if (l.profile_id === store.profileId) m.set(l.date, (m.get(l.date) ?? 0) + l.kcal);
    return m;
  });

  let cells = $derived.by(() => {
    const [y, mo] = month.split('-').map(Number);
    const first = new Date(y, mo - 1, 1);
    const days = new Date(y, mo, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(`${month}-${String(d).padStart(2, '0')}`);
    return out;
  });
  let monthLabel = $derived(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  function shiftMonth(n: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  let week = $derived.by(() => Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6);
    const t = store.dayTotals(d);
    return { d, t, s: macroSplit(t) };
  }));
  let max = $derived(store.settings.calorie_max);
  let chartMax = $derived(Math.max(max * 1.15, ...week.map((w) => w.t.kcal)));
  let avg = $derived.by(() => {
    const days = week.filter((w) => w.t.kcal > 0);
    if (!days.length) return null;
    const t = days.reduce((a, w) => ({ kcal: a.kcal + w.t.kcal, protein: a.protein + w.t.protein, carbs: a.carbs + w.t.carbs, fat: a.fat + w.t.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    return { kcal: t.kcal / days.length, s: macroSplit(t), n: days.length };
  });
  const dow = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' });
</script>

<div class="page">
  <div class="navbar"><div class="left"></div><div class="right">
    <button class="icon-btn" aria-label="Repeat a past day" onclick={() => store.openSheet('RepeatDay', { toDate: today })}><Icon name="repeat" /></button>
  </div></div>
  <h1 class="large-title">Log</h1>

  <div class="section">
    <div class="group">
      <button class="row tappable" onclick={() => store.push('MyFoods')}>
        <span class="ic"><Icon name="pantry" /></span>
        <div class="main"><div class="name">My Foods & Pantry</div><div class="sub">Scanned products, your foods, favorites, amounts</div></div>
        <span class="chev">›</span>
      </button>
      <button class="row tappable" onclick={() => store.push('Templates')}>
        <span class="ic"><Icon name="repeat" /></span>
        <div class="main"><div class="name">Meal templates</div><div class="sub">{store.templatesFor().length} saved</div></div>
        <span class="chev">›</span>
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-header"><span>Last 7 days</span>{#if avg}<span class="lower">avg {Math.round(avg.kcal)} kcal</span>{/if}</div>
    <div class="group chart">
      <div class="bars">
        {#each week as w (w.d)}
          <button class="col" onclick={() => store.push('Today', { date: w.d })} aria-label="Open {w.d}">
            <div class="track">
              <div class="maxline" style="bottom:{(max / chartMax) * 100}%"></div>
              <div class="stackbar" class:over={w.t.kcal > max} style="height:{(w.t.kcal / chartMax) * 100}%">
                {#if w.t.kcal > 0}
                  <div class="bg-f" style="flex:{w.s.fatPct}"></div>
                  <div class="bg-c" style="flex:{w.s.carbsPct}"></div>
                  <div class="bg-p" style="flex:{w.s.proteinPct}"></div>
                {/if}
              </div>
            </div>
            <div class="small muted num">{w.t.kcal ? Math.round(w.t.kcal) : '–'}</div>
            <div class="small" class:today={w.d === today}>{dow(w.d)}</div>
          </button>
        {/each}
      </div>
      <div class="legend small">
        <span><span class="dot bg-p"></span> Protein {avg ? Math.round(avg.s.proteinPct) : 0}% <span class="muted">/ {store.settings.protein_pct}%</span></span>
        <span><span class="dot bg-c"></span> Carbs {avg ? Math.round(avg.s.carbsPct) : 0}% <span class="muted">/ {store.settings.carbs_pct}%</span></span>
        <span><span class="dot bg-f"></span> Fat {avg ? Math.round(avg.s.fatPct) : 0}% <span class="muted">/ {store.settings.fat_pct}%</span></span>
      </div>
    </div>
    <div class="section-footer">Bars show calories split by macro; the line is your daily max ({max.toLocaleString()} kcal). Tap a day to open it.</div>
  </div>

  <div class="section">
    <div class="section-header"><span>History</span></div>
    <div class="group cal">
      <div class="calhead">
        <button class="icon-btn" aria-label="Previous month" onclick={() => shiftMonth(-1)}><Icon name="back" size={20} /></button>
        <strong>{monthLabel}</strong>
        <button class="icon-btn" aria-label="Next month" onclick={() => shiftMonth(1)} disabled={month >= today.slice(0, 7)}><Icon name="next" size={20} /></button>
      </div>
      <div class="grid">
        {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d}<div class="dh small muted">{d}</div>{/each}
        {#each cells as c}
          {#if c}
            {@const k = logged.get(c)}
            <button class="day" class:today={c === today} class:future={c > today} disabled={c > today} onclick={() => store.push('Today', { date: c })}>
              <span>{Number(c.slice(8))}</span>
              {#if k}<span class="mark" class:over={k > max}></span>{/if}
            </button>
          {:else}<div></div>{/if}
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .ic { color: var(--accent); display: inline-flex; }
  .lower { text-transform: none; }
  .chart { padding: 14px 12px 12px; }
  .bars { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .col { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .track { position: relative; width: 100%; height: 130px; display: flex; align-items: flex-end; justify-content: center; }
  .maxline { position: absolute; left: -3px; right: -3px; border-top: 1.5px dashed var(--text-3); }
  .stackbar { width: 60%; max-width: 28px; display: flex; flex-direction: column; border-radius: 6px; overflow: hidden; min-height: 0; }
  .stackbar.over { box-shadow: 0 0 0 2px var(--over); }
  .today { color: var(--accent); font-weight: 700; }
  .legend { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-top: 12px; padding: 0 4px; }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .cal { padding: 4px 8px 10px; }
  .calhead { display: flex; justify-content: space-between; align-items: center; }
  .calhead button:disabled { color: var(--text-3); }
  .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
  .dh { padding: 4px 0; }
  .day { height: 44px; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 22px; gap: 2px; font-variant-numeric: tabular-nums; }
  .day.today span:first-child { background: var(--accent); color: #fff; border-radius: 14px; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; }
  .day.future { color: var(--text-3); }
  .mark { width: 5px; height: 5px; border-radius: 3px; background: var(--accent); }
  .mark.over { background: var(--over); }
</style>
