<script lang="ts">
  import { store } from './lib/store.svelte';
  import TabBar from './components/TabBar.svelte';
  import Sheet from './components/Sheet.svelte';
  import Toast from './components/Toast.svelte';
  import Onboarding from './screens/Onboarding.svelte';
  import Today from './screens/Today.svelte';
  import LogTab from './screens/LogTab.svelte';
  import MyFoods from './screens/MyFoods.svelte';
  import FoodDetail from './screens/FoodDetail.svelte';
  import RecipesTab from './screens/RecipesTab.svelte';
  import RecipeDetail from './screens/RecipeDetail.svelte';
  import SettingsTab from './screens/SettingsTab.svelte';
  import Connection from './screens/Connection.svelte';
  import Targets from './screens/Targets.svelte';
  import Meals from './screens/Meals.svelte';
  import SetupQR from './screens/SetupQR.svelte';
  import ImportRecipes from './screens/ImportRecipes.svelte';
  import About from './screens/About.svelte';
  import Templates from './screens/Templates.svelte';
  import AddFood from './sheets/AddFood.svelte';
  import Amount from './sheets/Amount.svelte';
  import Portion from './sheets/Portion.svelte';
  import Scanner from './sheets/Scanner.svelte';
  import LabelEntry from './sheets/LabelEntry.svelte';
  import Interview from './sheets/Interview.svelte';
  import NewRecipe from './sheets/NewRecipe.svelte';
  import RepeatDay from './sheets/RepeatDay.svelte';
  import SaveTemplate from './sheets/SaveTemplate.svelte';
  import Info from './sheets/Info.svelte';
  import EditIngredient from './sheets/EditIngredient.svelte';

  const roots = { today: Today, log: LogTab, recipes: RecipesTab, settings: SettingsTab } as const;
  const pages: Record<string, any> = { Today, MyFoods, FoodDetail, RecipeDetail, Connection, Targets, Meals, SetupQR, ImportRecipes, About, Templates };
  const sheets: Record<string, any> = { AddFood, Amount, Portion, Scanner, LabelEntry, Interview, NewRecipe, RepeatDay, SaveTemplate, Info, EditIngredient };

  let stack = $derived(store.stacks[store.tab]);
  let top = $derived(stack[stack.length - 1]);
  let Root = $derived(roots[store.tab]);
</script>

{#if !store.ready}
  <div class="loading"></div>
{:else if !store.profile}
  <Onboarding />
{:else}
  {#key store.profileId}
    {#if top}
      {@const P = pages[top.view]}
      {#key top.key}<P {...top.props} />{/key}
    {:else}
      <Root />
    {/if}
  {/key}
  <TabBar />
{/if}

{#each store.sheets as s, i (s.key)}
  {@const S = sheets[s.view]}
  <Sheet depth={i} onclose={() => (store.sheets = store.sheets.filter((x) => x.key !== s.key))}>
    <S {...s.props} />
  </Sheet>
{/each}

<Toast />

<style>
  .loading { position: fixed; inset: 0; background: var(--bg); }
</style>
