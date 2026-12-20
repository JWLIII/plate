# Plate

A calm, fast calorie and macro tracker for a two-person household, built as an iPhone web app (PWA) and installed from Safari to the Home Screen.

- **Per person:** daily log, calorie max, macro % targets, meal names, meal templates, standard amounts, recents and favorites.
- **Shared:** recipes, the Pantry (scanned products), and cached USDA foods.
- **Tracks only:** calories, protein, carbs, fat (grams, kcal and % vs. target), plus added vs. natural sugar, dietary fiber and soluble fiber.
- **Data:** a Google Sheet in your Drive, reached through a Google Apps Script web app. Each phone keeps a full offline copy in IndexedDB and syncs in the background.

## How it fits together

```
iPhone (Safari / Home Screen)          Google (your account)
┌──────────────────────────┐  HTTPS   ┌───────────────────────────┐
│ Plate PWA (GitHub Pages) │ ───────▶ │ Apps Script web app       │
│  IndexedDB copy + outbox │  POST    │  token check, LockService │
└──────────────────────────┘ text/plain│  USDA key (Script Props)  │
                                       │  Open Food Facts proxy    │
                                       └────────────┬──────────────┘
                                                    ▼
                                       Google Sheet (one tab per table)
```

- Requests are `POST` with a `text/plain` body, which avoids a CORS preflight. Apps Script answers through its usual redirect, which returns `Access-Control-Allow-Origin: *`.
- The **USDA key** lives only in Apps Script's Script Properties. It is never in this repo, the app bundle, URLs or logs.
- The **app token** is entered once per phone (or by scanning the setup QR code) and kept in that phone's local storage. It travels in the request body, never in a URL.
- Open Food Facts requests also go through Apps Script, so they can carry a proper `User-Agent`.

### Sheet tabs

| Tab | Shared? | Contents |
|---|---|---|
| `Profiles` | — | id, name |
| `Settings` | per profile | calorie max, macro %, meals (JSON), last recipe portions (JSON) |
| `Foods_USDA` | shared | cached USDA foods, per 100 g, plus household portions (JSON) |
| `Pantry_OFF` | shared | Open Food Facts products (kept separate for ODbL) |
| `Custom_Foods` | shared | foods typed from a label |
| `Standard_Amounts` | per profile | "1 fillet = 170 g" |
| `Recipes` | shared | name, servings, notes, source, status, interview draft (JSON) |
| `Recipe_Ingredients` | shared | recipe id, food reference, grams, original text, answers (JSON), flags |
| `Meal_Templates` | per profile | named meals and their items (JSON) |
| `Log` | per profile | date, meal, food or recipe reference, amount, computed kcal/P/F/C/sugars |
| `Favorites` | per profile | food references |
| `Densities` | shared | remembered volume→weight and piece weights |

Every row has `id`, `updated_at`, `synced_at` and `deleted`. Changes merge by "last edit wins" per row, under a script lock, so both phones can write at the same time. Nutrients are stored **per 100 g**; each `Log` row also stores its own computed values, so editing a food later never changes past days.

## Setup (once)

1. **USDA API key.** Sign up at <https://fdc.nal.usda.gov/api-key-signup>; the key arrives by email. It goes **only** into Apps Script (step 2).
2. **Google Sheet + Apps Script.**
   1. Create a blank Google Sheet named **Plate** in the Google account you chose.
   2. **Extensions → Apps Script.** Replace the contents of `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs). Save.
   3. **Project Settings (gear) → Script Properties → Add**: `APP_TOKEN` = a long random token, `USDA_API_KEY` = your key, and optionally `APP_URL` = the app's web address.
   4. **Deploy → New deployment → Select type: Web app.** Execute as: **Me**. Who has access: **Anyone**. Deploy, authorize, and copy the **Web app URL** (ends in `/exec`).
3. **GitHub Pages.** Push this repo to GitHub, then **Settings → Pages → Source: GitHub Actions**. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`.
4. **First iPhone.** Open the Pages URL in Safari, pick your name, then **Settings → Connection**: paste the web app URL and token, and tap *Save & test*. Set your targets in **Settings → Calories & macros**.
5. **Home Screen.** Safari → Share → **Add to Home Screen**. Open Plate from the icon and try the barcode scanner once to grant camera access.
6. **Second iPhone.** Open the same link in Safari and tap **Scan setup code from the other phone**. On the first phone: **Settings → Set up another phone → Show setup code**. Pick the other name, set targets, add to Home Screen.

## Deploying updates

- **App:** commit and push to `main`. GitHub Actions rebuilds and publishes within a couple of minutes. Phones pick up the new version the next time Plate is opened (the service worker updates itself).
- **Apps Script, keeping the same URL:** paste the new code and save, then **Deploy → Manage deployments → (pencil) Edit → Version: New version → Deploy**. Don't use *New deployment*, which creates a new URL.

## Recipe import

Settings → **Import recipes** takes a JSON file described in [`docs/recipe-import-schema.md`](docs/recipe-import-schema.md). Imported recipes wait in **Needs answers** until their questions are answered.

## Development

```bash
npm install
npm test          # nutrition math, parser, interview flow, import schema
npm run dev       # http://localhost:5173/plate/
npm run build
node scripts/make-icons.mjs   # regenerate app icons and iPhone launch screens
```

Code map:

- `src/lib/nutrition.ts`: per-100 g scaling, recipe totals, portions, 4/9/4 split, added vs. natural sugar, fiber
- `src/lib/units.ts`: units and amount → grams
- `src/lib/parse.ts`: ingredient-line parser
- `src/lib/interview.ts`: the recipe question flow
- `src/lib/importer.ts`: import-file reader
- `src/lib/sources.ts`: USDA and Open Food Facts mapping, barcode handling
- `src/lib/store.svelte.ts`: app state, offline storage, sync, all actions
- `apps-script/Code.gs`: the backend

## Data sources and licences

- **USDA FoodData Central**: public domain (CC0 1.0).
- **Open Food Facts**: Open Database License (ODbL 1.0). Stored in its own `Pantry_OFF` tab and credited in the app's About screen.
