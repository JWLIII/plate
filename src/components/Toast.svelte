<script lang="ts">
  import { store } from '../lib/store.svelte';
</script>

{#if store.toast}
  {#key store.toast.key}
    <div class="toast" role="status">
      <span>{store.toast.text}</span>
      {#if store.toast.action}
        <button onclick={() => { store.toast?.action?.run(); store.toast = null; }}>{store.toast.action.label}</button>
      {/if}
    </div>
  {/key}
{/if}

<style>
  .toast {
    position: fixed; left: 16px; right: 16px; bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 12px); z-index: 60;
    background: rgba(40, 40, 42, 0.94); color: #fff; border-radius: 14px; padding: 12px 16px; display: flex;
    align-items: center; justify-content: space-between; gap: 12px; font-size: 15px; animation: in .25s ease;
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }
  button { color: #5ee08f; font-weight: 600; min-height: 32px; padding: 0 4px; }
  @keyframes in { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
