<script lang="ts">
  // Row with iOS-style swipe-left actions (Edit / Delete). Tap opens.
  import type { Snippet } from 'svelte';
  let { children, onopen, onedit, ondelete }: { children: Snippet; onopen?: () => void; onedit?: () => void; ondelete?: () => void } = $props();
  const W = (onedit ? 80 : 0) + (ondelete ? 80 : 0);
  let x = $state(0);
  let start: { x: number; y: number; base: number } | null = null;
  let horizontal: boolean | null = null;
  let moved = false;
  let dragging = $state(false);

  function down(e: PointerEvent) { start = { x: e.clientX, y: e.clientY, base: x }; horizontal = null; moved = false; dragging = true; }
  function move(e: PointerEvent) {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) horizontal = Math.abs(dx) > Math.abs(dy);
    if (horizontal) { moved = true; x = Math.min(0, Math.max(-W - 40, start.base + dx)); }
  }
  function up() {
    if (!start) return;
    if (horizontal) x = x < -W / 2 ? -W : 0;
    start = null;
    dragging = false;
  }
  function tap() { if (moved) return; if (x !== 0) { x = 0; return; } onopen?.(); }
</script>

<div class="swipe">
  <div class="actions" style="width:{W}px">
    {#if onedit}<button class="edit" onclick={() => { x = 0; onedit?.(); }}>Edit</button>{/if}
    {#if ondelete}<button class="del" onclick={() => { x = 0; ondelete?.(); }}>Delete</button>{/if}
  </div>
  <div class="front" style="transform: translateX({x}px); transition: {dragging ? 'none' : 'transform .25s ease'}"
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclick={tap} role="button" tabindex="0"
    onkeydown={(e) => e.key === 'Enter' && onopen?.()}>
    {@render children()}
  </div>
</div>

<style>
  .swipe { position: relative; overflow: hidden; touch-action: pan-y; }
  .actions { position: absolute; right: 0; top: 0; bottom: 0; display: flex; }
  .actions button { flex: 1; color: #fff; font-weight: 500; font-size: 15px; }
  .edit { background: #8e8e93; }
  .del { background: var(--danger); }
  .front { position: relative; background: var(--card); }
</style>
