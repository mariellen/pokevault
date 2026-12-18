'use strict';
// #166 — loads supabase.js + app.js together into one Node-testable scope so the
// startup cloud-load sequence (loadFromCloud → waitForOverrides → processCloudRows →
// analyse) and the incomplete-save banner logic can be driven end to end.
//
// Same shimming approach as tracking-loader.js / supabase-loader.js:
//   • a stateful document stub (elements remember style/textContent/disabled/title),
//   • network (supabaseFetch) and the heavy engine/render calls (analyse, renderSummary,
//     applyFilters, …) injected as mocks by renaming their definitions,
//   • setTimeout injected with every delay scaled down (÷1000, min 0) so the 2 s
//     overrides retry and the 10 s overrides wait run in milliseconds.

const fs = require('fs');
const path = require('path');

const supaSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'supabase.js'), 'utf8')
  .replace('async function supabaseFetch(', 'async function _realSupabaseFetch(')
  .replace('function updateSyncStatus(', 'function _realUpdateSyncStatus(');
const appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
  .replace('function renderSummary(pokemon){', 'function _realRenderSummary(pokemon){')
  .replace('function applyFilters(){', 'function _realApplyFilters(){')
  .replace('function applyHashState() {', 'function _realApplyHashState() {');

function makeEl(id) {
  return {
    id,
    addEventListener() {}, removeEventListener() {}, appendChild() {}, prepend() {},
    removeChild() {}, remove() {}, click() {}, focus() {}, select() {}, setAttribute() {},
    dispatchEvent() {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    style: {}, dataset: {}, textContent: '', innerHTML: '', value: '', disabled: false, title: '',
    querySelector() { return null; }, querySelectorAll() { return []; },
  };
}

const SHIMS = `
  const SUPABASE_KEY = 'test';
  const SUPABASE_URL = 'http://test';
  let allPokemon=[], families=[], filteredFamilies=[];
  let mergeCandidateKeys=new Set();
  let page = 1; const PER_PAGE = 20;   // render.js globals read by #167's reanalyseCollection
`;

/**
 * @param {object} opts
 * @param {(method:string, path:string, body?:any) => Promise<any>} opts.supabaseFetch
 * @param {(rows:any[]) => {pokemon:any[], families:any[]}} [opts.analyse]
 * @param {() => Promise<string|null>} [opts.getCurrentUserId]
 */
function load({ supabaseFetch, analyse, getCurrentUserId = async () => 'user-1' } = {}) {
  const els = new Map();
  const banners = [];
  const documentShim = {
    getElementById: (id) => {
      if (id === 'incomplete-save-banner') return banners.length ? { remove() { banners.length = 0; } } : null;
      if (!els.has(id)) els.set(id, makeEl(id));
      return els.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => makeEl(null),
    body: { appendChild() {}, prepend(el) { banners.push(el); }, removeChild() {} },
  };
  const store = new Map();
  const localStorageShim = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const windowShim = { addEventListener() {}, location: { hash: '', origin: '', pathname: '' }, scrollTo() {} };
  const fastTimeout = (fn, ms) => setTimeout(fn, Math.floor((ms || 0) / 1000));

  const calls = { analyse: [], renderSummary: 0, applyFilters: 0 };
  const analyseMock = (rows) => {
    // Snapshot what analyse() could see in overridesCache at call time.
    calls.analyse.push({ rows: rows.length, overrides: Object.keys(overridesCacheRef()).length });
    return analyse ? analyse(rows) : { pokemon: rows.map((r, i) => ({ idx: i, stableKey: 'k' + i, slots: [], decision: 'review', nickname: '' })), families: [] };
  };
  let overridesCacheRef = () => ({});

  const factory = new Function(
    'document', 'window', 'localStorage', 'navigator', 'history', 'setTimeout',
    'supabaseFetch', 'updateSyncStatus', 'getCurrentUserId',
    'analyse', 'findMergeCandidates', 'renderSummary', 'applyFilters', 'applyHashState',
    SHIMS + supaSrc + '\n' + appSrc + `
    return {
      loadFromCloud, handleCloudLoad, handleFile, setLoadInProgress, loadOverrides,
      processCloudRows, checkForIncompleteSave, clearIncompleteWarningIfHealthy,
      reanalyseWithLateOverrides,
      isLoading: () => loadInProgress,
      getOverridesCache: () => overridesCache,
      getAllPokemon: () => allPokemon,
    };`
  );
  const api = factory(
    documentShim, windowShim, localStorageShim, { clipboard: { writeText: () => Promise.resolve() } },
    { replaceState() {}, pushState() {} }, fastTimeout,
    supabaseFetch, () => {}, getCurrentUserId,
    analyseMock, () => [], () => { calls.renderSummary++; }, () => { calls.applyFilters++; }, () => {}
  );
  overridesCacheRef = api.getOverridesCache;
  return { api, els, calls, banners, el: (id) => documentShim.getElementById(id) };
}

const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));

module.exports = { load, tick };
