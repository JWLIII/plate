<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { pctsValid, targetGrams } from '../lib/nutrition';
  import Icon from '../components/Icon.svelte';

  const s = store.settings;
  let kcal = $state<number | null>(s.calorie_max);
  let p = $state<number | null>(s.protein_pct);
  let c = $state<number | null>(s.carbs_pct);
  let f = $state<number | null>(s.fat_pct);
  let total = $derived((p ?? 0) + (c ?? 0) + (f ?? 0));
  let ok = $derived(!!kcal && kcal > 0 && pctsValid(p ?? 0, c ?? 0, f ?? 0));
  let g = $derived(targetGrams(kcal ?? 0, { protein: p ?? 0, carbs: c ?? 0, fat: f ?? 0 }));
  let nameDraft = $state(store.profile?.name ?? '');

  async function save() {
    if (!ok) return;
    const cur = store.settings;
    await store.put('settings', { ...cur, id: cur.id === 'none' ? store.profileId! : cur.id, profile_id: store.profileId!, calorie_max: kcal!, protein_pct: p!, carbs_pct: c!, fat_pct: f! });
    if (store.profile && nameDraft.trim() && nameDraft.trim() !== store.profile.name) await store.put('profiles', { ...store.profile, name: nameDraft.trim() });
    store.pop();
    store.showToast('Targets saved');
  }
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">Targets</div>
    <div class="right"><button class="navbtn strong" disabled={!ok} onclick={save}>Save</button></div>
  </div>
  <div class="spacer"></div>
  <div class="section">
    <div class="group">
      <label class="row"><span class="main">Your name</span><input class="inline" bind:value={nameDraft} /></label>
    </div>
  </div>
  <div class="section">
    <div class="group">
      <label class="row"><span class="main">Daily calorie max</span><input class="inline" type="number" inputmode="numeric" bind:value={kcal} /><span class="muted">kcal</span></label>
    </div>
  </div>
  <div class="section">
    <div class="section-header">Macros (% of calories)</div>
    <div class="group">
      <label class="row"><span class="main"><span class="dot bg-p"></span> Protein</span><input class="inline" type="number" inputmode="numeric" bind:value={p} /><span class="muted">% · {Math.round(g.protein)} g</span></label>
      <label class="row"><span class="main"><span class="dot bg-c"></span> Carbs</span><input class="inline" type="number" inputmode="numeric" bind:value={c} /><span class="muted">% · {Math.round(g.carbs)} g</span></label>
      <label class="row"><span class="main"><span class="dot bg-f"></span> Fat</span><input class="inline" type="number" inputmode="numeric" bind:value={f} /><span class="muted">% · {Math.round(g.fat)} g</span></label>
    </div>
    <div class="section-footer" class:bad={Math.abs(total - 100) > 0.01}>
      Total {total}%{Math.abs(total - 100) > 0.01 ? ` — must add up to 100% (${total > 100 ? 'remove' : 'add'} ${Math.abs(100 - total)}%)` : ' ✓'}
    </div>
  </div>
</div>

<style>
  .inline { width: 70px !important; }
  .main .dot { margin-right: 6px; }
  .bad { color: var(--danger); }
</style>
