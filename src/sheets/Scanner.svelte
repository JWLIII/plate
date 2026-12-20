<script lang="ts">
  import { onMount } from 'svelte';
  import { store } from '../lib/store.svelte';
  import { startScanner, type Scanner } from '../lib/scanner';
  import { ApiError } from '../lib/api';
  import type { Food } from '../lib/types';

  let { mode = 'barcode', title = '', hint = '', oncode, onfood }: {
    mode?: 'barcode' | 'qr'; title?: string; hint?: string; oncode?: (text: string) => void; onfood?: (f: Food) => void;
  } = $props();

  let video: HTMLVideoElement;
  let scanner: Scanner | null = null;
  let state = $state<'starting' | 'scanning' | 'looking' | 'notfound' | 'error' | 'denied'>('starting');
  let message = $state('');
  let typed = $state('');
  let code = $state('');

  onMount(() => {
    start();
    return () => scanner?.stop();
  });

  async function start() {
    state = 'starting';
    try {
      scanner = await startScanner(video, mode, handle);
      state = 'scanning';
    } catch (e: any) {
      state = e?.name === 'NotAllowedError' ? 'denied' : 'error';
      message = e?.name === 'NotAllowedError'
        ? 'Camera access is off for this site.'
        : 'The camera couldn’t start. You can type the barcode number instead.';
    }
  }

  async function handle(text: string) {
    scanner?.stop();
    if (mode === 'qr' || oncode) { oncode?.(text); return; }
    await lookup(text);
  }

  async function lookup(text: string) {
    code = text.replace(/\D/g, '');
    if (code.length < 8) { message = 'That doesn’t look like a barcode number.'; return; }
    state = 'looking';
    try {
      const f = await store.lookupBarcode(code);
      if (f) { onfood?.(f); return; }
      state = 'notfound';
    } catch (e) {
      state = 'error';
      message = (e as ApiError).message;
    }
  }

  function enterLabel() {
    store.openSheet('LabelEntry', { barcode: code, onsaved: (f: Food) => { store.closeSheet(); onfood?.(f); } });
  }
</script>

<div class="navbar">
  <div class="left"><button class="navbtn" onclick={() => store.closeSheet()}>Cancel</button></div>
  <div class="title">{title || (mode === 'qr' ? 'Scan code' : 'Scan barcode')}</div>
  <div class="right"></div>
</div>

<div class="viewer" class:hidden={state !== 'scanning' && state !== 'starting'}>
  <video bind:this={video} playsinline muted autoplay></video>
  <div class="frame" class:qr={mode === 'qr'}></div>
  {#if state === 'starting'}<div class="overlay small">Starting camera…</div>{/if}
</div>

<div class="pad status">
  {#if state === 'scanning'}
    <p class="muted center">{hint || (mode === 'qr' ? 'Point at the setup code.' : 'Hold the barcode inside the frame. UPC and EAN work.')}</p>
  {:else if state === 'looking'}
    <p class="center">Looking up {code}…</p>
    <p class="small muted center">Checking your Pantry, Open Food Facts, then USDA brands.</p>
  {:else if state === 'notfound'}
    <div class="empty"><strong>Not found</strong>Barcode {code} isn’t in Open Food Facts or USDA. Add it from the label and it’ll be in your Pantry next time.</div>
    <button class="btn primary" onclick={enterLabel}>Enter from the label</button>
    <div class="spacer"></div>
    <button class="btn gray" onclick={start}>Scan again</button>
  {:else if state === 'denied'}
    <div class="empty"><strong>Camera access needed</strong>{message}<br />On iPhone: Settings → Apps → Safari → Camera → Allow. If you use Plate from the Home Screen, close and reopen it after changing this.</div>
    <button class="btn gray" onclick={start}>Try again</button>
  {:else if state === 'error'}
    <div class="empty">{message}</div>
    <button class="btn gray" onclick={start}>Try again</button>
  {/if}

  {#if mode === 'barcode' && state !== 'looking'}
    <div class="typed">
      <input class="field" inputmode="numeric" placeholder="Or type the barcode number" bind:value={typed} onkeydown={(e) => e.key === 'Enter' && lookup(typed)} />
      <button class="btn secondary" style="width:auto" onclick={() => lookup(typed)} disabled={typed.replace(/\D/g, '').length < 8}>Look up</button>
    </div>
  {/if}
</div>

<style>
  .viewer { position: relative; margin: 8px 16px 12px; border-radius: 16px; overflow: hidden; background: #000; aspect-ratio: 3 / 4; max-height: 52vh; }
  .viewer.hidden { display: none; }
  video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .frame { position: absolute; left: 5%; right: 5%; top: 32%; bottom: 32%; border: 2.5px solid rgba(255,255,255,.9); border-radius: 14px; box-shadow: 0 0 0 9999px rgba(0,0,0,.35); }
  .frame.qr { left: 15%; right: 15%; top: 50%; bottom: auto; aspect-ratio: 1; transform: translateY(-50%); }
  .overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #fff; }
  .typed { display: flex; gap: 8px; margin-top: 14px; }
</style>
