'use strict';
// Loads cullDeletableCount()/sortCullFamilies() (#160) out of app.js into a
// Node-testable scope, together with config/data/base-stats/analyse so the REAL
// isUntaggedCollectionSpecies()/COLLECTION_SETS are used (no hard-coded species list). Same technique as filter-sort-loader.js: app.js is a browser classic
// script with DOM side-effects at the bottom, so we shim document/window/etc. so the
// top-level executes harmlessly, then return only the pure functions under test.

const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, '..', 'js');
const read = name => fs.readFileSync(path.join(jsDir, name), 'utf8');
const src = ['config.js', 'data.js', 'pokemon_go_base_stats.js', 'analyse.js', 'app.js']
  .map(read).join('\n\n');

function buildStubEl() {
  return {
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    prepend() {}, removeChild() {}, remove() {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    style: {}, dataset: {}, setAttribute() {}, focus() {}, select() {}, click() {},
    dispatchEvent() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    textContent: '', innerHTML: '', value: '',
  };
}

function makeEnv() {
  const documentShim = {
    getElementById: () => buildStubEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => buildStubEl(),
    body: { appendChild() {}, prepend() {}, removeChild() {} },
  };
  const windowShim = {
    addEventListener() {}, location: { hash: '', origin: '', pathname: '' },
    scrollTo() {}, console,
  };
  const localStorageShim = { getItem: () => null, setItem() {}, removeItem() {} };
  const navigatorShim = { clipboard: { writeText: () => Promise.resolve() } };
  const historyShim = { replaceState() {}, pushState() {} };
  return { documentShim, windowShim, localStorageShim, navigatorShim, historyShim };
}

function load() {
  const { documentShim, windowShim, localStorageShim, navigatorShim, historyShim } = makeEnv();
  const factory = new Function(
    'document', 'window', 'localStorage', 'navigator', 'history',
    'const overridesCache = {};\n' + src +
    '\nreturn { cullDeletableCount, sortCullFamilies, isUntaggedCollectionSpecies };'
  );
  return factory(documentShim, windowShim, localStorageShim, navigatorShim, historyShim);
}

module.exports = { load };
