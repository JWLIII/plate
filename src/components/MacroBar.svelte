<script lang="ts">
  // One macro row: grams · kcal · % with a bar and a target marker.
  let { label, cls, grams, kcal, pct, targetPct, targetGrams }: {
    label: string; cls: 'p' | 'c' | 'f'; grams: number; kcal: number; pct: number; targetPct: number; targetGrams: number;
  } = $props();
  let fill = $derived(Math.min(100, targetGrams > 0 ? (grams / targetGrams) * 100 : 0));
</script>

<div class="macro">
  <div class="top">
    <span class="name"><span class="dot bg-{cls}"></span>{label}</span>
    <span class="num"><strong>{Math.round(grams)} g</strong><span class="muted"> / {Math.round(targetGrams)} g</span></span>
  </div>
  <div class="bar"><div class="fill bg-{cls}" style="width:{fill}%"></div></div>
  <div class="bottom small muted num">
    <span>{Math.round(kcal)} kcal</span>
    <span><strong class={cls}>{Math.round(pct)}%</strong> of calories · target {Math.round(targetPct)}%</span>
  </div>
</div>

<style>
  .macro { padding: 12px 16px; }
  .top, .bottom { display: flex; justify-content: space-between; align-items: baseline; }
  .name { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
  .bar { height: 6px; border-radius: 3px; background: var(--fill); margin: 8px 0 6px; overflow: hidden; }
  .fill { height: 100%; border-radius: 3px; transition: width .4s ease; }
</style>
