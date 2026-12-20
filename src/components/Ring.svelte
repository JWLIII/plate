<script lang="ts">
  // Calm calorie ring: eaten vs max. Turns the "over" colour past the max.
  let { value, max, size = 150 }: { value: number; max: number; size?: number } = $props();
  const stroke = 14;
  let r = $derived((size - stroke) / 2);
  let c = $derived(2 * Math.PI * r);
  let frac = $derived(max > 0 ? Math.min(value / max, 1) : 0);
  let over = $derived(value > max);
  let remaining = $derived(Math.round(max - value));
</script>

<div class="ring" style="width:{size}px;height:{size}px">
  <svg width={size} height={size} viewBox="0 0 {size} {size}">
    <circle cx={size / 2} cy={size / 2} {r} fill="none" stroke="var(--fill)" stroke-width={stroke} />
    <circle cx={size / 2} cy={size / 2} {r} fill="none" stroke={over ? 'var(--over)' : 'var(--accent)'} stroke-width={stroke}
      stroke-linecap="round" stroke-dasharray={c} stroke-dashoffset={c * (1 - frac)}
      transform="rotate(-90 {size / 2} {size / 2})" style="transition: stroke-dashoffset .5s ease" />
  </svg>
  <div class="label">
    <div class="big num" class:over>{Math.abs(remaining).toLocaleString()}</div>
    <div class="small muted">{over ? 'kcal over' : 'kcal left'}</div>
  </div>
</div>

<style>
  .ring { position: relative; flex: none; }
  .label { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .big { font-size: 32px; font-weight: 700; letter-spacing: -0.5px; line-height: 1.1; }
  .big.over { color: var(--over); }
</style>
