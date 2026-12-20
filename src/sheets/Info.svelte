<script lang="ts">
  import { store } from '../lib/store.svelte';
</script>

<div class="navbar">
  <div class="left"></div>
  <div class="title">How Plate counts</div>
  <div class="right"><button class="navbtn strong" onclick={() => store.closeSheet()}>Done</button></div>
</div>
<div class="pad prose">
  <h3>Calories</h3>
  <p>The big number is the sum of each food’s <strong>label calories</strong> (from USDA, Open Food Facts or the label you typed). That’s what counts against your daily max.</p>
  <h3>Macro percentages</h3>
  <p>Each macro’s calories use the standard factors: <strong>protein 4</strong>, <strong>carbs 4</strong> and <strong>fat 9</strong> kcal per gram. The % split is each macro’s share of those 4/9/4 calories.</p>
  <p>Label calories and 4/9/4 calories often differ a little (fiber, alcohol, rounding, and different calculation methods), so the macro calories may not add up exactly to the headline number. That’s expected.</p>
  <h3>Added and natural sugar</h3>
  <p><strong>Added sugar</strong> comes from the label’s “Added Sugars” line. Sweeteners themselves (brown or white sugar, honey, maple syrup) count fully as added.</p>
  <p><strong>Natural sugar</strong> is total sugar minus added sugar. For whole foods (fruit, vegetables, plain fish) all sugar is natural.</p>
  <p>If a packaged item doesn’t list added sugar, Plate shows <em>added sugar unknown</em> rather than guessing. You can type it in from the label in Log → My Foods.</p>
  <h3>Fiber</h3>
  <p><strong>Dietary fiber</strong> is part of carbohydrate, as on US labels: it isn’t subtracted from carbs or calories.</p>
  <p><strong>Soluble fiber</strong> comes from the label, Open Food Facts or USDA when they report it. USDA lists it for very few whole foods, so soluble fiber is often partly unknown: Plate then shows <em>≥</em> (at least) the amount it knows, or <em>unknown</em>. You can fill in fiber values from a label in the food’s details.</p>
  <h3>History stays put</h3>
  <p>Each log entry stores its own numbers, so editing a food or recipe later doesn’t change past days.</p>
</div>
<style>
  .prose h3 { font-size: 17px; margin: 18px 0 6px; }
  .prose p { margin: 0 0 10px; line-height: 1.45; color: var(--text); }
</style>
