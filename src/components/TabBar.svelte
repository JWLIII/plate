<script lang="ts">
  import Icon from './Icon.svelte';
  import { store, type Tab } from '../lib/store.svelte';
  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'log', label: 'Log', icon: 'log' },
    { id: 'recipes', label: 'Recipes', icon: 'recipes' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];
</script>

<nav class="tabbar">
  {#each tabs as t}
    <button class:on={store.tab === t.id} onclick={() => store.selectTab(t.id)} aria-label={t.label}>
      <Icon name={t.icon} size={25} stroke={store.tab === t.id ? 2.2 : 1.8} />
      <span>{t.label}</span>
    </button>
  {/each}
</nav>

<style>
  .tabbar {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: flex;
    padding-bottom: var(--safe-bottom); height: calc(var(--tabbar-h) + var(--safe-bottom));
    background: var(--bar-bg); backdrop-filter: saturate(180%) blur(20px); -webkit-backdrop-filter: saturate(180%) blur(20px);
    border-top: 0.5px solid var(--sep);
  }
  button { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: var(--text-2); font-size: 10px; font-weight: 500; }
  button.on { color: var(--accent); }
</style>
