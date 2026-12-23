'use strict';
// #175: loads config + data + base stats + analyse + render + app into one Function scope (same
// combo and DOM-shim technique as filter-buttons-and-dex-selection-loader.js) so every real GO
// search-string builder can be driven with real analysed rows: the per-row 🔍 (buildRow), 🔍 Me /
// 🔍 + Fam (renderFamily, renderFamilyFiltered), the bulk keeper string, and the Purify, Shiny,
// Cull and Merge modals. Modal bodies are written to cached stub elements, so a test reads the
// generated HTML back with html(id).

const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, '..', 'js');
const read = name => fs.readFileSync(path.join(jsDir, name), 'utf8');

const combined = [
  read('config.js'),
  read('data.js'),
  read('pokemon_go_base_stats.js'),
  read('analyse.js'),
  read('render.js'),
  read('app.js'),
].join('\n\n');

function buildStubEl() {
  return {
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    style: {}, dataset: {}, textContent: '', innerHTML: '', value: '', checked: false,
    setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, removeEventListener() {},
    appendChild() {}, prepend() {}, removeChild() {}, remove() {}, focus() {}, select() {}, click() {},
    dispatchEvent() {}, scrollIntoView() {}, querySelector: () => null, querySelectorAll: () => [],
  };
}

function load() {
  const elCache = new Map();
  const documentShim = {
    getElementById: id => {
      if (!elCache.has(id)) elCache.set(id, buildStubEl());
      return elCache.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => buildStubEl(),
    addEventListener() {},
    body: { appendChild() {}, prepend() {}, removeChild() {}, classList: { add() {}, remove() {}, toggle() {} }, style: {} },
  };
  const windowShim = {
    addEventListener() {}, location: { hash: '', origin: '', pathname: '' },
    scrollTo() {}, console, innerWidth: 1200, matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  const localStorageShim = { getItem: () => null, setItem() {}, removeItem() {} };
  const writeTextCalls = [];
  const navigatorShim = { clipboard: { writeText: s => { writeTextCalls.push(s); return Promise.resolve(); } } };
  const historyShim = { replaceState() {}, pushState() {} };
  const RETURN = `
return {
  analyse, goSpeciesToken, normSpeciesName,
  buildGoSearchStr, buildFamilySearchStr, buildFamilyNamesSearchStr, buildBulkCpSearch, buildRow,
  renderFamily, renderFamilyFiltered,
  openPurifyModal, openShinyModal, openCullModal, openMergeModal,
  // #193 form labels / family search helpers
  familyFormLabel, familyFormTagHTML, familySplitGender, familyAllNames, familyNamesSearchStr,
  familySearchAlsoMatchesOtherForms, FORM_TO_GO_SEARCH,
  toggleDexSelection, copyDexRowName, copyDexSelection, getDexSelected: () => dexSelected,
  setCollection: (pokemon, fams) => { allPokemon = pokemon; families = fams; },
};
`;
  const factory = new Function(
    'document', 'window', 'localStorage', 'navigator', 'history', 'setTimeout', 'clearTimeout',
    'const overridesCache = {};\n' + combined + '\nrenderPage = function(){};\n' + RETURN
  );
  // Timers are no-ops: toasts and button flashes would otherwise keep Jest alive.
  const api = factory(documentShim, windowShim, localStorageShim, navigatorShim, historyShim, () => 0, () => {});
  const html = id => (elCache.get(id) || {}).innerHTML || '';
  return { api, html, elCache, writeTextCalls };
}

module.exports = { load };
