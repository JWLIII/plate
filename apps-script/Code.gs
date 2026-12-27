/**
 * Plate backend: Google Apps Script web app bound to the Plate Google Sheet.
 *
 * Script Properties (Project Settings → Script Properties):
 *   APP_TOKEN     long random secret; the app sends it with every request
 *   USDA_API_KEY  your FoodData Central key (never put it anywhere else)
 *   APP_URL       optional; the app's web address, used in the Open Food Facts User-Agent
 *
 * The app sends POST requests with a text/plain body (no CORS preflight):
 *   { "token": "...", "action": "...", ...payload }
 */

var TABS = {
  profiles: 'Profiles',
  settings: 'Settings',
  usda: 'Foods_USDA',
  off: 'Pantry_OFF',
  custom: 'Custom_Foods',
  amounts: 'Standard_Amounts',
  recipes: 'Recipes',
  ingredients: 'Recipe_Ingredients',
  templates: 'Meal_Templates',
  log: 'Log',
  favorites: 'Favorites',
  densities: 'Densities'
};

var BASE_COLS = ['id', 'updated_at', 'synced_at', 'deleted'];
var USDA_BASE = 'https://api.nal.usda.gov/fdc/v1/';
var KEEP_NUTRIENTS = [1008, 2047, 2048, 1062, 1003, 1004, 1085, 1005, 1050, 2000, 1063, 1235, 1079, 2033, 1082, 2035, 1084, 2034];

function doGet() {
  return json_({ ok: true, app: 'Plate', message: 'The Plate backend is running. Open the Plate app to connect.' });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request', message: 'Request was not valid JSON.' });
  }
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('APP_TOKEN');
  if (!token) return json_({ ok: false, error: 'not_configured', message: 'APP_TOKEN is not set in Script Properties.' });
  if (!safeEqual_(String(req.token || ''), token)) return json_({ ok: false, error: 'unauthorized', message: 'The app token does not match.' });

  try {
    switch (req.action) {
      case 'ping':
        return json_({ ok: true, time: Date.now(), usda: !!props.getProperty('USDA_API_KEY'), sheet: SpreadsheetApp.getActive().getName() });
      case 'sync':
        return json_(sync_(req.changes || [], Number(req.since) || 0));
      case 'usda_search':
        return json_(usdaSearch_(req));
      case 'usda_food':
        return json_(usdaFood_(req.fdcId));
      case 'usda_gtin':
        return json_(usdaGtin_(String(req.gtin || '')));
      case 'off_product':
        return json_(offProduct_(String(req.barcode || '')));
      default:
        return json_({ ok: false, error: 'bad_request', message: 'Unknown action.' });
    }
  } catch (err) {
    // Never echo the request (it contains the token).
    return json_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

// ---------------------------------------------------------------- sync

/**
 * Apply the phone's changes (last write wins by updated_at), then return every row that changed
 * on the server since `since`. Runs under a script lock so both phones can sync at once safely.
 */
function sync_(changes, since) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var now = Date.now();
    var byTable = {};
    changes.forEach(function (c) {
      if (!c || !TABS[c.table] || !c.row || !c.row.id) return;
      (byTable[c.table] = byTable[c.table] || []).push(c.row);
    });
    var applied = 0;
    Object.keys(byTable).forEach(function (t) {
      applied += upsert_(sheet_(TABS[t]), byTable[t], now);
    });
    SpreadsheetApp.flush();

    var rows = {};
    Object.keys(TABS).forEach(function (t) {
      var sh = SpreadsheetApp.getActive().getSheetByName(TABS[t]);
      if (!sh) return;
      var changed = readRows_(sh).filter(function (r) { return Number(r.synced_at) > since; });
      if (changed.length) rows[t] = changed;
    });
    return { ok: true, applied: applied, rows: rows, cursor: now };
  } finally {
    lock.releaseLock();
  }
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, BASE_COLS.length).setValues([BASE_COLS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Plain text so Sheets never turns "2026-12-20" or "1/4" into a date.
    sh.getRange('A:Z').setNumberFormat('@');
  }
  return sh;
}

function headers_(sh) {
  var last = sh.getLastColumn();
  return last ? sh.getRange(1, 1, 1, last).getValues()[0].map(String) : [];
}

function ensureColumns_(sh, keys) {
  var h = headers_(sh);
  var missing = keys.filter(function (k) { return h.indexOf(k) < 0; });
  if (missing.length) {
    var start = h.length + 1;
    sh.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight('bold');
    sh.getRange(1, start, sh.getMaxRows(), missing.length).setNumberFormat('@');
    h = h.concat(missing);
  }
  return h;
}

function cell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}

function upsert_(sh, rows, now) {
  var keys = {};
  rows.forEach(function (r) { Object.keys(r).forEach(function (k) { keys[k] = true; }); });
  var h = ensureColumns_(sh, BASE_COLS.concat(Object.keys(keys)));
  var idCol = h.indexOf('id'), updCol = h.indexOf('updated_at');
  var lastRow = sh.getLastRow();
  var existing = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, h.length).getValues() : [];
  var index = {};
  existing.forEach(function (r, i) { index[String(r[idCol])] = i; });

  var appends = [];
  var count = 0;
  rows.forEach(function (row) {
    row.synced_at = now;
    var values = h.map(function (k) { return cell_(row[k]); });
    var at = index[String(row.id)];
    if (at === undefined) {
      index[String(row.id)] = existing.length + appends.length;
      appends.push(values);
      count++;
    } else if (at < existing.length) {
      if (Number(row.updated_at) >= Number(existing[at][updCol] || 0)) {
        sh.getRange(at + 2, 1, 1, h.length).setValues([values]);
        existing[at] = values;
        count++;
      }
    } else {
      var j = at - existing.length;
      if (Number(row.updated_at) >= Number(appends[j][updCol] || 0)) appends[j] = values;
    }
  });
  if (appends.length) {
    // New tabs have 1,000 rows. Add more before writing past the end, or the whole sync fails.
    var max = sh.getMaxRows(), need = lastRow + appends.length - max;
    if (need > 0) {
      sh.insertRowsAfter(max, need + 500);
      sh.getRange(max + 1, 1, need + 500, h.length).setNumberFormat('@');
    }
    sh.getRange(lastRow + 1, 1, appends.length, h.length).setValues(appends);
  }
  return count;
}

function readRows_(sh) {
  var lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var h = values[0].map(String);
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var r = {};
    for (var j = 0; j < h.length; j++) if (h[j]) r[h[j]] = values[i][j];
    if (r.id !== '' && r.id !== null) out.push(r);
  }
  return out;
}

// ---------------------------------------------------------------- USDA (key stays here)

function usdaKey_() {
  var k = PropertiesService.getScriptProperties().getProperty('USDA_API_KEY');
  if (!k) throw new Error('USDA_API_KEY is not set in Script Properties.');
  return k;
}

function usdaFetch_(path, body) {
  var url = USDA_BASE + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'api_key=' + encodeURIComponent(usdaKey_());
  var opts = { muteHttpExceptions: true, contentType: 'application/json' };
  if (body) { opts.method = 'post'; opts.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch(url, opts);
  var code = res.getResponseCode();
  if (code === 429) return { error: 'rate_limited' };
  if (code === 403 || code === 401) return { error: 'bad_key' };
  if (code === 404) return { error: 'not_found' };
  if (code >= 400) return { error: 'usda_error', status: code };
  return { data: JSON.parse(res.getContentText()) };
}

function trimFood_(f) {
  return {
    fdcId: f.fdcId,
    description: f.description,
    dataType: f.dataType,
    brandOwner: f.brandOwner || '',
    brandName: f.brandName || '',
    gtinUpc: f.gtinUpc || '',
    servingSize: f.servingSize || null,
    servingSizeUnit: f.servingSizeUnit || '',
    householdServingFullText: f.householdServingFullText || '',
    foodNutrients: (f.foodNutrients || []).filter(function (n) {
      var id = Number(n.nutrientId || (n.nutrient && n.nutrient.id));
      return KEEP_NUTRIENTS.indexOf(id) >= 0;
    }).map(function (n) {
      return {
        nutrientId: Number(n.nutrientId || (n.nutrient && n.nutrient.id)),
        value: n.value !== undefined ? n.value : n.amount,
        unitName: n.unitName || (n.nutrient && n.nutrient.unitName) || ''
      };
    }),
    foodPortions: (f.foodPortions || []).map(function (p) {
      return {
        amount: p.amount, gramWeight: p.gramWeight, modifier: p.modifier || '',
        portionDescription: p.portionDescription || '',
        measureUnit: p.measureUnit ? { name: p.measureUnit.name } : null
      };
    })
  };
}

function usdaSearch_(req) {
  var query = String(req.query || '').slice(0, 120);
  if (!query) return { ok: true, foods: [] };
  var types = req.dataTypes && req.dataTypes.length ? req.dataTypes : ['Foundation', 'SR Legacy'];
  var cacheKey = 'us_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, query + '|' + types.join(',') + '|' + (req.pageSize || 25)));
  var cache = CacheService.getScriptCache();
  var hit = cache.get(cacheKey);
  if (hit) return { ok: true, foods: JSON.parse(hit), cached: true };
  var r = usdaFetch_('foods/search', { query: query, dataType: types, pageSize: Math.min(Number(req.pageSize) || 25, 50) });
  if (r.error) return { ok: false, error: r.error };
  var foods = (r.data.foods || []).map(trimFood_);
  try { cache.put(cacheKey, JSON.stringify(foods), 21600); } catch (e) { /* too big to cache */ }
  return { ok: true, foods: foods };
}

function usdaFood_(fdcId) {
  var id = Number(fdcId);
  if (!id) return { ok: false, error: 'bad_request' };
  var r = usdaFetch_('food/' + id);
  if (r.error) return { ok: false, error: r.error };
  return { ok: true, food: trimFood_(r.data) };
}

function usdaGtin_(gtin) {
  var digits = gtin.replace(/\D/g, '');
  if (!digits) return { ok: false, error: 'bad_request' };
  var r = usdaFetch_('foods/search', { query: digits.replace(/^0+/, ''), dataType: ['Branded'], pageSize: 10 });
  if (r.error) return { ok: false, error: r.error };
  var want = digits.replace(/^0+/, '');
  var match = (r.data.foods || []).filter(function (f) { return String(f.gtinUpc || '').replace(/^0+/, '') === want; })[0];
  if (!match) return { ok: true, found: false };
  var detail = usdaFetch_('food/' + match.fdcId);
  return { ok: true, found: true, food: trimFood_(detail.data || match) };
}

// ---------------------------------------------------------------- Open Food Facts

function offProduct_(barcode) {
  var code = barcode.replace(/\D/g, '');
  if (!code) return { ok: false, error: 'bad_request' };
  var appUrl = PropertiesService.getScriptProperties().getProperty('APP_URL') || 'personal use';
  var fields = 'code,product_name,product_name_en,generic_name,brands,serving_size,serving_quantity,nutriments';
  var res = UrlFetchApp.fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '?fields=' + fields, {
    muteHttpExceptions: true,
    headers: { 'User-Agent': 'Plate/1.0 (personal household app; ' + appUrl + ')' }
  });
  var codeHttp = res.getResponseCode();
  if (codeHttp === 404) return { ok: true, found: false };
  if (codeHttp === 429) return { ok: false, error: 'rate_limited' };
  if (codeHttp >= 400) return { ok: false, error: 'off_error', status: codeHttp };
  var d = JSON.parse(res.getContentText());
  if (d.status !== 1 || !d.product) return { ok: true, found: false };
  var n = d.product.nutriments || {};
  var keep = {};
  ['energy-kcal_100g', 'energy_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'sugars_100g', 'added-sugars_100g',
    'fiber_100g', 'soluble-fiber_100g', 'insoluble-fiber_100g', 'energy-kcal_serving', 'added-sugars_serving'].forEach(function (k) { if (n[k] !== undefined) keep[k] = n[k]; });
  d.product.nutriments = keep;
  return { ok: true, found: true, product: d.product };
}

// ---------------------------------------------------------------- helpers

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Run once from the editor (optional): creates all tabs with headers. */
function setupSheets() {
  Object.keys(TABS).forEach(function (t) { sheet_(TABS[t]); });
  var first = SpreadsheetApp.getActive().getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0) SpreadsheetApp.getActive().deleteSheet(first);
}
