'use strict';
// #162 — Import forms file: bulk-apply `stable_key,special_form` from a CSV.
// Pure planning (planFormsImport, data.js) is tested against the REAL app.js parseCSV (extracted
// by line-slice, same pattern as set-override-loader) so BOM/CRLF handling is the production path.
// The bulk write (saveOverridesBulk, supabase.js) is tested with a mocked supabaseFetch.

const fs = require('fs');
const path = require('path');
const supabaseLoader = require('./supabase-loader');

const jsDir = path.join(__dirname, '..', 'js');
const read = (n) => fs.readFileSync(path.join(jsDir, n), 'utf8');
function extractFn(src, signature) {
  const lines = src.split('\n').map(l => l.replace(/\r$/, ''));
  const start = lines.findIndex(l => l.startsWith(signature));
  if (start === -1) throw new Error('not found: ' + signature);
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return lines.slice(start, end + 1).join('\n');
}
const appSrc = read('app.js');
const { planFormsImport, parseCSV, FORM_DROPDOWNS } = new Function(
  read('config.js') + '\n' + read('data.js') + '\n' +
  extractFn(appSrc, 'function parseCSV(text){') + '\n' + extractFn(appSrc, 'function parseLine(line){') +
  '\nreturn { planFormsImport, parseCSV, FORM_DROPDOWNS };'
)();

const PIKA_KEY = '25|Normal|♀|12|12|10|4/11/2026';
const mon = (stableKey, name, extra = {}) =>
  Object.assign({ stableKey, name, cp: 500, specialForm: '', vivillonPattern: '' }, extra);
const COLLECTION = () => [
  mon(PIKA_KEY, 'Pikachu'),
  mon('25||♂|15|14|13|1/1/2025', 'Pikachu', { specialForm: 'Santa Hat', vivillonPattern: 'Santa Hat' }),
  mon('25||♂|10|10|10|2/2/2025', 'Pikachu', { specialForm: 'Unknown', vivillonPattern: 'Unknown' }),
  mon('25||♂|9|9|9|3/3/2025', 'Pikachu', { specialForm: 'None', vivillonPattern: 'None' }),
  mon('931||♀|15|15|15|5/5/2025', 'Squawkabilly'),
  mon('19||♂|1|2|3|6/6/2025', 'Rattata'),
];
const plan = (text, pokemon = COLLECTION(), opts) => planFormsImport(parseCSV(text), pokemon, opts);
const keys = (arr) => arr.map(i => i.key);

describe('#162 planFormsImport — parsing', () => {
  it('reads the documented example (header + one row)', () => {
    const p = plan(`stable_key,special_form\n${PIKA_KEY},Professor Willow Assistant\n`);
    expect(p.error).toBe('');
    expect(p.totalRows).toBe(1);
    expect(p.toSet).toEqual([expect.objectContaining({ key: PIKA_KEY, name: 'Pikachu', form: 'Professor Willow Assistant' })]);
  });

  it('tolerates a UTF-8 BOM and CRLF line endings', () => {
    const p = plan(`﻿stable_key,special_form\r\n${PIKA_KEY},Astronaut\r\n`);
    expect(p.error).toBe('');
    expect(keys(p.toSet)).toEqual([PIKA_KEY]);
    expect(p.toSet[0].form).toBe('Astronaut'); // no stray \r on the value
  });

  it('ignores extra columns (cp, look, confidence) and column order', () => {
    const p = plan(`cp,special_form,look,stable_key,confidence\n512,Captain,white cap,${PIKA_KEY},0.93\n`);
    expect(p.toSet).toEqual([expect.objectContaining({ key: PIKA_KEY, form: 'Captain' })]);
  });

  it('handles a quoted form value', () => {
    const p = plan(`stable_key,special_form\n${PIKA_KEY},"Leaf's Hat"\n`);
    expect(p.toSet[0].form).toBe("Leaf's Hat");
  });

  it('reports a clear error when the required columns are missing', () => {
    const p = plan(`key,form\n${PIKA_KEY},Astronaut\n`);
    expect(p.error).toMatch(/stable_key/);
    expect(p.toSet).toEqual([]);
  });

  it('an empty file gives no rows and nothing to do', () => {
    const p = plan('');
    expect(p.totalRows).toBe(0);
    expect(p.toSet).toEqual([]);
  });
});

describe('#162 planFormsImport — buckets', () => {
  const FILE = [
    'stable_key,special_form',
    `${PIKA_KEY},Marathon Visor`,                 // will be set
    '25||♂|15|14|13|1/1/2025,Rock Star',          // already has Santa Hat → skipped
    '25||♂|10|10|10|2/2/2025,Pyrite Crown',       // 'Unknown' counts as no form → set
    '25||♂|9|9|9|3/3/2025,Egg Crown',             // 'None' is a real answer → skipped
    '931||♀|15|15|15|5/5/2025,Santa Hat',          // Pikachu costume on Squawkabilly → rejected
    '19||♂|1|2|3|6/6/2025,Santa Hat',              // Rattata has no list → rejected
    'nope|key,Santa Hat',                          // not found
  ].join('\n');

  it('sorts every row into the right bucket (overwrite off)', () => {
    const p = plan(FILE);
    expect(keys(p.toSet).sort()).toEqual([PIKA_KEY, '25||♂|10|10|10|2/2/2025'].sort());
    expect(keys(p.alreadySet).sort()).toEqual(['25||♂|15|14|13|1/1/2025', '25||♂|9|9|9|3/3/2025'].sort());
    expect(keys(p.invalid).sort()).toEqual(['19||♂|1|2|3|6/6/2025', '931||♀|15|15|15|5/5/2025'].sort());
    expect(keys(p.notFound)).toEqual(['nope|key']);
    expect(p.unchanged).toEqual([]);
    expect(p.duplicates).toEqual([]);
    expect(p.alreadySet.find(i => i.key === '25||♂|15|14|13|1/1/2025').current).toBe('Santa Hat');
  });

  it('validates per Pokémon species: Pikachu costume OK, Squawkabilly costume rejected', () => {
    const p = plan('stable_key,special_form\n931||♀|15|15|15|5/5/2025,Santa Hat\n931||♀|15|15|15|5/5/2025,Blue Plumage\n');
    // duplicate key → last wins → the valid Squawkabilly plumage
    expect(p.toSet).toEqual([expect.objectContaining({ name: 'Squawkabilly', form: 'Blue Plumage' })]);
    const bad = plan('stable_key,special_form\n931||♀|15|15|15|5/5/2025,Santa Hat\n');
    expect(bad.invalid[0]).toEqual(expect.objectContaining({ name: 'Squawkabilly', form: 'Santa Hat' }));
  });

  it('never accepts a string outside the list (typos, Unknown, blank) — no ghost costumes', () => {
    const p = plan(`stable_key,special_form\n${PIKA_KEY},Astronut\n`);
    expect(p.invalid[0]).toEqual(expect.objectContaining({ form: 'Astronut', reason: 'not in the list for this species' }));
    expect(plan(`stable_key,special_form\n${PIKA_KEY},Unknown\n`).invalid[0].reason).toBe('Unknown is not a form');
    expect(plan(`stable_key,special_form\n${PIKA_KEY},\n`).invalid[0].reason).toBe('blank');
    expect(FORM_DROPDOWNS.Pikachu).not.toContain('Astronut');
  });

  it('overwrite on: a different existing form moves to "will be set" (current kept for the preview)', () => {
    const p = plan(FILE, COLLECTION(), { overwrite: true });
    const santa = p.toSet.find(i => i.key === '25||♂|15|14|13|1/1/2025');
    expect(santa).toEqual(expect.objectContaining({ form: 'Rock Star', current: 'Santa Hat' }));
    expect(p.alreadySet).toEqual([]);
    // still rejected / not found regardless of overwrite
    expect(p.invalid.length).toBe(2);
    expect(p.notFound.length).toBe(1);
  });

  it('duplicate keys: last one wins and is reported', () => {
    const p = plan(`stable_key,special_form\n${PIKA_KEY},Astronaut\n${PIKA_KEY},Captain\n`);
    expect(p.toSet).toEqual([expect.objectContaining({ key: PIKA_KEY, form: 'Captain' })]);
    expect(p.duplicates).toEqual([{ key: PIKA_KEY, count: 2, form: 'Captain' }]);
  });

  it('re-importing the same file is a no-op: everything lands in "already this form"', () => {
    const col = COLLECTION();
    const text = `stable_key,special_form\n${PIKA_KEY},Astronaut\n`;
    const first = plan(text, col);
    expect(first.toSet.length).toBe(1);
    // apply as the confirm step does (both columns)
    const p = col.find(m => m.stableKey === PIKA_KEY);
    p.specialForm = 'Astronaut'; p.vivillonPattern = 'Astronaut';
    const again = plan(text, col);
    expect(again.toSet).toEqual([]);
    expect(keys(again.unchanged)).toEqual([PIKA_KEY]);
    // …even with overwrite on
    expect(plan(text, col, { overwrite: true }).toSet).toEqual([]);
  });

  it('matches on in-memory stableKey, not raw CSV columns', () => {
    // A "_2" de-duplicated key only exists post-processing — it must still match.
    const col = [mon(PIKA_KEY + '_2', 'Pikachu')];
    expect(keys(plan(`stable_key,special_form\n${PIKA_KEY}_2,Astronaut\n`, col).toSet)).toEqual([PIKA_KEY + '_2']);
  });
});

describe('#162 saveOverridesBulk — batched write', () => {
  const entries = (n) => Array.from({ length: n }, (_, i) => ({
    key: 'k' + i, fields: { special_form: 'Astronaut', vivillon_pattern: 'Astronaut' },
  }));

  it('chunks the upsert (320 rows → 150/150/20), one request per chunk, both columns + user_id', async () => {
    const posts = [];
    const env = supabaseLoader.createBulkEnv({
      supabaseFetch: async (method, table, body) => { posts.push({ method, table, body }); return {}; },
    });
    env.setConnected(true);
    const res = await env.saveOverridesBulk(entries(320));
    expect(env.OVERRIDES_BULK_CHUNK).toBe(150);
    expect(posts.map(p => p.body.length)).toEqual([150, 150, 20]);
    posts.forEach(p => { expect(p.method).toBe('POST'); expect(p.table).toBe('pokemon_overrides'); });
    expect(posts[0].body[0]).toEqual(expect.objectContaining({
      pokemon_index: 'k0', special_form: 'Astronaut', vivillon_pattern: 'Astronaut', user_id: 'test-user-id',
    }));
    expect(res.saved.length).toBe(320);
    expect(res.failed).toEqual([]);
    expect(env.getCache().k319).toEqual(expect.objectContaining({ special_form: 'Astronaut', vivillon_pattern: 'Astronaut' }));
  });

  it('a failed chunk is rolled back in the cache and reported; other chunks still save', async () => {
    let call = 0;
    const statuses = [];
    const env = supabaseLoader.createBulkEnv({
      supabaseFetch: async () => (++call === 2 ? null : {}), // second chunk fails
      updateSyncStatus: (m, t) => statuses.push([m, t]),
    });
    env.setConnected(true);
    env.setCache({ k200: { special_form: 'Santa Hat', vivillon_pattern: 'Santa Hat', nick: 'Mine', pokemon_index: 'k200' } });
    const res = await env.saveOverridesBulk(entries(320));
    expect(res.saved.length).toBe(170);
    expect(res.failed.length).toBe(150);
    expect(res.failed).toContain('k150');
    expect(res.failed).toContain('k299');
    // rolled back: pre-existing entry restored exactly, new ones removed
    expect(env.getCache().k200).toEqual({ special_form: 'Santa Hat', vivillon_pattern: 'Santa Hat', nick: 'Mine', pokemon_index: 'k200' });
    expect(env.getCache().k151).toBeUndefined();
    expect(env.getCache().k0.special_form).toBe('Astronaut');
    expect(statuses[statuses.length - 1]).toEqual([expect.stringMatching(/150 failed/), 'warn']);
  });

  it('merges into an existing override without clobbering a custom nick', async () => {
    const env = supabaseLoader.createBulkEnv();
    env.setConnected(true);
    env.setCache({ k0: { nick: 'Sparky', pokemon_index: 'k0' } });
    await env.saveOverridesBulk(entries(1));
    expect(env.getCache().k0).toEqual(expect.objectContaining({ nick: 'Sparky', special_form: 'Astronaut' }));
  });

  it('offline: cache-only, no network requests', async () => {
    const posts = [];
    const env = supabaseLoader.createBulkEnv({ supabaseFetch: async (...a) => { posts.push(a); return {}; } });
    env.setConnected(false);
    const res = await env.saveOverridesBulk(entries(5));
    expect(posts).toEqual([]);
    expect(res.offline).toBe(true);
    expect(res.saved.length).toBe(5);
    expect(Object.keys(env.getCache()).length).toBe(5);
  });

  it('connected but signed out: nothing written, every row reported as failed', async () => {
    const posts = [];
    const env = supabaseLoader.createBulkEnv({
      supabaseFetch: async (...a) => { posts.push(a); return {}; },
      getCurrentUserId: async () => null,
    });
    env.setConnected(true);
    const res = await env.saveOverridesBulk(entries(3));
    expect(posts).toEqual([]);
    expect(res.failed.length).toBe(3);
    expect(env.getCache()).toEqual({});
  });
});

describe('#162 confirm flow reuses the single-row paths (source guards)', () => {
  const confirmSrc = extractFn(appSrc, 'async function confirmFormsImport(){');
  const setOverrideSrc = extractFn(appSrc, 'function setOverride(idx, field, value) {');

  it('writes both columns, rebuilds the nick via the shared helper, saves in bulk', () => {
    expect(confirmSrc).toMatch(/p\.specialForm=it\.form; p\.vivillonPattern=it\.form;/);
    expect(confirmSrc).toMatch(/rebuildOverrideNick\(p\)/);
    expect(confirmSrc).toMatch(/saveOverridesBulk\(entries\)/);
    expect(confirmSrc).not.toMatch(/saveOverride\(/); // never one request per row
    expect(confirmSrc).toMatch(/applyFilters\(\)/);    // one re-render at the end
  });

  it('setOverride uses the same nick helper (no second copy of the nick logic)', () => {
    expect(setOverrideSrc).toMatch(/rebuildOverrideNick\(p\)/);
    expect(setOverrideSrc).not.toMatch(/resolveNickSlot\(/);
  });

  it('the import does not carry its own copy of any form list', () => {
    const importBlock = appSrc.slice(appSrc.indexOf('#162 IMPORT FORMS FILE'), appSrc.indexOf('async function clearOverride('));
    expect(importBlock).not.toMatch(/'Santa Hat'|'Plumage|FORM_DROPDOWNS\s*=/);
  });
});

describe('#162 nick rebuild (shared with setOverride) keeps a custom nick override', () => {
  const env = require('./set-override-loader');
  const mk = (key) => ({
    stableKey: key, idx: 1, name: 'Pikachu', form: '', ivAvg: 84, atkIV: 12, defIV: 13, staIV: 13,
    slots: [], rankPctG: 0, rankPctU: 0, rankPctL: 0, rankPctM: 50, specialForm: '', vivillonPattern: '',
  });

  it('a form change keeps the user\'s custom nick', () => {
    const p = mk('nick-1');
    env.setAllPokemon([p]);
    env.setOverrideCache('nick-1', { nick: 'Sparky' });
    env.setOverride('nick-1', 'special_form', 'Astronaut');
    expect(p.specialForm).toBe('Astronaut');
    expect(p.vivillonPattern).toBe('Astronaut');
    expect(p.nickname).toBe('Sparky');
  });

  it('without a nick override the suggested nick is rebuilt', () => {
    const p = mk('nick-2');
    env.setAllPokemon([p]);
    env.setOverride('nick-2', 'special_form', 'Astronaut');
    expect(typeof p.nickname).toBe('string');
    expect(p.nickname).not.toBe('Sparky');
    expect(p.nickname.length).toBeGreaterThan(0);
  });
});
