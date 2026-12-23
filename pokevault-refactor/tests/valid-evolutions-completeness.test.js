'use strict';
// #176 — VALID_EVOLUTIONS (js/data.js) is the allow-list for Pokégenie's evolution targets.
// validateEvo() in analyse() drops a Name (G/U/L) target for any species with no entry, so a gap
// silently turns a mid-stage Pokémon into a "final stage": Gabite Name(U)=Garchomp lost its
// target, nicked GabiteⓊ96 instead of GarchompⓊ96 and competed in the wrong Ultra pool.
//
// The completeness test checks the table against tests/pokeapi-evolutions.json, built from
// PokéAPI's species CSVs by scripts/build-evolution-reference.js (limited to species in GO).
//
//   npx jest tests/valid-evolutions-completeness.test.js

const fs = require('fs');
const path = require('path');
const loader = require('./loader');
const { analyse } = loader;
const { parseCSV, loadCSV } = require('./csvParser');

// VALID_EVOLUTIONS isn't on the loader's return list — read it straight from data.js.
const DATA_SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');
const VALID_EVOLUTIONS = new Function(DATA_SRC + '\nreturn VALID_EVOLUTIONS;')();
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'pokeapi-evolutions.json'), 'utf8')).evolvesInto;
const REGIONAL = ['Alola', 'Galar', 'Hisui', 'Paldea'];

// Every later stage of a species, in PokéAPI's chain (breadth first).
function laterStages(name) {
  const out = [];
  const queue = [...(REF[name] || [])];
  while (queue.length) {
    const n = queue.shift();
    if (out.includes(n)) continue;
    out.push(n);
    queue.push(...(REF[n] || []));
  }
  return out;
}
const base = n => n.split('|')[0];
// Base entry plus any 'Name|Form' regional entries: Basculin's only evolution (White-Striped →
// Basculegion) lives under 'Basculin|Hisui', and the base 'Basculin' entry is empty on purpose.
const tableTargets = name => [name, ...REGIONAL.map(f => name + '|' + f)]
  .flatMap(k => VALID_EVOLUTIONS[k] || []).map(base);

// Later stages PokéAPI lists that GO does NOT allow from this species, with the reason.
const GO_EXCEPTIONS = {
  // Mime Jr. becomes Kanto Mr. Mime, which can't evolve; only a Galarian Mr. Mime becomes Mr. Rime.
  'Mime Jr.': ['Mr. Rime'],
};

describe('#176 — VALID_EVOLUTIONS completeness (checked against PokéAPI)', () => {
  it('the PokéAPI reference is present and covers the issue examples', () => {
    expect(Object.keys(REF).length).toBeGreaterThan(400);
    expect(REF.Gabite).toEqual(['Garchomp']);
    expect(REF.Budew).toEqual(['Roselia']);
  });

  it('every species that evolves in GO has an entry listing every later stage (all branches)', () => {
    const gaps = [];
    Object.keys(REF).forEach(name => {
      const want = laterStages(name).filter(t => !(GO_EXCEPTIONS[name] || []).includes(t));
      const have = tableTargets(name);
      const missing = want.filter(t => !have.includes(t));
      if (!VALID_EVOLUTIONS[name] && !have.length) gaps.push(name + ': no entry (needs ' + want.join(', ') + ')');
      else if (missing.length) gaps.push(name + ': missing ' + missing.join(', '));
    });
    expect(gaps).toEqual([]);
  });

  it("each entry's last element is a final stage, and every final of the family is listed", () => {
    const bad = [];
    Object.keys(REF).forEach(name => {
      const entry = VALID_EVOLUTIONS[name];
      if (!entry || !entry.length) return; // regional-only (Basculin) — checked above
      // A final is a later stage with no further (allowed) stage: for Mime Jr., Mr. Mime is final
      // once Mr. Rime is excepted.
      const allowed = laterStages(name).filter(t => !(GO_EXCEPTIONS[name] || []).includes(t));
      const finals = allowed.filter(t => !(REF[t] || []).some(n => allowed.includes(n)));
      if (!finals.includes(base(entry[entry.length - 1]))) bad.push(name + ': last element ' + entry[entry.length - 1] + ' is not final');
      finals.forEach(f => { if (!entry.map(base).includes(f)) bad.push(name + ': final ' + f + ' missing'); });
    });
    expect(bad).toEqual([]);
  });

  it('no entry lists a target outside the species\' real evolution line (scan errors stay rejected)', () => {
    const bad = [];
    Object.entries(VALID_EVOLUTIONS).forEach(([key, targets]) => {
      const real = laterStages(base(key));
      targets.forEach(t => { if (!real.includes(base(t))) bad.push(key + ' → ' + t); });
    });
    expect(bad).toEqual([]);
  });

  it('every key is a species PokéAPI says evolves, unless its entry is empty (never evolves in GO)', () => {
    const unknown = Object.entries(VALID_EVOLUTIONS)
      .filter(([key, targets]) => targets.length && !REF[base(key)])
      .map(([key]) => key);
    expect(unknown).toEqual([]);
  });
});

// ─── analyse() behaviour ───────────────────────────────────────────────────────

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
const rowStr = o => HEADER.map(c => (o[c] !== undefined ? o[c] : '')).join(',');
const toCSV = rows => parseCSV([HEADER.join(','), ...rows].join('\n'));
const mon = o => rowStr(Object.assign({
  Index: String(o.idx || 1), Name: o.name, Form: o.form || '', 'Pokemon Number': String(o.num),
  CP: String(o.cp || 600), 'Atk IV': String(o.a), 'Def IV': String(o.d), 'Sta IV': String(o.s),
  'IV Avg': ((o.a + o.d + o.s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '1000',
  Lucky: '0', 'Shadow/Purified': '0', Favorite: '0',
}, o.extra || {}));

// Silence (and capture) validateEvo's warnings while analysing.
function run(rows) {
  const warnings = [];
  const spy = jest.spyOn(console, 'warn').mockImplementation((...a) => warnings.push(a.join(' ')));
  try {
    return { result: analyse(toCSV(rows.map(mon))), warnings };
  } finally {
    spy.mockRestore();
  }
}
const byIdx = (result, idx) => result.pokemon.find(p => String(p.idx) === String(idx));

describe('#176 — Gabite keeps Pokégenie\'s Garchomp target', () => {
  // Export 402 shape: Gabite CP 504, Name(G)=Gabite, Name(U)=Garchomp, Ultra 95.7%.
  const GABITE = { idx: 1, name: 'Gabite', num: 444, cp: 504, a: 9, d: 15, s: 15,
    extra: { 'Rank % (G)': '80.1', 'Name (G)': 'Gabite', 'Dust Cost (G)': '40000',
             'Rank % (U)': '95.7', 'Name (U)': 'Garchomp', 'Dust Cost (U)': '52000' } };

  it("evolvedNameU is Garchomp (was '' — the target was dropped)", () => {
    const { result, warnings } = run([GABITE]);
    const p = byIdx(result, 1);
    expect(p.evolvedNameU).toBe('Garchomp');
    expect(warnings.filter(w => w.includes('no VALID_EVOLUTIONS entry'))).toEqual([]);
  });

  it('the Ultra keeper is nicked after Garchomp (GarchompⓊ96, was GabiteⓊ96)', () => {
    const { result } = run([GABITE]);
    const p = byIdx(result, 1);
    expect(p.slots.some(s => s.startsWith('U'))).toBe(true);
    expect(p.nickname.startsWith('Garchomp')).toBe(true);
    expect(p.nickname).toContain('Ⓤ');
  });

  it('the Ultra pool is scoped to Garchomp: a better Gible→Garchomp wins it over the Gabite', () => {
    // Export 402 shape: Gible CP 289 (Ultra 96.5%, same dust) took Garchomp Ultra, and the Gabite
    // — now in the same Garchomp pool — lost it. Name (G)=Gabite puts both in one family.
    const GIBLE = { idx: 2, name: 'Gible', num: 443, cp: 289, a: 10, d: 15, s: 15,
      extra: { 'Rank % (G)': '90.0', 'Name (G)': 'Gabite', 'Dust Cost (G)': '30000',
               'Rank % (U)': '99.0', 'Name (U)': 'Garchomp', 'Dust Cost (U)': '52000' } };
    const { result } = run([GABITE, GIBLE]);
    expect(byIdx(result, 1).familyKey).toBe(byIdx(result, 2).familyKey);
    expect(byIdx(result, 1).evolvedNameU).toBe('Garchomp');
    expect(byIdx(result, 2).slots).toContain('U');
    expect(byIdx(result, 2).nickname.startsWith('Garchomp')).toBe(true);
    expect(byIdx(result, 1).slots).not.toContain('U');
  });

  it('terminalEvo now reaches Garchomp from Gabite (holding-nick fallback, no Pokégenie target)', () => {
    const { result } = run([{ idx: 1, name: 'Gabite', num: 444, a: 14, d: 15, s: 15 }]);
    const p = byIdx(result, 1);
    p.slots = ['best_overall'];
    p.wonMasterSlot = false;
    p.purifyLeague = null;
    expect(loader.buildNickname(p, 'lucky')).toBe('GarchompⓇ98');
  });
});

describe('#176 — branching families fixed here keep every branch', () => {
  it('Budew → Roselia (G) / Roserade (U)', () => {
    const { result } = run([{ idx: 1, name: 'Budew', num: 406, a: 10, d: 12, s: 14,
      extra: { 'Rank % (G)': '70', 'Name (G)': 'Roselia', 'Rank % (U)': '70', 'Name (U)': 'Roserade', 'Rank % (L)': '70', 'Name (L)': 'Budew' } }]);
    const p = byIdx(result, 1);
    expect(p.evolvedNameG).toBe('Roselia');
    expect(p.evolvedNameU).toBe('Roserade');
    expect(p.evolvedNameL).toBe('');
  });

  it('Poliwhirl → Politoed (G) / Poliwrath (U)', () => {
    const { result } = run([{ idx: 1, name: 'Poliwhirl', num: 61, a: 10, d: 12, s: 14,
      extra: { 'Rank % (G)': '70', 'Name (G)': 'Politoed', 'Rank % (U)': '70', 'Name (U)': 'Poliwrath' } }]);
    const p = byIdx(result, 1);
    expect(p.evolvedNameG).toBe('Politoed');
    expect(p.evolvedNameU).toBe('Poliwrath');
  });

  it('Cosmog → Cosmoem (L) / Solgaleo (G) / Lunala (U)', () => {
    const { result } = run([{ idx: 1, name: 'Cosmog', num: 789, a: 10, d: 12, s: 14,
      extra: { 'Rank % (G)': '70', 'Name (G)': 'Solgaleo', 'Rank % (U)': '70', 'Name (U)': 'Lunala', 'Rank % (L)': '70', 'Name (L)': 'Cosmoem' } }]);
    const p = byIdx(result, 1);
    expect(p.evolvedNameG).toBe('Solgaleo');
    expect(p.evolvedNameU).toBe('Lunala');
    expect(p.evolvedNameL).toBe('Cosmoem');
  });

  it("Pokégenie's 'Bramleghast' spelling is read as Brambleghast", () => {
    const { result } = run([{ idx: 1, name: 'Bramblin', num: 946, a: 10, d: 12, s: 14,
      extra: { 'Rank % (G)': '70', 'Name (G)': 'Bramleghast', 'Rank % (U)': '70', 'Name (U)': 'Bramleghast' } }]);
    expect(byIdx(result, 1).evolvedNameU).toBe('Brambleghast');
  });
});

describe('#176 — regression lock: targets from a different species are still dropped', () => {
  // Real export 402 rows (Index 12125, 12775, 11895, 12390).
  const NON_GAPS = [
    { idx: 1, name: 'Genesect', form: 'Normal', num: 649, a: 12, d: 13, s: 11, extra: { 'Name (G)': 'Shelgon', 'Name (U)': 'Salamence' } },
    { idx: 2, name: 'Basculin', form: 'Normal', num: 550, a: 12, d: 15, s: 14, extra: { 'Name (G)': 'Golisopod', 'Name (U)': 'Golisopod', 'Name (L)': 'Golisopod' } },
    { idx: 3, name: 'Mime Jr.', num: 439, a: 11, d: 15, s: 11, extra: { 'Name (G)': 'Raticate', 'Name (U)': 'Raticate', 'Name (L)': 'Rattata' } },
    { idx: 4, name: 'Qwilfish', form: 'Normal', num: 211, a: 10, d: 8, s: 10, extra: { 'Name (G)': 'Elgyem', 'Name (U)': 'Beheeyem' } },
  ];

  it.each(NON_GAPS.map(o => [o.name, o]))('%s keeps no evolution target', (_, o) => {
    const { result } = run([o]);
    const p = byIdx(result, o.idx);
    expect([p.evolvedNameG, p.evolvedNameU, p.evolvedNameL]).toEqual(['', '', '']);
  });

  it('they are logged as known non-evolvers, not as missing entries', () => {
    const { result, warnings } = run(NON_GAPS);
    expect(warnings.filter(w => w.includes('no VALID_EVOLUTIONS entry'))).toEqual([]);
    expect(result.diagnostics.missingEvolutionEntries).toEqual([]);
  });

  it('White-Striped (Hisui) Basculin still evolves into Basculegion', () => {
    const { result } = run([{ idx: 1, name: 'Basculin', form: 'Hisui', num: 550, a: 12, d: 15, s: 14,
      extra: { 'Rank % (U)': '70', 'Name (U)': 'Basculegion' } }]);
    expect(byIdx(result, 1).evolvedNameU).toBe('Basculegion');
  });
});

describe('#176 — a missing entry is loud: one warning per species, and a count', () => {
  // Mew has no VALID_EVOLUTIONS entry (it doesn't evolve); a scan-error target exercises the path.
  const mew = idx => ({ idx, name: 'Mew', num: 151, a: 15, d: 14, s: 13, extra: { 'Name (G)': 'Mewtwo', 'Name (U)': 'Mewtwo' } });

  it('the target is still dropped', () => {
    const { result } = run([mew(1)]);
    expect(byIdx(result, 1).evolvedNameU).toBe('');
  });

  it('three Mew rows (six dropped targets) give ONE console warning and a count of 6', () => {
    const { result, warnings } = run([mew(1), mew(2), mew(3)]);
    expect(warnings.filter(w => w.includes('no VALID_EVOLUTIONS entry') && w.includes('"Mew"'))).toHaveLength(1);
    expect(result.diagnostics.missingEvolutionEntries).toEqual([{ species: 'Mew', dropped: 6 }]);
  });
});

// ─── Export 402 (personal export, gitignored — skipped when absent) ────────────
const EXPORT_402 = path.join(__dirname, 'export402.csv');
(fs.existsSync(EXPORT_402) ? describe : describe.skip)('#176 — export 402', () => {
  let result, warnings;
  beforeAll(() => {
    warnings = [];
    const spy = jest.spyOn(console, 'warn').mockImplementation((...a) => warnings.push(a.join(' ')));
    try { result = analyse(loadCSV(EXPORT_402)); } finally { spy.mockRestore(); }
  });

  it('has zero "no VALID_EVOLUTIONS entry" warnings (was 321 on main)', () => {
    expect(warnings.filter(w => w.includes('no VALID_EVOLUTIONS entry'))).toEqual([]);
    expect(result.diagnostics.missingEvolutionEntries).toEqual([]);
  });

  it('every Gabite with Name (U)=Garchomp keeps Garchomp as its Ultra target', () => {
    const gabites = result.pokemon.filter(p => p.name === 'Gabite');
    expect(gabites.length).toBeGreaterThan(0);
    const raw = loadCSV(EXPORT_402).filter(r => r.Name === 'Gabite' && r['Name (U)'] === 'Garchomp').map(r => String(r.Index));
    expect(raw.length).toBeGreaterThan(0);
    raw.forEach(idx => expect(byIdx(result, idx).evolvedNameU).toBe('Garchomp'));
  });
});
