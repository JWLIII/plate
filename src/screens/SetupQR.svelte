<script lang="ts">
  import { onMount } from 'svelte';
  import QRCode from 'qrcode';
  import { store } from '../lib/store.svelte';
  import { getConnection } from '../lib/api';
  import Icon from '../components/Icon.svelte';

  let canvas = $state<HTMLCanvasElement>();
  let revealed = $state(false);
  const link = location.origin + location.pathname;

  async function draw() {
    revealed = true;
    const c = getConnection();
    if (!c) return;
    await new Promise((r) => setTimeout(r));
    await QRCode.toCanvas(canvas!, JSON.stringify({ plate: 1, url: c.url, token: c.token }), { width: 260, margin: 1 });
  }
  onMount(() => () => { revealed = false; });
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">Another phone</div>
    <div class="right"></div>
  </div>
  <div class="pad">
    {#if !store.connected}
      <div class="notice">
        <strong>This phone isn’t connected yet.</strong>
        Connect it first, then come back here to show the code to the other phone.
        <button class="btn primary" onclick={() => { store.pop(); store.push('Connection'); }}>Go to Connection</button>
      </div>
    {:else}
    <ol class="steps">
      <li>Text this link to the other phone and open it in <strong>Safari</strong>: <br /><span class="link">{link}</span></li>
      <li>On that phone, tap <strong>Scan setup code from the other phone</strong>.</li>
      <li>Point it at the code below. Then pick the name and add Plate to the Home Screen.</li>
    </ol>
    <div class="qrbox">
      {#if revealed}
        <canvas bind:this={canvas}></canvas>
        <p class="small muted center">This code contains the app token. Only show it to phones in your household.</p>
      {:else}
        <button class="btn primary" onclick={draw}><Icon name="qr" /> Show setup code</button>
      {/if}
    </div>
    {/if}
  </div>
</div>

<style>
  .steps { padding-left: 20px; line-height: 1.5; }
  .steps li { margin-bottom: 10px; }
  .link { color: var(--accent); word-break: break-all; user-select: all; -webkit-user-select: all; }
  .qrbox { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 16px; }
  .notice { background: var(--card); border-radius: 12px; padding: 16px; margin-top: 12px; display: flex; flex-direction: column; gap: 10px; line-height: 1.45; }
  canvas { background: #fff; padding: 12px; border-radius: 16px; }
</style>
