# Plate recipe import file (schema `plate-recipes/1`)

Plate's **Settings → Import recipes** screen accepts one JSON file (choose the file, or paste its contents). Each recipe lands in **Recipes → Needs answers**, where Plate walks through its open questions one at a time, the same way as typing in a recipe by hand. Progress is saved after every tap, so you can stop and resume whenever you like.

This document is written for whoever generates the file (for example, Claude reading a recipe folder in Google Drive).

## Rules for generating the file

1. **Never copy nutrition panels from recipe pages.** Plate always calculates from ingredients.
2. Keep `original` exactly as written in the recipe. Plate shows it next to every question.
3. Parse what is clear (`amount`, `unit`, `food`). Anything uncertain becomes a **question**: don't guess.
4. Ask only what changes the numbers. Salt, water and "to taste" spices need no questions.
5. Mark packaged products (`"packaged": true`): Dijon mustard, panko, butter, sun-dried tomatoes in a jar, brown sugar, sauces, cheese crumbles. Plate offers **Scan it** for each one that isn't in the Pantry yet.
6. Use `usda_query` to steer the USDA search toward the right whole food, e.g. `"Fish, salmon, Atlantic, farmed, raw"`.

## Top level

```json
{
  "schema": "plate-recipes/1",
  "generated_at": "2026-12-20T10:00:00Z",
  "recipes": [ /* Recipe objects */ ]
}
```

A bare array of recipes is also accepted.

## Recipe

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | Recipe title |
| `servings` | number or null | yes | How many servings the recipe makes. `null` → Plate asks first |
| `source_file` | string | no | Path or name of the file in Drive, shown on the recipe screen |
| `notes` | string | no | Free text (e.g. "Bluehouse Salmon (land-raised farmed Atlantic)") |
| `directions` | string | no | Steps, one per line. Used to spot ingredients used in two steps when no questions are given |
| `ingredients` | Ingredient[] | yes | In recipe order |

## Ingredient

| Field | Type | Required | Notes |
|---|---|---|---|
| `original` | string | yes | Exact line from the recipe, e.g. `"1 to 1½ lb salmon fillets"` |
| `amount` | number or null | no | Lower bound for ranges. `null` if no amount ("to taste") |
| `amount_max` | number or null | no | Upper bound of a range (`1.5` for "1 to 1½ lb") |
| `unit` | string or null | no | `g`, `kg`, `oz`, `lb`, `ml`, `l`, `tsp`, `tbsp`, `cup`, `fl oz`, `piece`, `clove`, `fillet`, `slice`, `can`, `jar`, `package`, `medium`, `large`, `small`. `null` means "whole item" (e.g. "½ red onion") |
| `food` | string | yes | The food on its own, e.g. `"salmon fillets"` |
| `package_grams` | number or null | no | Net weight for "1 jar (8.5 oz)" → `241` |
| `optional` | boolean | no | `true` → Plate asks "Include it?" unless your questions cover it |
| `packaged` | boolean | no | `true` → Plate offers barcode scanning |
| `usda_query` | string | no | Better search text for USDA |
| `notes` | string | no | e.g. `"oil-packed, drained"` |
| `questions` | Question[] | no | If present (even `[]`), Plate uses exactly these. If absent, Plate generates its own from the parsed fields |

## Question

```json
{
  "id": "range",
  "kind": "choice",
  "text": "Recipe says 1 to 1½ lb. How much do you use?",
  "options": [
    { "label": "1 lb",  "set": { "amount": 1,    "amount_max": null } },
    { "label": "1¼ lb", "set": { "amount": 1.25, "amount_max": null } },
    { "label": "1½ lb", "set": { "amount": 1.5,  "amount_max": null } },
    { "label": "Weigh each time", "set": { "amount_max": null, "weigh_each_log": true } }
  ]
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | string | Unique within the ingredient. Common ids: `range`, `or`, `type`, `optional`, `homemade`, `used_twice`, `drained` |
| `kind` | `"choice"`, `"number"` or `"weigh"` | `choice` = buttons. `number` = type a number. `weigh` = a number in grams, plus a "Weigh the first time I log it" button |
| `text` | string | The question shown, short and plain |
| `options` | Option[] | For `choice` (2–5 options) |
| `sets` | `"grams"` or `"amount"` | For `number`: what the typed number replaces (default `grams`) |
| `unit` | string | For `number`: label after the box (default `g`) |
| `later` | Option | For `number`/`weigh`: an extra button, e.g. `{ "label": "Weigh the first time I log it", "set": { "weigh_on_log": true } }` |

### `set`: what an answer changes

| Key | Effect |
|---|---|
| `amount`, `amount_max`, `unit` | Replace the parsed amount, range or unit |
| `food` | Replace the food text (and re-match it), e.g. `"feta cheese"` |
| `usda_query` | Search USDA with this text instead |
| `include` | `false` leaves the ingredient out (for optional items) |
| `grams` | Use this exact weight |
| `multiply` | Multiply the amount (`2` for "listed once, used twice") |
| `scan` | `true` opens the barcode scanner for this ingredient |
| `recipe` | Use an existing Plate recipe as the ingredient (id or exact name), e.g. `"Classic basil pesto"` |
| `weigh_on_log` | Ask for the weight the first time the recipe is logged, then remember it |
| `weigh_each_log` | Ask for the weight every time the recipe is logged |

An empty `set` (`{}`) means "keep what was parsed".

## Full example (from the starter recipes)

```json
{
  "schema": "plate-recipes/1",
  "recipes": [
    {
      "name": "Sun-dried Tomato Mediterranean Salmon",
      "servings": 4,
      "source_file": "Recipes/Sun-dried Tomato Salmon.pdf",
      "notes": "Bluehouse Salmon (land-raised farmed Atlantic).",
      "ingredients": [
        {
          "original": "1½ lb salmon fillet",
          "amount": 1.5, "unit": "lb", "food": "salmon fillet",
          "usda_query": "Fish, salmon, Atlantic, farmed, raw",
          "questions": []
        },
        {
          "original": "1 Tbsp avocado oil",
          "amount": 1, "unit": "tbsp", "food": "avocado oil",
          "questions": [{
            "id": "used_twice", "kind": "choice",
            "text": "Avocado oil is listed once (1 Tbsp) but used in two steps. Total used?",
            "options": [
              { "label": "1 Tbsp", "set": {} },
              { "label": "2 Tbsp", "set": { "multiply": 2 } }
            ]
          }]
        },
        {
          "original": "1 jar (8.5 oz) sun-dried tomatoes, oil-packed, drained",
          "amount": 1, "unit": "jar", "food": "sun-dried tomatoes", "package_grams": 241,
          "packaged": true, "notes": "oil-packed, drained",
          "questions": [{
            "id": "drained", "kind": "weigh",
            "text": "How much do the drained tomatoes weigh? (Weigh once; I'll remember.)"
          }]
        },
        {
          "original": "4 oz blue cheese crumbles (or feta)",
          "amount": 4, "unit": "oz", "food": "blue cheese crumbles",
          "questions": [{
            "id": "or", "kind": "choice", "text": "Blue cheese or feta?",
            "options": [
              { "label": "Blue cheese", "set": { "food": "blue cheese" } },
              { "label": "Feta", "set": { "food": "feta cheese" } }
            ]
          }]
        },
        {
          "original": "3 Tbsp basil pesto",
          "amount": 3, "unit": "tbsp", "food": "basil pesto",
          "questions": [{
            "id": "homemade", "kind": "choice", "text": "Pesto: homemade or store-bought?",
            "options": [
              { "label": "Homemade (classic pesto)", "set": { "recipe": "Classic basil pesto" } },
              { "label": "Store-bought (scan it)", "set": { "scan": true } }
            ]
          }]
        },
        {
          "original": "Optional: zest and juice of 1 lemon",
          "amount": 1, "unit": null, "food": "lemon", "optional": true,
          "usda_query": "Lemon juice, raw",
          "questions": [{
            "id": "optional", "kind": "choice", "text": "Include the optional lemon?",
            "options": [
              { "label": "Yes", "set": { "include": true } },
              { "label": "No", "set": { "include": false } }
            ]
          }]
        }
      ]
    }
  ]
}
```

## What Plate does after the questions

For each ingredient it matches a food (**Pantry first**, then saved foods, then USDA), converts the amount to grams (asking once for a volume-to-weight or piece weight if USDA has none), and shows a **review**: per-serving calories, protein/carbs/fat in grams and %, and added and natural sugar, with any "scan later" items flagged. Saving moves the recipe to **Ready**.
