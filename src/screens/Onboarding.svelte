<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { setConnection, looksLikeAppsScriptUrl } from '../lib/api';
  import Icon from '../components/Icon.svelte';

  let editing = $state<string | null>(null);
  let draftName = $state('');
  let msg = $state('');

  function startEdit(id: string, name: string) { editing = id; draftName = name.startsWith('Person ') ? '' : name; }
  async function saveName(id: string) {
    const p = store.profiles.find((x) => x.id === id);
    if (p && draftName.trim()) await store.put('profiles', { ...p, name: draftName.trim() });
    editing = null;
  }

  function scanSetup() {
    store.openSheet('Scanner', {
      mode: 'qr',
      title: 'Scan setup code',
      hint: 'On the other phone: Settings → Set up another phone.',
      oncode: async (text: string) => {
        try {
          const d = JSON.parse(text);
          if (d.plate !== 1 || !looksLikeAppsScriptUrl(d.url) || !d.token) throw new Error();
          setConnection({ url: d.url, token: d.token });
          store.setConnected(true);
          msg = 'Connected. Loading your household…';
          store.closeAllSheets();
          await store.runSync();
          msg = store.sync.state === 'idle' ? 'Connected. Now pick who’s using this phone.' : store.sync.message;
        } catch {
          msg = 'That isn’t a Plate setup code.';
        }
      }
    });
  }
</script>

<div class="page onboard">
  <div class="hero">
    <img src="icons/icon-192.png" alt="" width="76" height="76" />
    <h1>Who’s using this phone?</h1>
    <p class="muted">Each of you keeps your own log and targets. Recipes and the Pantry are shared.</p>
  </div>

  <div class="section">
    <div class="group">
      {#each store.profiles as p (p.id)}
        {#if editing === p.id}
          <div class="row">
            <input class="field" placeholder="Name" bind:value={draftName} onkeydown={(e) => e.key === 'Enter' && saveName(p.id)} />
            <button class="navbtn strong" onclick={() => saveName(p.id)}>Save</button>
          </div>
        {:else}
          <div class="row">
            <button class="main pick" onclick={() => store.chooseProfile(p.id)}>
              <span class="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
              <span class="name">{p.name}</span>
            </button>
            <button class="icon-btn" aria-label="Rename {p.name}" onclick={() => startEdit(p.id, p.name)}><Icon name="edit" size={19} /></button>
          </div>
        {/if}
      {/each}
    </div>
    <div class="section-footer">Tap the pencil to put in your names. You can switch later in Settings.</div>
  </div>

  {#if !store.connected}
    <div class="section">
      <div class="group">
        <button class="row action left" onclick={scanSetup}><Icon name="qr" /> Scan setup code from the other phone</button>
      </div>
      <div class="section-footer">Setting up the first phone? Pick your name above, then go to Settings → Connection.</div>
    </div>
  {/if}
  {#if msg}<p class="center muted pad">{msg}</p>{/if}
</div>

<style>
  .onboard { padding-bottom: 40px; }
  .hero { text-align: center; padding: 40px 28px 24px; }
  .hero img { border-radius: 18px; }
  h1 { font-size: 28px; margin: 16px 0 8px; }
  .pick { display: flex; align-items: center; gap: 12px; text-align: left; min-height: 52px; }
  .avatar { width: 40px; height: 40px; border-radius: 20px; background: var(--accent-soft); color: var(--accent); display: inline-flex; align-items: center; justify-content: center; font-weight: 700; }
  .name { font-size: 19px; font-weight: 500; }
</style>
