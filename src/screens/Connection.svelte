<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { call, getConnection, setConnection, looksLikeAppsScriptUrl, ApiError } from '../lib/api';
  import Icon from '../components/Icon.svelte';

  const cur = getConnection();
  let url = $state(cur?.url ?? '');
  let token = $state(cur?.token ?? '');
  let showToken = $state(false);
  let status = $state<{ ok: boolean; text: string } | null>(null);
  let testing = $state(false);

  async function test() {
    testing = true;
    status = null;
    try {
      const r = await call<{ usda: boolean; sheet: string }>('ping', {}, { url: url.trim(), token: token.trim() });
      setConnection({ url, token });
      store.setConnected(true);
      status = { ok: true, text: `Connected to “${r.sheet}”.${r.usda ? '' : ' USDA_API_KEY isn’t set yet, so food search won’t work.'}` };
      await store.runSync();
    } catch (e) {
      status = { ok: false, text: (e as ApiError).message };
    } finally {
      testing = false;
    }
  }
  function scanSetup() {
    store.openSheet('Scanner', {
      mode: 'qr',
      title: 'Scan setup code',
      hint: 'Point at the Plate setup code on the other phone or computer.',
      oncode: async (text: string) => {
        store.closeAllSheets();
        try {
          const d = JSON.parse(text);
          if (d.plate !== 1 || !looksLikeAppsScriptUrl(d.url) || !d.token) throw new Error();
          url = d.url; token = d.token;
          await test();
        } catch {
          status = { ok: false, text: 'That isn’t a Plate setup code.' };
        }
      }
    });
  }

  function disconnect() {
    if (!confirm('Disconnect this phone? Entries stay on the phone; nothing is deleted from the Sheet.')) return;
    setConnection(null);
    store.setConnected(false);
    url = ''; token = '';
  }
  const ago = (t: number) => (t ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'never');
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">Connection</div>
    <div class="right"></div>
  </div>
  <div class="spacer"></div>

  {#if !store.connected}
    <div class="pad">
      <button class="btn primary" onclick={scanSetup}><Icon name="qr" /> Scan setup code</button>
      <p class="small muted center">Easiest: scan the code shown on the other phone (Settings → Set up another phone). Or paste the details below.</p>
    </div>
  {/if}

  <div class="section">
    <div class="section-header">Apps Script web app</div>
    <div class="group">
      <div class="row col"><span class="small muted">Web app URL</span>
        <input class="plain" bind:value={url} placeholder="https://script.google.com/macros/s/…/exec" autocapitalize="off" autocorrect="off" spellcheck="false" />
      </div>
      <div class="row col"><span class="small muted">App token</span>
        <div class="tokrow">
          <input class="plain" type={showToken ? 'text' : 'password'} bind:value={token} placeholder="Paste the APP_TOKEN" autocapitalize="off" autocorrect="off" spellcheck="false" />
          <button class="navbtn" onclick={() => (showToken = !showToken)}>{showToken ? 'Hide' : 'Show'}</button>
        </div>
      </div>
    </div>
    {#if url && !looksLikeAppsScriptUrl(url)}<div class="section-footer bad">That doesn’t look like an Apps Script URL. It should end in /exec.</div>{/if}
  </div>

  <div class="pad"><button class="btn primary" disabled={!url || !token || testing} onclick={test}>{testing ? 'Connecting…' : 'Save & test connection'}</button></div>
  {#if status}<p class="pad small" class:bad={!status.ok} class:good={status.ok}>{status.text}</p>{/if}
  <div class="spacer"></div>

  {#if store.connected}
    <div class="section">
      <div class="section-header">Sync</div>
      <div class="group">
        <div class="row"><span class="main">Status</span><span class="value">{store.sync.state === 'idle' ? 'Up to date' : store.sync.state}</span></div>
        <div class="row"><span class="main">Waiting to upload</span><span class="value">{store.sync.pending}</span></div>
        <div class="row"><span class="main">Last synced</span><span class="value">{ago(store.sync.last)}</span></div>
        <button class="row action" onclick={() => store.runSync()}>Sync now</button>
      </div>
      {#if store.sync.message}<div class="section-footer bad">{store.sync.message}</div>{/if}
      <div class="section-footer">Entries save on this phone first and upload in the background, so Plate works with a weak signal.</div>
    </div>
    <div class="section"><div class="group"><button class="row destructive" onclick={disconnect}>Disconnect this phone</button></div></div>
  {/if}
</div>

<style>
  .col { flex-direction: column; align-items: stretch; gap: 4px; }
  .plain { border: 0; outline: none; background: transparent; width: 100%; font-size: 15px; }
  .tokrow { display: flex; align-items: center; }
  .bad { color: var(--danger); }
  .good { color: var(--accent); }
</style>
