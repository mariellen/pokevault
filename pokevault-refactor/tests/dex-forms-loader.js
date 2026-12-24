'use strict';
// Loads the #155 dex "missing forms" pieces — getFormKey/getMissingForms (data.js),
// SPECIES_FORMS/FORM_DROPDOWNS/COLLECTION_SETS (data.js), FORM_SPLIT_FORMS (analyse.js), and
// renderDexMissingView/renderFamilyFiltered/applyDexFilters (app.js/render.js) — into a single
// Node-testable scope. Same DOM-shim technique as dex-league-rank-filter-loader.js; script order
// matches index.html (config → data → pokemon_go_base_stats → analyse → render → app), skipping
// supabase.js/auth.js like the other app.js-loading tests (their top-level code isn't needed and
// guards browser-only globals with `typeof` checks).

const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, '..', 'js');
const read = name => fs.readFileSync(path.join(jsDir, name), 'utf8');
const src = [
  read('config.js'),
  read('data.js'),
  read('pokemon_go_base_stats.js'),
  read('analyse.js'),
  read('render.js'),
  read('app.js'),
].join('\n\n');

function buildStubEl(overrides) {
  return Object.assign({
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    prepend() {}, removeChild() {}, remove() {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    style: {}, dataset: {}, setAttribute() {}, focus() {}, select() {}, click() {},
    dispatchEvent() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    textContent: '', innerHTML: '', value: '',
  }, overrides || {});
}

function makeEnv() {
  const dexModalStub = buildStubEl({ style: { display: 'flex' } });
  const windowShim = {
    addEventListener() {}, location: { hash: '', origin: '', pathname: '' },
    scrollTo() {}, console,
  };
  const documentShim = {
    getElementById: (id) => id === 'dex-modal' ? dexModalStub : buildStubEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => buildStubEl(),
    body: { appendChild() {}, prepend() {}, removeChild() {} },
  };
  const localStorageShim = { getItem: () => null, setItem() {}, removeItem() {} };
  const navigatorShim = { clipboard: { writeText: () => Promise.resolve() } };
  const historyShim = { replaceState() {}, pushState() {} };
  return { documentShim, windowShim, localStorageShim, navigatorShim, historyShim };
}

// overridesCache is populated by supabase.js in the browser; empty object = no overrides.
const shim = 'const overridesCache = {};\n';

function load() {
  const env = makeEnv();
  const factory = new Function(
    'document', 'window', 'localStorage', 'navigator', 'history',
    shim + src + `
    \nreturn {
      getFormKey, getMissingForms, SPECIES_FORMS, FORM_DROPDOWNS, COLLECTION_SETS, FORM_SPLIT_FORMS,
      renderDexMissingView, renderFamilyFiltered, applyDexFilters,
      setAllPokemon: v => { allPokemon = v; },
      setAllSpecies: v => { allSpecies = v; },
      setDexQualShiny: v => { dexQualShiny = v; },
      setDexQualLucky: v => { dexQualLucky = v; },
      setDexQualDmax: v => { dexQualDmax = v; },
      setDexQualGmax: v => { dexQualGmax = v; },
      setDexQualHundo: v => { dexQualHundo = v; },
      setDexLeagueRank100: v => { dexLeagueRank100 = v; },
      setDexCat: v => { dexCat = v; },
      // #181
      setDexExcludeEvolvable: v => { dexExcludeEvolvable = v; },
      setDexExcludeFamily: v => { dexExcludeFamily = v; },
      setDexShinyAvailOnly: v => { dexShinyAvailOnly = v; },
      ancestorOwnsForm, buildOwnedFormsByNum,
      UNAVAILABLE_FORMS, isFormUnavailable, // #186
      // #199
      computeDexHave, renderDexHaveView, computeDexMissing, buildDexTradeText, buildDexMissingText,
      buildDexFormLines, isDexFormSpare, dexTrackedForms, DEX_FORM_NOT_SET,
      setDexSolo: v => { dexSolo = v; },
      setDexSpare: v => { dexSpare = v; },
      setDexExcludeLucky: v => { dexExcludeLucky = v; },
      setDexExcludeKeeps: v => { dexExcludeKeeps = v; },
      setDexView: v => { dexView = v; },
      window: window,
    };`
  );
  const mod = factory(env.documentShim, env.windowShim, env.localStorageShim, env.navigatorShim, env.historyShim);
  mod.__window = env.windowShim;
  return mod;
}

module.exports = { load };
