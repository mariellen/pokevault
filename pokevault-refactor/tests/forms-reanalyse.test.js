'use strict';
// #167 — after 📥 Import Forms (or a single Set Forms change) the per-form collection keepers
// (#64/#83) must refresh without a reload. They are only computed inside analyse()'s family pass,
// so the fix re-runs analyse() on the rows it last ran on (reanalyseCollection in app.js).
//
// This loads the REAL analyse/render code plus the real app.js functions involved (extracted by
// line-slice, same pattern as set-override-loader) and the real saveOverride/saveOverridesBulk/
// applyOverridesToPokemon from supabase.js, running offline (cache-only saves). The DOM is a stub.

const fs = require('fs');
const path = require('path');
const { parseCSV } = require('./csvParser');

const jsDir = path.join(__dirname, '..', 'js');
const read = (n) => fs.readFileSync(path.join(jsDir, n), 'utf8');
function extractFn(src, signature) {
  const lines = src.split('\n').map(l => l.replace(/\r$/, ''));
  const start = lines.findIndex(l => l.startsWith(signature));
  if (start === -1) throw new Error('not found: ' + signature);
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return lines.slice(start, end + 1).join('\n');
}
function extractLine(src, prefix) {
  const line = src.split('\n').find(l => l.startsWith(prefix));
  if (!line) throw new Error('not found: ' + prefix);
  return line;
}
const appSrc = read('app.js');
const supaSrc = read('supabase.js');

const APP_PARTS = [
  extractLine(appSrc, 'let lastAnalysedRows'),
  extractLine(appSrc, 'const REANALYSE_DEBOUNCE_MS'),
  extractFn(appSrc, 'function shinyKeeperOf(group) {'),
  extractFn(appSrc, 'function reconcileShinyDecisions(pokemon) {'),
  extractFn(appSrc, 'function getNickSlot(p) {'),
  extractFn(appSrc, 'function reanalyseCollection() {'),
  extractFn(appSrc, 'function scheduleReanalyse() {'),
  extractFn(appSrc, 'function rebuildOverrideNick(p) {'),
  extractFn(appSrc, 'function setOverride(idx, field, value) {'),
  extractFn(appSrc, 'function formsImportPlan(){'),
  extractFn(appSrc, 'function formsImportSection(title, items, fmt, open){'),
  extractFn(appSrc, 'async function confirmFormsImport(){'),
];
const SUPA_PARTS = [
  extractLine(supaSrc, 'const OVERRIDES_BULK_CHUNK'),
  extractFn(supaSrc, 'async function saveOverride(pokemonIdx, fields) {'),
  extractFn(supaSrc, 'async function saveOverridesBulk(entries, chunkSize = OVERRIDES_BULK_CHUNK) {'),
  extractFn(supaSrc, 'function applyOverridesToPokemon() {'),
];

const SHIM = `
let overridesCache = {};
let supabaseConnected = false;      // offline: saves are cache-only, exactly like signed-out use
let loadInProgress = false;
let currentNickConvention = 'pvpvault';
let formsImportRecords = null, formsImportFileName = '', formsImportBusy = false;
const calls = { applyFilters: 0, renderSummary: 0, renderPage: 0, toasts: [], scrollTo: [], opened: [], shown: [] };
const elements = {};
const stubEl = (id) => ({
  id, style: {}, textContent: '', innerHTML: '', disabled: false, checked: false,
  classList: { add(c) { if (c === 'open') calls.opened.push(id); }, remove() {}, contains() { return false; } },
  querySelectorAll: () => [],
});
const document = {
  getElementById: (id) => elements[id] || (elements[id] = stubEl(id)),
  querySelector: () => null,
};
const window = { scrollY: 0, scrollTo(x, y) { calls.scrollTo.push(y); } };
function updateSyncStatus() {}
function renderSummary() { calls.renderSummary++; }
function applyFilters() { calls.applyFilters++; page = 1; filteredFamilies = families.slice(); }
function renderPage() { calls.renderPage++; }
function rerenderNickCell() {}
function showToast(m) { calls.toasts.push(m); }
`;

function makeEnv() {
  const combined = [
    SHIM,
    read('config.js'), read('data.js'), read('pokemon_go_base_stats.js'), read('analyse.js'), read('render.js'),
    ...SUPA_PARTS, ...APP_PARTS,
  ].join('\n\n');
  return new Function(combined + `
    return {
      calls, elements, window,
      analyse, reanalyseCollection, scheduleReanalyse, setOverride, confirmFormsImport, applyOverridesToPokemon,
      // mimic a CSV / cloud load: analyse() on the rows and remember them
      load: (rows) => { lastAnalysedRows = rows; const r = analyse(rows);
        allPokemon = r.pokemon; families = r.families; filteredFamilies = families.slice(); },
      clearRows: () => { lastAnalysedRows = null; },
      setLoadInProgress: (v) => { loadInProgress = v; },
      setPage: (n) => { page = n; },
      getPage: () => page,
      setImportRecords: (recs) => { formsImportRecords = recs; formsImportBusy = false; },
      all: () => allPokemon,
      fams: () => families,
      cache: () => overridesCache,
      setCache: (c) => { overridesCache = c; },
    };`)();
}

// ── Pikachu fixture rows (same shape as analyse.pikachu-costume-keeper.test.js) ──
const HEADER = [
  'Index','Name','Form','Pokemon Number','Gender','CP','HP',
  'Atk IV','Def IV','Sta IV','IV Avg','Level Min','Level Max',
  'Quick Move','Charge Move','Charge Move 2','Scan Date','Original Scan Date','Catch Date',
  'Weight','Height','Lucky','Shadow/Purified','Favorite','Dust',
  'Rank % (G)','Rank # (G)','Stat Prod (G)','Dust Cost (G)','Candy Cost (G)','Name (G)','Form (G)','Sha/Pur (G)',
  'Rank % (U)','Rank # (U)','Stat Prod (U)','Dust Cost (U)','Candy Cost (U)','Name (U)','Form (U)','Sha/Pur (U)',
  'Rank % (L)','Rank # (L)','Stat Prod (L)','Dust Cost (L)','Candy Cost (L)','Name (L)','Form (L)','Sha/Pur (L)',
  'Marked for PvP use',
];
const row = (o) => HEADER.map(c => (o[c] !== undefined ? o[c] : '')).join(',');
const toRows = (rows) => parseCSV([HEADER.join(','), ...rows].join('\n'));
const pk = (cp, a, d, s, idx) => row({
  Index: String(idx), Name: 'Pikachu', 'Pokemon Number': '25',
  CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
  'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '5000',
});
const byCp = (env, cp) => env.all().find(p => p.cp === cp);
const keyOf = (env, cp) => byCp(env, cp).stableKey;
const isCostumeKeeper = (p) => p.decision === 'keep' && p.slots.includes('collection');

describe('#167 Import Forms refreshes per-form keepers without a reload', () => {
  it('two Pikachu imported with the same costume → the best one becomes the keeper, the other does not', async () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1), pk(480, 10, 11, 12, 2)]));
    expect(byCp(env, 519).slots).not.toContain('collection'); // before: no forms, no keeper
    env.setImportRecords([
      { stable_key: keyOf(env, 519), special_form: 'Astronaut' },
      { stable_key: keyOf(env, 480), special_form: 'Astronaut' },
    ]);
    await env.confirmFormsImport();

    const best = byCp(env, 519), other = byCp(env, 480);
    expect(best.specialForm).toBe('Astronaut');
    expect(isCostumeKeeper(best)).toBe(true);
    expect(best.slots).toContain('collection_keep');
    expect(best.starType).toBe('grey');          // 88.9% < 90 → grey, as in the issue
    expect(best.nickname).toBe('RaichuⓇ89');     // not the holding nick
    expect(isCostumeKeeper(other)).toBe(false);
    expect(env.calls.toasts).toEqual([]);         // no "reload" hint when the re-run happened
  });

  it('matches what a fresh load with the saved overrides gives (the reload result)', async () => {
    const rows = toRows([pk(519, 12, 15, 13, 1), pk(480, 10, 11, 12, 2), pk(300, 5, 5, 5, 3)]);
    const env = makeEnv();
    env.load(rows);
    env.setImportRecords([
      { stable_key: keyOf(env, 519), special_form: 'Astronaut' },
      { stable_key: keyOf(env, 300), special_form: 'Santa Hat' },
    ]);
    await env.confirmFormsImport();
    // "Reload": a brand-new run of analyse() on the same rows with the cache as saved.
    const reloaded = env.analyse(rows).pokemon;
    const pick = (list) => list.map(p => [p.stableKey, p.decision, p.nickname, p.starType, p.slots.slice().sort().join(',')]);
    expect(pick(env.all())).toEqual(pick(reloaded));
  });

  it('importing a better one for a form that already has a keeper moves the keeper', async () => {
    const env = makeEnv();
    env.load(toRows([pk(480, 10, 11, 12, 1), pk(519, 15, 14, 15, 2)]));
    env.setImportRecords([{ stable_key: keyOf(env, 480), special_form: 'Rock Star' }]);
    await env.confirmFormsImport();
    expect(isCostumeKeeper(byCp(env, 480))).toBe(true);

    env.setImportRecords([{ stable_key: keyOf(env, 519), special_form: 'Rock Star' }]);
    await env.confirmFormsImport();
    expect(isCostumeKeeper(byCp(env, 519))).toBe(true);
    expect(isCostumeKeeper(byCp(env, 480))).toBe(false);
  });

  it('with no rows to re-run on, falls back to a re-render plus a "reload" hint', async () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1)]));
    env.clearRows();
    env.setImportRecords([{ stable_key: keyOf(env, 519), special_form: 'Astronaut' }]);
    await env.confirmFormsImport();
    expect(env.calls.applyFilters).toBe(1);
    expect(env.calls.toasts.length).toBe(1);
    expect(env.calls.toasts[0]).toMatch(/reload/i);
  });
});

describe('#167 Set Forms (single setOverride) refreshes keepers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a form set in the modal makes that Pokémon the keeper once the debounce fires', () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1), pk(480, 10, 11, 12, 2)]));
    const key = keyOf(env, 519);
    env.setOverride(key, 'special_form', 'Astronaut');
    expect(env.cache()[key].special_form).toBe('Astronaut'); // saved before the re-run reads it
    expect(isCostumeKeeper(byCp(env, 519))).toBe(false);      // not yet — debounced
    jest.runAllTimers();
    expect(isCostumeKeeper(byCp(env, 519))).toBe(true);
    expect(byCp(env, 519).nickname).toBe('RaichuⓇ89');
  });

  it('several quick picks run analyse() once', () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1), pk(480, 10, 11, 12, 2)]));
    env.setOverride(keyOf(env, 519), 'special_form', 'Astronaut');
    env.setOverride(keyOf(env, 480), 'special_form', 'Astronaut');
    expect(env.calls.applyFilters).toBe(0);
    jest.runAllTimers();
    expect(env.calls.applyFilters).toBe(1);
    expect(isCostumeKeeper(byCp(env, 519))).toBe(true);
    expect(isCostumeKeeper(byCp(env, 480))).toBe(false);
  });

  it('#172: setting Clone on a Pikachu refreshes it to a final-stage keeper (PikachuⓇ, no league slot)', () => {
    const env = makeEnv();
    // Rank % (G) 99 as Raichu: before the tag this Pikachu holds the Great League slot.
    const gl = (cp, a, d, s, idx, rank) => row({
      Index: String(idx), Name: 'Pikachu', 'Pokemon Number': '25',
      CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
      'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '5000',
      'Rank % (G)': rank, 'Name (G)': 'Raichu',
    });
    env.load(toRows([gl(900, 11, 14, 14, 1, '99.0'), gl(880, 10, 14, 13, 2, '92.0')]));
    expect(byCp(env, 900).slots).toContain('G');
    env.setOverride(keyOf(env, 900), 'special_form', 'Clone');
    jest.runAllTimers();
    const clone = byCp(env, 900);
    expect(isCostumeKeeper(clone)).toBe(true);
    expect(clone.nickname).toBe('PikachuⓇ87');
    expect(clone.slots.some(s => /^[LGUM](_|$)/.test(s))).toBe(false);
    expect(byCp(env, 880).slots).toContain('G'); // the real candidate takes the GL slot
  });

  it('a non-form override (notes) does not trigger a re-run', () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1)]));
    env.setOverride(keyOf(env, 519), 'notes', 'hi');
    jest.runAllTimers();
    expect(env.calls.applyFilters).toBe(0);
  });
});

describe('#167 applyOverridesToPokemon keeps a collection keeper\'s nick', () => {
  // The load path runs analyse() and then applyOverridesToPokemon() once the cloud overrides
  // arrive. Its form-override nick recompute used resolveNickSlot(), which knows nothing about
  // collection keepers, so it replaced RaichuⓇ89 with the holding nick Pikachu89m.
  it('a keeper built by analyse() keeps RaichuⓇ89 after the overrides are applied on top', () => {
    const env = makeEnv();
    const rows = toRows([pk(519, 12, 15, 13, 1), pk(480, 10, 11, 12, 2)]);
    env.load(rows);
    const key = keyOf(env, 519);
    env.setCache({ [key]: { pokemon_index: key, special_form: 'Astronaut', vivillon_pattern: 'Astronaut' } });
    env.load(rows); // returning session: analyse() sees the cached form
    expect(byCp(env, 519).nickname).toBe('RaichuⓇ89');
    env.applyOverridesToPokemon();
    expect(byCp(env, 519).nickname).toBe('RaichuⓇ89');
    expect(isCostumeKeeper(byCp(env, 519))).toBe(true);
  });

  it('a user nick override on the keeper still wins', () => {
    const env = makeEnv();
    const rows = toRows([pk(519, 12, 15, 13, 1)]);
    env.load(rows);
    const key = keyOf(env, 519);
    env.setCache({ [key]: { pokemon_index: key, special_form: 'Astronaut', nick: 'Buzz' } });
    env.load(rows);
    env.applyOverridesToPokemon();
    expect(byCp(env, 519).nickname).toBe('Buzz');
  });
});

describe('#167 reanalyseCollection keeps the view', () => {
  it('restores open families, open override panels, the page and the scroll position', () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1)]));
    env.elements['main-content'] = {
      querySelectorAll: (sel) => sel === '.family-card.open'
        ? [{ id: 'fam-25' }]
        : [{ id: 'ov-a', style: { display: '' } }, { id: 'ov-b', style: { display: 'none' } }],
    };
    env.window.scrollY = 640;
    env.setPage(1);
    expect(env.reanalyseCollection()).toBe(true);
    expect(env.calls.opened).toContain('fam-25');
    expect(env.elements['ov-a'].style.display).toBe('');
    expect(env.elements['ov-b']).toBeUndefined(); // closed panel left alone
    expect(env.calls.scrollTo).toEqual([640]);
  });

  it('does nothing while a collection load is in progress', () => {
    const env = makeEnv();
    env.load(toRows([pk(519, 12, 15, 13, 1)]));
    env.setLoadInProgress(true);
    expect(env.reanalyseCollection()).toBe(false);
    expect(env.calls.applyFilters).toBe(0);
  });
});
