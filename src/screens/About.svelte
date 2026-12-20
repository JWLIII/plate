<script lang="ts">
  import { store } from '../lib/store.svelte';
  import Icon from '../components/Icon.svelte';
</script>

<div class="page pushed">
  <div class="navbar">
    <div class="left"><button class="navbtn" onclick={() => store.pop()}><Icon name="back" />Settings</button></div>
    <div class="title">About</div>
    <div class="right"></div>
  </div>
  <div class="hero center">
    <img src="icons/icon-192.png" alt="" width="64" height="64" />
    <h2>Plate</h2>
    <p class="muted small">Version 1.0 · a household calorie and macro tracker</p>
  </div>
  <div class="section">
    <div class="section-header">Data sources</div>
    <div class="group">
      <div class="row col">
        <strong>USDA FoodData Central</strong>
        <span class="small muted">Whole-food and branded nutrition data. U.S. Department of Agriculture, Agricultural Research Service. Public domain (CC0 1.0). fdc.nal.usda.gov</span>
      </div>
      <div class="row col">
        <strong>Open Food Facts</strong>
        <span class="small muted">Packaged product data from scanned barcodes. © Open Food Facts contributors, available under the Open Database License (ODbL 1.0); individual contents under the Database Contents License. Plate keeps this data in its own Pantry_OFF tab. openfoodfacts.org</span>
      </div>
    </div>
  </div>
  <div class="section">
    <div class="section-header">Your data</div>
    <div class="group">
      <div class="row col"><span class="small muted">Everything you log lives in your own Google Sheet, and a copy stays on this phone so the app opens instantly and works offline. Nothing is sent anywhere else. Food searches go through your Apps Script, which holds the USDA key.</span></div>
    </div>
  </div>
</div>

<style>
  .hero { padding: 16px 0 20px; }
  .hero img { border-radius: 14px; }
  .hero h2 { margin: 8px 0 2px; }
  .col { flex-direction: column; align-items: flex-start; gap: 4px; }
</style>
