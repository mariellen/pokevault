'use strict';
// #175 — Farfetch'd/Sirfetch'd apostrophe mismatch + GO search strings using raw names.
//   1. One helper (normSpeciesName, data.js) turns curly apostrophes into straight ones for every
//      species name analyse() sees, so validateEvo keeps Galarian Farfetch'd → Sirfetch'd.
//   2. Every GO search string goes through goSpeciesToken (render.js) — no raw species names.

const fs = require('fs');
const path = require('path');
const { parseCSV, loadCSV } = require('./csvParser');
const { load } = require('./go-search-loader');

const HEADER = 'Index,Name,Form,Pokemon Number,Gender,CP,HP,Atk IV,Def IV,Sta IV,IV Avg,Level Min,Level Max,Quick Move,Charge Move,Charge Move 2,Scan Date,Original Scan Date,Catch Date,Weight,Height,Lucky,Shadow/Purified,Favorite,Dust,Rank % (G),Rank # (G),Stat Prod (G),Dust Cost (G),Candy Cost (G),Name (G),Form (G),Sha/Pur (G),Rank % (U),Rank # (U),Stat Prod (U),Dust Cost (U),Candy Cost (U),Name (U),Form (U),Sha/Pur (U),Rank % (L),Rank # (L),Stat Prod (L),Dust Cost (L),Candy Cost (L),Name (L),Form (L),Sha/Pur (L),Marked for PvP use';

// o: { form, gender, sp (1 shadow), fav, catchDate, rankG, rankU }
function row(idx, name, num, cp, [a, d, s], evoG, evoU, o = {}) {
  const ivAvg = ((a + d + s) / 45 * 100).toFixed(1);
  const catchDate = o.catchDate === undefined ? '2025-01-01' : o.catchDate;
  return `${idx},${name},${o.form || ''},${num},${o.gender || ''},${cp},100,${a},${d},${s},${ivAvg},20.0,20.0,,,,` +
    `2026-01-01 10:00,2026-01-0${1 + idx % 8} 10:00,${catchDate},,,0,${o.sp || 0},${o.fav || 0},5000,` +
    `${o.rankG || 97}%,5,98%,${10000 + idx * 100},50,${evoG},,0,` +
    `${o.rankU || 96}%,8,97%,${20000 + idx * 100},50,${evoU},,0,,,,,,,,0,`;
}

const CURLY_SIRFETCHD = 'Sirfetch\u2019d';

function analyseRows(api, rows) {
  const warnings = [];
  const orig = console.warn;
  console.warn = (...a) => warnings.push(a.join(' '));
  try {
    return { result: api.analyse(parseCSV(HEADER + '\n' + rows.join('\n'))), warnings };
  } finally {
    console.warn = orig;
  }
}

// ─── goSpeciesToken ─────────────────────────────────────────────────────────

describe('#175 goSpeciesToken — one safe token per species', () => {
  const { api } = load();
  const { goSpeciesToken } = api;
  const cases = [
    ["Farfetch'd", 'farfetchd'],
    ['Farfetch\u2019d', 'farfetchd'],
    [CURLY_SIRFETCHD, 'sirfetchd'],
    ["Sirfetch'd", 'sirfetchd'],
    ['Mr. Mime', 'mrmime'],
    ['Mr. Rime', 'mrrime'],
    ['Mime Jr.', 'mimejr'],
    ['Tapu Koko', 'tapukoko'],
    ['Tapu Fini', 'tapufini'],
    ['Tapu Lele', 'tapulele'],
    ['Tapu Bulu', 'tapubulu'],
    ['Flabébé', 'flabebe'],
    ['Nidoran♂', 'nidoran♂'],
    ['Nidoran♀', 'nidoran♀'],
    ['Porygon2', 'porygon2'],
    ['Iron Moth', 'ironmoth'],
    ['Type: Null', 'typenull'],
    ['Ho-Oh', 'ho-oh'],
  ];
  it.each(cases)('%s → %s', (name, token) => {
    expect(goSpeciesToken(name)).toBe(token);
  });

  it("drops a 'Name|Form' evo-target suffix (Arcanine|Hisui → arcanine)", () => {
    expect(goSpeciesToken('Arcanine|Hisui')).toBe('arcanine');
  });

  it('regression lock: no token for any known species contains a space, apostrophe, dot, colon or é', () => {
    const dataSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');
    // Every quoted species-like name in data.js (VALID_EVOLUTIONS keys/values, sets, …) plus the cases above.
    const names = new Set(cases.map(c => c[0]));
    for (const m of dataSrc.matchAll(/'((?:[^'\\\n]|\\')+)'/g)) names.add(m[1].replace(/\\'/g, "'"));
    for (const n of names) {
      const t = goSpeciesToken(n);
      expect(t).not.toMatch(/[\s'\u2018\u2019.:é|]/);
    }
  });
});

// ─── normSpeciesName ───────────────────────────────────────────────────────

describe('#175 normSpeciesName — one apostrophe spelling', () => {
  const { api } = load();
  it('turns curly and other apostrophe look-alikes into a straight apostrophe', () => {
    expect(api.normSpeciesName(CURLY_SIRFETCHD)).toBe("Sirfetch'd");
    expect(api.normSpeciesName('Farfetch\u2018d')).toBe("Farfetch'd");
    expect(api.normSpeciesName('Farfetch\u02BCd')).toBe("Farfetch'd");
  });
  it('leaves other names and non-strings alone', () => {
    expect(api.normSpeciesName('Flabébé')).toBe('Flabébé');
    expect(api.normSpeciesName('Nidoran♀')).toBe('Nidoran♀');
    expect(api.normSpeciesName(undefined)).toBe(undefined);
  });
  it('data.js uses only straight apostrophes in species names', () => {
    const dataSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');
    const code = dataSrc.replace(/\/\/.*$/gm, ''); // comments may mention the curly form
    expect(code).not.toMatch(/Farfetch\u2019d|Sirfetch\u2019d/);
    expect(code).toMatch(/'Farfetch\\'d':\['Sirfetch\\'d'\]/);
    expect(code).toMatch(/'Farfetch\\'d\|Galar':\['Sirfetch\\'d'\]/);
  });
});

// ─── validateEvo ───────────────────────────────────────────────────────────

describe("#175 validateEvo — Galarian Farfetch'd keeps its curly Sirfetch’d target", () => {
  const { api } = load();
  let result, warnings;
  beforeAll(() => {
    ({ result, warnings } = analyseRows(api, [
      row(1, "Farfetch'd", 83, 1100, [4, 15, 15], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar', rankG: 99, rankU: 98 }),
      row(2, "Farfetch'd", 83, 700, [10, 10, 10], '', '', { gender: '♀' }),
      row(3, CURLY_SIRFETCHD, 865, 1400, [10, 14, 15], CURLY_SIRFETCHD, CURLY_SIRFETCHD),
    ]));
  });

  it("keeps the target, spelled Sirfetch'd", () => {
    const g = result.pokemon.find(p => p.form === 'Galar');
    expect(g.evolvedNameG).toBe("Sirfetch'd");
    expect(g.evolvedNameU).toBe("Sirfetch'd");
  });

  it("logs no [validateEvo] warning for Farfetch'd", () => {
    expect(warnings.filter(w => w.startsWith('[validateEvo]'))).toEqual([]);
  });

  it("Kanto Farfetch'd with no target in the CSV still has none", () => {
    const k = result.pokemon.find(p => p.name === "Farfetch'd" && p.form !== 'Galar');
    expect(k.evolvedNameG).toBe('');
    expect(k.evolvedNameU).toBe('');
  });

  it("a Sirfetch’d row compares equal to the evo target (one spelling inside the engine)", () => {
    const s = result.pokemon.find(p => p.pokeNum === '865' || p.pokeNum === 865);
    expect(s.name).toBe("Sirfetch'd");
  });

  it('does not mutate the caller’s CSV rows', () => {
    const rows = parseCSV(HEADER + '\n' + row(9, "Farfetch'd", 83, 1100, [4, 15, 15], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar' }));
    const orig = console.warn; console.warn = () => {};
    try { api.analyse(rows); } finally { console.warn = orig; }
    expect(rows[0]['Name (G)']).toBe(CURLY_SIRFETCHD);
  });
});

describe("#175 nick — Galarian Farfetch'd Ⓖ/Ⓤ keeper nicks as its evolution, within 12 characters", () => {
  const { api } = load();
  it.each([
    ['G', 99, 80, 'Ⓖ'],
    ['U', 80, 99, 'Ⓤ'],
  ])('%s keeper', (_lg, rankG, rankU, circle) => {
    const { result } = analyseRows(api, [
      row(1, "Farfetch'd", 83, 1100, [1, 15, 14], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar', rankG, rankU }),
    ]);
    const p = result.pokemon[0];
    expect(p.nickname).toContain(circle);
    expect(p.nickname.startsWith("Sirfetch'")).toBe(true);
    expect(p.nickname.length).toBeLessThanOrEqual(12);
    expect(p.targetEvo).toBe("Sirfetch'd");
  });
});

// ─── Every search-string builder ───────────────────────────────────────────

describe('#175 every GO search builder uses goSpeciesToken (Farfetch’d, Mr. Mime, Tapu Koko)', () => {
  const RAW = ["Farfetch'd", 'Farfetch\u2019d', "Sirfetch'd", CURLY_SIRFETCHD, 'Mr. Mime', 'Tapu Koko', 'Mime Jr.'];
  const ctx = load();
  const { api, html, writeTextCalls } = ctx;
  let result, nicks;

  const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\\'/g, "'");
  // Every search string a page can copy: data-search / data-copy attributes and inline copyGoSearch('…').
  const searchStrings = h => [...h.matchAll(/data-(?:search|copy)="([^"]*)"|copyGoSearch\('((?:[^'\\]|\\')*)'/g)]
    .map(m => decode(m[1] !== undefined ? m[1] : m[2]))
    .filter(s => !nicks.has(s) && !/^\d+ ?\d*\/\d+\/\d+$/.test(s) && !/^\d+\/\d+\/\d+$/.test(s));
  const assertClean = list => {
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      for (const raw of RAW) expect(s).not.toContain(raw);
      expect(s).not.toContain("'");
      expect(s).not.toContain('\u2019');
      expect(s).not.toContain(' ');
      expect(s).not.toMatch(/[A-Z]/);
    }
  };

  beforeAll(() => {
    ({ result } = analyseRows(api, [
      row(1, "Farfetch'd", 83, 1100, [4, 15, 15], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar', fav: 1, rankG: 99, rankU: 98 }),
      row(2, "Farfetch'd", 83, 900, [15, 15, 14], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar', sp: 1, rankG: 99, rankU: 97 }),
      row(3, "Farfetch'd", 83, 905, [15, 15, 14], CURLY_SIRFETCHD, CURLY_SIRFETCHD, { form: 'Galar', sp: 1, catchDate: '', rankG: 99, rankU: 97 }),
      row(4, 'Mr. Mime', 122, 1300, [2, 15, 15], '', '', { fav: 1 }),
      row(5, 'Mime Jr.', 439, 400, [3, 15, 15], 'Mr. Mime', 'Mr. Mime'),
      row(6, 'Tapu Koko', 785, 2400, [15, 15, 15], '', '', { fav: 1 }),
      row(7, 'Tapu Koko', 785, 2300, [15, 15, 15], '', '', { catchDate: '' }),
    ]));
    nicks = new Set();
    result.pokemon.forEach(p => { if (p.nickname) nicks.add(p.nickname); p.isShiny = true; });
    api.setCollection(result.pokemon, result.families);
    // purify modal's projected post-purify nicks are copy targets too, not searches
    api.openPurifyModal();
    for (const m of html('purify-modal-body').matchAll(/title="Click to copy purified nick">([^<]*)</g)) nicks.add(m[1]);
  });

  it('buildGoSearchStr (🔍 Me)', () => {
    const strs = result.families.map(f => api.buildGoSearchStr(f.primaryName, f.members));
    assertClean(strs);
    expect(strs).toContain('farfetchd&galar');
  });

  it('buildFamilySearchStr', () => {
    assertClean(result.families.map(f => api.buildFamilySearchStr(f.members)));
  });

  it('buildFamilyNamesSearchStr (🔍 + Fam, cull 🔍 Fam)', () => {
    const strs = result.families.map(f => api.buildFamilyNamesSearchStr(
      [...new Set([...f.members.map(p => p.name), ...f.members.flatMap(p => [p.evolvedNameG, p.evolvedNameU].filter(Boolean))])],
      f.members[0].form || ''));
    assertClean(strs);
    expect(strs).toContain('farfetchd,sirfetchd&galar');
    expect(strs.some(s => s.startsWith('mimejr,mrmime') || s.startsWith('mrmime,mimejr'))).toBe(true);
  });

  it('buildBulkCpSearch (🔍⭐ / 🔍🔀 / red)', () => {
    assertClean(result.families.map(f => api.buildBulkCpSearch(f.members)));
  });

  it('main-list row 🔍 (buildRow rowSearchEsc)', () => {
    const strs = result.pokemon.flatMap(p => searchStrings(api.buildRow(p)));
    assertClean(strs);
    expect(strs).toContain('farfetchd&cp1100');
    expect(strs).toContain('tapukoko&cp2400');
  });

  it('family card buttons (renderFamily and renderFamilyFiltered)', () => {
    const strs = result.families.flatMap(f => [
      ...searchStrings(api.renderFamily(f, true)),
      ...searchStrings(api.renderFamilyFiltered(f, true, [], {})),
    ]);
    assertClean(strs);
  });

  it('Purify modal 🔍 (name&cp&shadow)', () => {
    const strs = searchStrings(html('purify-modal-body'));
    assertClean(strs);
    expect(strs).toContain('farfetchd&cp900&shadow');
  });

  it('Shiny modal 🔍 Me', () => {
    api.openShinyModal();
    assertClean(searchStrings(html('shiny-modal-body')));
  });

  it('Cull modal family search', () => {
    // A family is only listed once every suggested keeper is starred — star them all.
    result.pokemon.forEach(p => { if (p.suggestStar) p.isFavorite = true; });
    api.openCullModal();
    assertClean(searchStrings(html('cull-modal-body')));
  });

  it('Merge modal per-member search', () => {
    api.openMergeModal();
    const strs = searchStrings(html('merge-modal-body'));
    assertClean(strs);
  });

  it('Collection Tracker copy name and running selection', async () => {
    writeTextCalls.length = 0;
    await api.copyDexRowName("Farfetch'd");
    api.toggleDexSelection('Mr. Mime', true);
    api.toggleDexSelection('Tapu Koko', true);
    api.copyDexSelection();
    expect(writeTextCalls).toEqual(['farfetchd', 'mrmime,tapukoko']);
  });

  it('source lock: no search string is built from a raw lowercased name', () => {
    const src = ['render.js', 'app.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
    expect(src).not.toMatch(/name\.toLowerCase\(\)\s*\+\s*'&/);
    expect(src).not.toMatch(/\.name\s*\+\s*'&cp/);
    expect(src).not.toMatch(/\$\{p\.name\}&cp/);
    expect(src).not.toMatch(/Names\.join\(','\)\s*\+/);
  });
});

// ─── Real export (gitignored; skipped in CI) ───────────────────────────────

const EXPORT_402 = path.join(__dirname, 'export402.csv');
const maybe = fs.existsSync(EXPORT_402) ? describe : describe.skip;
maybe("#175 export402.csv — no validateEvo warning for Farfetch'd", () => {
  it("every Galarian Farfetch'd with a Sirfetch'd target keeps it", () => {
    const { api } = load();
    const warnings = [];
    const orig = console.warn;
    console.warn = (...a) => warnings.push(a.join(' '));
    let result;
    try { result = api.analyse(loadCSV(EXPORT_402)); } finally { console.warn = orig; }
    expect(warnings.filter(w => w.startsWith('[validateEvo]') && /Farfetch/.test(w))).toEqual([]);
    result.pokemon.filter(p => p.name === "Farfetch'd" && p.form === 'Galar').forEach(p => {
      expect([p.evolvedNameG, p.evolvedNameU].filter(Boolean).every(n => n === "Sirfetch'd")).toBe(true);
    });
  });
});
