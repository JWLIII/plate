<script lang="ts">
  // A sheet that slides up. Drag the grabber (or the header) down to dismiss.
  import type { Snippet } from 'svelte';
  let { onclose, children, depth = 0, tall = true }: { onclose: () => void; children: Snippet; depth?: number; tall?: boolean } = $props();
  let dy = $state(0);
  let startY: number | null = null;
  let closing = $state(false);

  function down(e: PointerEvent) { startY = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }
  function move(e: PointerEvent) { if (startY !== null) dy = Math.max(0, e.clientY - startY); }
  function up() {
    if (startY === null) return;
    startY = null;
    if (dy > 110) close(); else dy = 0;
  }
  function close() { closing = true; setTimeout(onclose, 220); }
</script>

<div class="backdrop" class:closing onclick={close} role="presentation"></div>
<div class="sheet" class:tall class:closing style="transform: translateY({dy}px); top: calc(var(--safe-top) + {10 + depth * 10}px)" role="dialog" aria-modal="true">
  <div class="grab" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="presentation"><span></span></div>
  <div class="content">{@render children()}</div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.32); z-index: 40; animation: fade .25s ease; }
  .backdrop.closing { opacity: 0; transition: opacity .2s; }
  .sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; background: var(--bg); border-radius: 12px 12px 0 0;
    display: flex; flex-direction: column; animation: up .32s cubic-bezier(0.2, 0.9, 0.25, 1); overflow: hidden;
    box-shadow: 0 -2px 20px rgba(0, 0, 0, 0.12);
  }
  .sheet.closing { transform: translateY(100%) !important; transition: transform .22s ease-in; }
  .grab { height: 22px; display: flex; justify-content: center; align-items: center; flex: none; touch-action: none; }
  .grab span { width: 36px; height: 5px; border-radius: 3px; background: var(--fill-2); }
  .content { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: calc(var(--safe-bottom) + 20px); }
  @keyframes up { from { transform: translateY(100%); } to { transform: translateY(0); } }
  @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .sheet, .backdrop { animation: none; } }
</style>
