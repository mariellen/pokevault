'use strict';
// #170 — Unown letters as a COLLECTION_SETS species (A–Z, '!' and '?'; 28 forms).
// Pokégenie leaves `Form` blank for every Unown, so letters are self-tagged (Set Forms modal /
// 📥 Import Forms). Behaviour is the existing per-form collection keeper (#64/#83): best IV% of
// each tagged letter kept as UnownⓇ{IV%}; untagged Unown go to review. No new keeper logic —
// these tests lock that Unown picks it up, and that '!' / '?' survive every path a form string
// travels (dropdown → setOverride → saved payload → reload → analyse → render → import).

const fs = require('fs');
const path = require('path');
const loader = require('./loader');
const renderMod = require('./render-loader');
const { parseCSV } = require('./csvParser');
const { load: loadDex } = require('./dex-forms-loader');
const { load: loadCull } = require('./cull-modal-loader');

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

const { FORM_DROPDOWNS, COLLECTION_SETS } = loader;
const dataMod = new Function(read('config.js') + '\n' + read('data.js') +
  '\nreturn { normalizeFormString, FORM_SEARCH, COSTUME_KEEPER_SPECIES };')();
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['!', '?']);

// ── Fixture: Unown rows exactly as Pokégenie exports them (blank Form + Gender) ──────────────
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
const UNOWN = 201;
// Distinct catch dates keep the stable keys unique: 201|||{A}|{D}|{S}|{date}.
const un = (cp, a, d, s, day, opts = {}) => row(Object.assign({
  Index: String(day), Name: 'Unown', Form: '', Gender: '', 'Pokemon Number': String(UNOWN),
  CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
  'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '5000',
  'Catch Date': `${day}/11/2026`, Favorite: opts.fav ? '1' : '', Lucky: opts.lucky ? '1' : '',
}, opts.g ? { 'Rank % (G)': opts.g, 'Name (G)': 'Unown' } : {},
   opts.l ? { 'Rank % (L)': opts.l, 'Name (L)': 'Unown' } : {}));
const keyFor = (a, d, s, day) => [String(UNOWN), '', '', a, d, s, `${day}/11/2026`].join('|');
const analyseWith = (rows, ov) => loader.createWithOverrides(ov).analyse(toRows(rows)).pokemon;
const find = (mons, cp) => mons.find(p => p.cp === cp);
const isKeeper = (p) => p.decision === 'keep' && p.slots.includes('collection');

// ── Data ────────────────────────────────────────────────────────────────────────────────────
describe('#170 Unown form data', () => {
  it('FORM_DROPDOWNS.Unown is Unknown + 26 letters + ! + ? (29, no duplicates)', () => {
    const list = FORM_DROPDOWNS.Unown;
    expect(list).toHaveLength(29);
    expect(new Set(list).size).toBe(29);
    expect(list).toEqual(['Unknown', ...LETTERS]);
  });

  it('COLLECTION_SETS.Unown is the dropdown minus Unknown, target 28', () => {
    expect(COLLECTION_SETS.Unown.forms).toEqual(FORM_DROPDOWNS.Unown.filter(f => f !== 'Unknown'));
    expect(COLLECTION_SETS.Unown.target).toBe(28);
    expect(COLLECTION_SETS.Unown.label).toBe('Unown letters');
  });

  it('is NOT a costume-keeper species too (do not ship both)', () => {
    expect(dataMod.COSTUME_KEEPER_SPECIES.has('Unown')).toBe(false);
  });

  it('letters, ! and ? pass through normalizeFormString unchanged', () => {
    LETTERS.forEach(f => expect(dataMod.normalizeFormString(f)).toBe(f));
  });
});

// ── Per-letter keeper ───────────────────────────────────────────────────────────────────────
describe('#170 per-letter collection keeper', () => {
  it('three D Unown (91 / 82 / 60) → only the 91 keeps, as UnownⓇ91 with a green star', () => {
    const mons = analyseWith(
      [un(500, 14, 14, 13, 1), un(480, 12, 12, 13, 2), un(400, 9, 9, 9, 3)],
      { [keyFor(14, 14, 13, 1)]: { special_form: 'D' },
        [keyFor(12, 12, 13, 2)]: { special_form: 'D' },
        [keyFor(9, 9, 9, 3)]: { special_form: 'D' } });
    const best = find(mons, 500);
    expect(isKeeper(best)).toBe(true);
    expect(best.nickname).toBe('UnownⓇ91');
    expect(best.starType).toBe('green');
    expect(best.slots).not.toContain('M');        // cosmetic form: never an IV-based Master mon
    [480, 400].forEach(cp => {
      expect(isKeeper(find(mons, cp))).toBe(false);
      expect(find(mons, cp).decision).not.toBe('keep');
    });
  });

  it('each letter gets its own keeper', () => {
    const mons = analyseWith(
      [un(500, 14, 14, 13, 1), un(480, 12, 12, 13, 2), un(470, 12, 12, 12, 3), un(460, 11, 11, 11, 4)],
      { [keyFor(14, 14, 13, 1)]: { special_form: 'L' },
        [keyFor(12, 12, 13, 2)]: { special_form: 'L' },
        [keyFor(12, 12, 12, 3)]: { special_form: 'D' },
        [keyFor(11, 11, 11, 4)]: { special_form: '?' } });
    expect(isKeeper(find(mons, 500))).toBe(true);   // best L
    expect(isKeeper(find(mons, 480))).toBe(false);  // second L
    expect(isKeeper(find(mons, 470))).toBe(true);   // only D
    expect(isKeeper(find(mons, 460))).toBe(true);   // only ?
    expect(find(mons, 460).reason).toBe('Collection — best ? kept for full set');
  });

  it('tie on IV% → the favourite wins (gold star)', () => {
    const mons = analyseWith(
      [un(500, 13, 13, 13, 1), un(450, 13, 13, 13, 2, { fav: true })],
      { [keyFor(13, 13, 13, 1)]: { special_form: 'A' },
        [keyFor(13, 13, 13, 2)]: { special_form: 'A' } });
    expect(isKeeper(find(mons, 450))).toBe(true);
    expect(find(mons, 450).starType).toBe('gold');
    expect(isKeeper(find(mons, 500))).toBe(false);
  });

  it('tie on IV% with no favourite → higher CP wins', () => {
    const mons = analyseWith(
      [un(450, 13, 13, 13, 1), un(500, 13, 13, 13, 2)],
      { [keyFor(13, 13, 13, 1)]: { special_form: 'A' },
        [keyFor(13, 13, 13, 2)]: { special_form: 'A' } });
    expect(isKeeper(find(mons, 500))).toBe(true);
    expect(isKeeper(find(mons, 450))).toBe(false);
  });

  it('a lone sub-90 keeper gets the green star (#197, was grey)', () => {
    const mons = analyseWith([un(400, 12, 12, 13, 1)], { [keyFor(12, 12, 13, 1)]: { special_form: 'Q' } });
    const p = find(mons, 400);
    expect(isKeeper(p)).toBe(true);
    expect(p.starType).toBe('green');
    expect(p.nickname).toBe('UnownⓇ82');
  });

  it('a tagged Unown that wins a real Great League slot keeps its league nick', () => {
    // IV 86.7 (< 90) so Master doesn't claim it first; Rank% (G) 99 wins GL.
    const mons = analyseWith([un(900, 11, 14, 14, 1, { g: '99.0' })],
      { [keyFor(11, 14, 14, 1)]: { special_form: 'G' } });
    const p = find(mons, 900);
    expect(p.decision).toBe('keep');
    expect(p.slots).toContain('G');
    expect(p.nickname).toBe('UnownⒼ99');
  });
});

// ── Untagged Unown ──────────────────────────────────────────────────────────────────────────
describe('#170 untagged Unown', () => {
  it('goes to review with the collection-species reason (not trade)', () => {
    const p = find(analyseWith([un(400, 9, 9, 9, 1)], {}), 400);
    expect(p.decision).toBe('review');
    expect(p.reason).toBe('Collection species — set pattern in override panel');
  });

  it('is never counted as deletable in the Cull modal; once tagged it is handled normally', () => {
    const cull = loadCull();
    const untagged = find(analyseWith([un(500, 14, 14, 13, 1), un(400, 9, 9, 9, 2)], {}), 400);
    expect(cull.cullDeletableCount({ members: [untagged] })).toBe(0);

    const mons = analyseWith([un(500, 14, 14, 13, 1), un(400, 9, 9, 9, 2)],
      { [keyFor(14, 14, 13, 1)]: { special_form: 'D' }, [keyFor(9, 9, 9, 2)]: { special_form: 'D' } });
    const tagged = find(mons, 400);
    expect(tagged.decision).toBe('trade');          // not the D keeper → normal trade
    expect(cull.cullDeletableCount({ members: [tagged] })).toBe(1);
  });
});

// ── '!' and '?' round trip ──────────────────────────────────────────────────────────────────
// Real setOverride (app.js) + real saveOverride (supabase.js) with a mocked, ONLINE supabaseFetch,
// so the saved payload is what would go to Supabase.
function makeSaveEnv() {
  const SHIM = `
  let overridesCache = {};
  let supabaseConnected = true;
  let loadInProgress = false;
  let lastAnalysedRows = null;
  const posts = [];
  async function supabaseFetch(method, table, body) { posts.push({ method, table, body }); return []; }
  async function getCurrentUserId() { return 'test-user'; }
  const document = { querySelector: () => null, getElementById: () => null };
  function updateSyncStatus() {}
  function renderSummary() {}
  function rerenderNickCell() {}
  function scheduleReanalyse() {}
  `;
  const combined = [
    SHIM,
    read('config.js'), read('data.js'), read('pokemon_go_base_stats.js'), read('analyse.js'), read('render.js'),
    extractFn(supaSrc, 'async function saveOverride(pokemonIdx, fields) {'),
    extractFn(appSrc, 'function getNickSlot(p) {'),
    extractFn(appSrc, 'function rebuildOverrideNick(p) {'),
    extractFn(appSrc, 'function setOverride(idx, field, value) {'),
  ].join('\n\n');
  return new Function(combined + `
    return {
      setOverride, posts,
      load: (rows) => { allPokemon = analyse(rows).pokemon; },
      all: () => allPokemon,
      cache: () => overridesCache,
    };`)();
}
const flush = () => new Promise(r => setImmediate(r));

describe('#170 ! and ? round-trip', () => {
  const rows = toRows([un(500, 14, 14, 13, 1), un(480, 12, 12, 13, 2)]);

  it.each(['!', '?'])('%s: setOverride saves the literal form to both columns, reload restores it', async (form) => {
    const env = makeSaveEnv();
    env.load(rows);
    const key = env.all().find(p => p.cp === 500).stableKey;
    env.setOverride(key, 'special_form', form);
    await flush();
    const post = env.posts.find(x => x.table === 'pokemon_overrides');
    expect(post.body.special_form).toBe(form);
    expect(post.body.vivillon_pattern).toBe(form);
    expect(JSON.parse(JSON.stringify(post.body)).special_form).toBe(form); // survives JSON

    // Reload: a fresh analyse() with the saved overrides (what loadOverrides → analyse gives).
    const reloaded = loader.createWithOverrides({ [key]: post.body }).analyse(rows).pokemon;
    const p = reloaded.find(m => m.stableKey === key);
    expect(p.specialForm).toBe(form);
    expect(p.vivillonPattern).toBe(form);
    expect(isKeeper(p)).toBe(true);
    expect(p.nickname).toBe('UnownⓇ91');           // no form prefix in the nick
    expect(p.nickname).not.toContain(form);
  });

  it.each(['!', '?'])('%s: the rendered row keeps clean markup (data-form, form tag, selected option)', (form) => {
    const key = keyFor(14, 14, 13, 1);
    const p = loader.createWithOverrides({ [key]: { special_form: form, vivillon_pattern: form } })
      .analyse(rows).pokemon.find(m => m.stableKey === key);
    const html = renderMod.buildRow(p);
    expect(html).toContain(`data-form="${form}"`);
    expect(html).toContain(`<option value="${form}" selected>${form}</option>`);
    expect(html).toContain(`>${form}</span>`);       // the list form tag
    // the onchange handler reads this.value — the form string is never inlined into JS
    expect(html).not.toMatch(new RegExp(`'special_form','\\${form}'`));
  });

  it('the family form filter offers ! and ? as plain option values', () => {
    const html = renderMod.formFilterSelect('Unown', 'Unown|');
    expect(html).toContain('<option value="!">!</option>');
    expect(html).toContain('<option value="?">?</option>');
    expect(html).not.toContain('value="Unknown"');
  });

  it('no Unown letter is in FORM_SEARCH (a GO search treats ! as NOT)', () => {
    LETTERS.forEach(f => expect(Object.prototype.hasOwnProperty.call(dataMod.FORM_SEARCH, f)).toBe(false));
  });
});

// ── Set Forms modal ─────────────────────────────────────────────────────────────────────────
describe('#170 Set Forms modal lists Unown with the letter dropdown', () => {
  function openModal(pokemon) {
    const SHIM = `
    const overridesCache = {};
    const elements = {};
    const document = {
      getElementById: (id) => elements[id] || (elements[id] = { id, style: {}, innerHTML: '', textContent: '', value: '',
        classList: { add() {}, remove() {} } }),
      querySelector: () => null,
    };
    `;
    const combined = [
      SHIM,
      read('config.js'), read('data.js'), read('pokemon_go_base_stats.js'), read('analyse.js'), read('render.js'),
      extractLine(appSrc, "let cleanupSortMode="), extractLine(appSrc, "let cleanupFromDate="),
      extractLine(appSrc, "let cleanupToDate="), extractLine(appSrc, "let cleanupShowTagged="),
      extractFn(appSrc, 'function getSortDate(p){'),
      extractFn(appSrc, 'function parsePokegenieDate(s){'),
      extractFn(appSrc, 'function matchesDateRange(p,fromDate,toDate){'),
      extractFn(appSrc, 'function renderSearchCopyButton(p){'),
      extractFn(appSrc, 'function renderNickCopyButton(p){'),
      extractFn(appSrc, 'function openCleanupModal(){'),
    ].join('\n\n');
    const env = new Function(combined + `
      return { run: (list) => { allPokemon = list; openCleanupModal(); return elements['cleanup-modal-body'].innerHTML; } };`)();
    return env.run(pokemon);
  }

  it('an untagged Unown appears with all 29 options, ! and ? as plain values', () => {
    const p = find(analyseWith([un(400, 9, 9, 9, 1)], {}), 400);
    const html = openModal([p]);
    expect(html).toContain('Unown');
    LETTERS.forEach(f => expect(html).toContain(`<option value="${f}" >${f}</option>`));
    expect((html.match(/<option /g) || []).length).toBe(29);
  });
});

// ── Import Forms planner ────────────────────────────────────────────────────────────────────
describe('#170 Import Forms accepts Unown letters', () => {
  const { planFormsImport, parseCSV: appParseCSV } = new Function(
    read('config.js') + '\n' + read('data.js') + '\n' +
    extractFn(appSrc, 'function parseCSV(text){') + '\n' + extractFn(appSrc, 'function parseLine(line){') +
    '\nreturn { planFormsImport, parseCSV };'
  )();
  const U1 = '201|||14|14|13|1/11/2026', U2 = '201|||9|9|9|2/11/2026', U3 = '201|||8|8|8|3/11/2026';
  const PIKA = '25||♂|15|14|13|1/1/2025';
  const collection = () => [
    { stableKey: U1, name: 'Unown', cp: 500, specialForm: '', vivillonPattern: '' },
    { stableKey: U2, name: 'Unown', cp: 400, specialForm: '', vivillonPattern: '' },
    { stableKey: U3, name: 'Unown', cp: 300, specialForm: '', vivillonPattern: '' },
    { stableKey: PIKA, name: 'Pikachu', cp: 500, specialForm: '', vivillonPattern: '' },
  ];

  it('! and ? and a letter go to toSet; X for a Pikachu and a lower-case letter are invalid', () => {
    const p = planFormsImport(appParseCSV(
      `stable_key,special_form\n${U1},!\n${U2},?\n${U3},D\n${PIKA},X\n`), collection());
    expect(p.error).toBe('');
    expect(p.toSet.map(i => [i.key, i.form])).toEqual([[U1, '!'], [U2, '?'], [U3, 'D']]);
    expect(p.invalid).toEqual([expect.objectContaining({ key: PIKA, form: 'X', reason: 'not in the list for this species' })]);

    const lower = planFormsImport(appParseCSV(`stable_key,special_form\n${U1},d\n`), collection());
    expect(lower.invalid).toEqual([expect.objectContaining({ key: U1, reason: 'not in the list for this species' })]);
  });

  it('Unknown is still rejected for Unown', () => {
    const p = planFormsImport(appParseCSV(`stable_key,special_form\n${U1},Unknown\n`), collection());
    expect(p.invalid).toEqual([expect.objectContaining({ key: U1, reason: 'Unknown is not a form' })]);
  });
});

// ── Completeness badge + dex missing forms ──────────────────────────────────────────────────
describe('#170 completeness badge and missing letters', () => {
  const mon = (form, cp) => ({
    name: 'Unown', pokeNum: '201', form: '', specialForm: form, vivillonPattern: form,
    isShiny: false, isLucky: false, isDynamax: false, isGigantamax: false, isHundo: false,
    rankPctL: 0, rankPctG: 0, rankPctU: 0, rankPctM: 0, cp, decision: 'keep', slots: [],
    stableKey: '201|' + cp, atkIV: 10, defIV: 10, staIV: 10, ivAvg: 50, nickname: 'x', idx: 0,
  });
  function badgeHtml(members, primaryName) {
    const m = loadDex();
    m.setAllPokemon([]);
    const html = m.renderFamilyFiltered({ key: 'k', members, primaryName, completeness: {} }, false, [], {});
    const span = html.match(/<span [^>]*title="([^"]*)"[^>]*>(\[\d+\/\d+ [^\]]*\])<\/span>/);
    return span ? { title: span[1], text: span[2] } : null;
  }

  it('3 distinct letters tagged → [3/28 patterns], tooltip lists the 25 missing letters', () => {
    const b = badgeHtml([mon('A', 500), mon('B', 501), mon('!', 502)], 'Unown');
    expect(b.text).toBe('[3/28 patterns]');
    const missing = LETTERS.filter(f => !['A', 'B', '!'].includes(f));
    expect(missing).toHaveLength(25);
    expect(b.title).toContain('3/28 Unown letters identified');
    expect(b.title).toContain('missing: ' + missing.join(', '));
  });

  it('getMissingForms lists missing letters, including ? when only ! is owned', () => {
    const missing = loader.getMissingForms('Unown', [mon('!', 1)]);
    expect(missing).toHaveLength(27);
    expect(missing).toContain('?');
    expect(missing).not.toContain('!');
    expect(loader.getFormKey(mon('?', 1), 'Unown')).toBe('?');
  });

  it('regression: other collection species badges do not mention Unown', () => {
    [['Vivillon', 'Meadow'], ['Furfrou', 'Heart'], ['Squawkabilly', 'Green Plumage']].forEach(([sp, f]) => {
      const b = badgeHtml([Object.assign(mon(f, 600), { name: sp })], sp);
      expect(b.text).toMatch(/^\[1\/\d+ patterns/);
      expect(b.title).not.toContain('Unown');
    });
  });
});
