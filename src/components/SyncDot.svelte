<script lang="ts">
  import { store } from '../lib/store.svelte';
  let label = $derived.by(() => {
    const s = store.sync;
    if (s.state === 'unconfigured') return 'Not connected';
    if (s.state === 'syncing') return 'Syncing';
    if (s.state === 'offline') return s.pending ? `Offline · ${s.pending} waiting` : 'Offline';
    if (s.state === 'error') return 'Sync problem';
    return s.pending ? `${s.pending} waiting` : 'Synced';
  });
  let color = $derived(
    store.sync.state === 'error' ? 'var(--over)' : store.sync.state === 'offline' || store.sync.state === 'unconfigured' ? 'var(--text-3)'
      : store.sync.state === 'syncing' || store.sync.pending ? 'var(--carbs)' : 'var(--accent)'
  );
</script>

<button class="sync small" onclick={() => { store.selectTab('settings'); store.push('Connection'); }} aria-label="Sync status: {label}">
  <span class="d" class:pulse={store.sync.state === 'syncing'} style="background:{color}"></span>{label}
</button>

<style>
  .sync { display: inline-flex; align-items: center; gap: 6px; color: var(--text-2); min-height: 32px; padding: 0 8px; }
  .d { width: 7px; height: 7px; border-radius: 4px; }
  .pulse { animation: p 1s ease-in-out infinite alternate; }
  @keyframes p { from { opacity: .3; } to { opacity: 1; } }
</style>
