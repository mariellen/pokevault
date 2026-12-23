'use strict';
// #122 — same role, same competition.
//
// 1. Affordable backup only for a NEAR-TIE (RULES.affordableBackupMaxRankGap = 1): an
//    X_affordable backup is kept only when its ROUNDED league rank is within 1 point of the
//    winner's. A clear winner (e.g. 97% vs 92%) gets no backup. A winner that is already
//    powered up (≈0 dust left) never generates a backup.
// 2. Master keeper role is its Master EVOLUTION TARGET: a hundo Treecko holding Best Master is
//    a Sceptile keeper, so a caught Grovyle (ancestor of Sceptile) is not re-kept as
//    "Best in family" SceptileⓇ67 (export 409 Grovyle CP 886 bug).
// 3. Lower stages unchanged: different roles in one line (Totodile / Croconaw in Little,
//    Croconaw / Feraligatr in Great) are all still kept.
//
// Self-contained synthetic CSVs through the real csvParser + loader.

const loader = require('./loader');
const { analyse } = loader;
const { parseCSV } = require('./csvParser');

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
const toCSV = (rows) => parseCSV([HEADER.join(','), ...rows].join('\n'));

// A Pokémon row. ivs = [atk, def, sta]; g/u/l = { r: rank%, d: dust, n: evo name }.
let nextIdx = 1;
const mon = (name, num, cp, ivs, o = {}) => {
  const [a, d, s] = ivs;
  const r = {
    Index: String(nextIdx++), Name: name, 'Pokemon Number': String(num), CP: String(cp),
    'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
    'IV Avg': (Math.round((a + d + s) / 45 * 1000) / 10).toFixed(1),
    'Level Min': String(o.level || 20), Dust: '5000',
    Favorite: o.fav ? '1' : '0', Lucky: o.lucky ? '1' : '0',
  };
  if (o.g) { r['Rank % (G)'] = o.g.r + '%'; r['Dust Cost (G)'] = String(o.g.d); r['Name (G)'] = o.g.n; }
  if (o.u) { r['Rank % (U)'] = o.u.r + '%'; r['Dust Cost (U)'] = String(o.u.d); r['Name (U)'] = o.u.n; }
  if (o.l) { r['Rank % (L)'] = o.l.r + '%'; r['Dust Cost (L)'] = String(o.l.d); r['Name (L)'] = o.l.n; }
  return row(r);
};
const run = (rows) => analyse(toCSV(rows));
const find = (res, name, cp) => res.pokemon.find(p => p.name === name && p.cp === cp);

// Single-species Great pool (Name (G) = self): winner + one challenger.
const greatPool = (name, num, winner, other) => run([
  mon(name, num, winner.cp, [10, 10, 10], { g: { r: winner.r, d: winner.d, n: name } }),
  mon(name, num, other.cp,  [10, 10, 10], { g: { r: other.r,  d: other.d,  n: name } }),
]);

// ─── 1. Near-tie backup rule ─────────────────────────────────────────────────
describe('#122 backup rule — kept only within 1 rounded point of an expensive winner', () => {
  it('99% winner (200k dust) + 98% affordable → backup kept (1-point gap)', () => {
    const res = greatPool('Wynaut', 360, { cp: 301, r: 99.2, d: 200000 }, { cp: 302, r: 98.1, d: 40000 });
    expect(find(res, 'Wynaut', 301).slots).toContain('G');
    const alt = find(res, 'Wynaut', 302);
    expect(alt.slots).toContain('G_affordable');
    expect(alt.isAffordableWinner).toBe(true);
    expect(alt.starType).toBe('cyan');
  });

  it('100% winner + 99% affordable → backup kept (exactly 1 point)', () => {
    const res = greatPool('Wynaut', 360, { cp: 311, r: 99.7, d: 250000 }, { cp: 312, r: 98.6, d: 40000 });
    expect(find(res, 'Wynaut', 312).slots).toContain('G_affordable');
  });

  it('99% winner + 97% affordable → NO backup (2-point gap)', () => {
    const res = greatPool('Wynaut', 360, { cp: 331, r: 99.2, d: 200000 }, { cp: 332, r: 97.1, d: 40000 });
    expect(find(res, 'Wynaut', 331).slots).toContain('G');
    const p = find(res, 'Wynaut', 332);
    expect(p.slots).not.toContain('G_affordable');
    expect(p.isAffordableWinner).toBeFalsy();
    expect(p.starType).not.toBe('cyan');
  });

  it('97% winner + 92% affordable → NO backup (5-point gap, Treecko 862 case)', () => {
    const res = greatPool('Wynaut', 360, { cp: 341, r: 96.9, d: 178000 }, { cp: 342, r: 92.0, d: 64000 });
    expect(find(res, 'Wynaut', 341).slots).toContain('G');
    expect(find(res, 'Wynaut', 342).slots).not.toContain('G_affordable');
    expect(res.pokemon.some(p => p.slots.includes('G_affordable'))).toBe(false);
  });

  it('winner already powered up (0 dust left) → NO backup even at a near-tie', () => {
    const res = greatPool('Wynaut', 360, { cp: 1495, r: 99.2, d: 0 }, { cp: 352, r: 98.8, d: 40000 });
    const w = find(res, 'Wynaut', 1495);
    expect(w.slots).toContain('G');
    expect(w.isExpensiveWinner).toBeFalsy();
    expect(res.pokemon.some(p => p.slots.includes('G_affordable'))).toBe(false);
  });

  it('a near-tie backup that is not affordable (over 150k) is still not a backup', () => {
    const res = greatPool('Wynaut', 360, { cp: 361, r: 99.2, d: 260000 }, { cp: 362, r: 98.4, d: 178000 });
    expect(res.pokemon.some(p => p.slots.includes('G_affordable'))).toBe(false);
  });
});

// ─── 2. Grovyle CP 886 (export 409) ──────────────────────────────────────────
// Treecko 252, Grovyle 253, Sceptile 254.
const treeckoLine = (extra = []) => run([
  // Hundo Treecko — family's Best Master (as Sceptile).
  mon('Treecko', 252, 601, [15, 15, 15], { fav: true,
    g: { r: 59.85, d: 103000, n: 'Grovyle' }, u: { r: 51.58, d: 109000, n: 'Sceptile' } }),
  // Treecko CP 68 → Grovyle 99% Great (expensive).
  mon('Treecko', 252, 68, [8, 8, 8], { fav: true,
    g: { r: 98.51, d: 259200, n: 'Grovyle' }, u: { r: 50, d: 240200, n: 'Sceptile' } }),
  // Treecko CP 862 → Grovyle 92% Great (affordable) — the old cyan backup.
  mon('Treecko', 252, 862, [11, 11, 11], {
    g: { r: 92.01, d: 64000, n: 'Grovyle' }, u: { r: 60, d: 64000, n: 'Sceptile' } }),
  // Caught Grovyle CP 886, 4/12/14 (67% IV), Great 96.9% as itself.
  mon('Grovyle', 253, 886, [4, 12, 14], {
    g: { r: 96.90, d: 178000, n: 'Grovyle' }, u: { r: 70, d: 169000, n: 'Sceptile' } }),
  ...extra,
]);

describe('#122 Grovyle CP 886 — caught Grovyle is not "Best in family" when a Treecko holds Master', () => {
  let res;
  beforeAll(() => { res = treeckoLine(); });

  it('the hundo Treecko holds Best Master', () => {
    const p = find(res, 'Treecko', 601);
    expect(p.slots).toContain('M');
    expect(p.nickname).toContain('Ⓜ');
  });

  it('Treecko CP 68 (99% as Grovyle) stays Best Great', () => {
    const p = find(res, 'Treecko', 68);
    expect(p.slots).toContain('G');
    expect(p.nickname).toContain('Ⓖ');
  });

  it('Treecko CP 862 (92%) is no longer kept as the Great backup', () => {
    const p = find(res, 'Treecko', 862);
    expect(p.slots).not.toContain('G_affordable');
    expect(p.starType).not.toBe('cyan');
  });

  it('caught Grovyle CP 886 does not get best_overall or a SceptileⓇ67 nick', () => {
    const p = find(res, 'Grovyle', 886);
    expect(p.slots).not.toContain('best_overall');
    expect(p.nickname).not.toContain('Ⓡ67');
    expect(p.nickname).not.toContain('Ⓡ');
  });
});

describe('#122 caught Grovyle competes with Treeckos heading for Grovyle (same species, same league)', () => {
  it('near-tie and affordable: caught Grovyle (97%) takes the Great backup over Treecko (92%), nick Ⓖ97', () => {
    const res = run([
      mon('Treecko', 252, 601, [15, 15, 15], { fav: true,
        g: { r: 59.85, d: 103000, n: 'Grovyle' }, u: { r: 51.58, d: 109000, n: 'Sceptile' } }),
      // Winner rounds to 98 so a 97 is within 1 point.
      mon('Treecko', 252, 68, [8, 8, 8], { fav: true,
        g: { r: 98.2, d: 259200, n: 'Grovyle' }, u: { r: 50, d: 240200, n: 'Sceptile' } }),
      mon('Treecko', 252, 862, [11, 11, 11], {
        g: { r: 92.01, d: 64000, n: 'Grovyle' }, u: { r: 60, d: 64000, n: 'Sceptile' } }),
      mon('Grovyle', 253, 886, [4, 12, 14], {
        g: { r: 96.90, d: 120000, n: 'Grovyle' }, u: { r: 70, d: 169000, n: 'Sceptile' } }),
    ]);
    const grovyle = find(res, 'Grovyle', 886);
    expect(grovyle.slots).toContain('G_affordable');
    expect(grovyle.nickname).toContain('Ⓖ97');
    expect(grovyle.nickname).not.toContain('Ⓡ67');
    expect(find(res, 'Treecko', 862).slots).not.toContain('G_affordable');
  });

  it('a caught Grovyle that outranks every Treecko heading for Grovyle wins Great outright', () => {
    const res = run([
      mon('Treecko', 252, 862, [11, 11, 11], {
        g: { r: 92.01, d: 64000, n: 'Grovyle' }, u: { r: 60, d: 64000, n: 'Sceptile' } }),
      mon('Grovyle', 253, 886, [4, 12, 14], {
        g: { r: 96.90, d: 178000, n: 'Grovyle' }, u: { r: 70, d: 169000, n: 'Sceptile' } }),
    ]);
    const grovyle = find(res, 'Grovyle', 886);
    expect(grovyle.slots).toContain('G');
    expect(grovyle.nickname).toContain('Ⓖ97');
    expect(find(res, 'Treecko', 862).slots).not.toContain('G');
    expect(find(res, 'Treecko', 862).slots).not.toContain('G_affordable');
  });
});

describe('#122 caught final evolution that lost Master to a pre-evo keeper is not re-kept', () => {
  it('caught 80% Sceptile is not best_overall when a hundo Treecko is Best Master (as Sceptile)', () => {
    const res = treeckoLine([
      mon('Sceptile', 254, 2100, [12, 12, 12], {
        u: { r: 91, d: 90000, n: 'Sceptile' } }),
      mon('Treecko', 252, 300, [13, 13, 13], {
        u: { r: 99.9, d: 200000, n: 'Sceptile' } }),
    ]);
    expect(find(res, 'Treecko', 601).slots).toContain('M');
    const s = find(res, 'Sceptile', 2100);
    expect(s.slots).not.toContain('best_overall');
    expect(s.nickname).not.toContain('Ⓡ');
  });
});

// ─── 3. Lower stages / different roles unchanged ─────────────────────────────
// Totodile 158, Croconaw 159, Feraligatr 160 — export 402 shapes.
describe('#122 different roles in one line are all still kept (Totodile line)', () => {
  let res;
  beforeAll(() => {
    res = run([
      // Little: Totodile as Totodile, caught Croconaw as Croconaw.
      mon('Totodile', 158, 400, [9, 10, 9], {
        g: { r: 60, d: 193600, n: 'Croconaw' }, u: { r: 60, d: 169600, n: 'Feraligatr' },
        l: { r: 99.83, d: 13000, n: 'Totodile' } }),
      mon('Croconaw', 159, 500, [7, 7, 7], {
        g: { r: 60, d: 31700, n: 'Feraligatr' }, u: { r: 60, d: 200700, n: 'Feraligatr' },
        l: { r: 99.90, d: 0, n: 'Croconaw' } }),
      // Great: Totodile → Croconaw 100%, caught Feraligatr 100% as itself.
      mon('Totodile', 158, 520, [9, 10, 9], {
        g: { r: 99.58, d: 180600, n: 'Croconaw' }, u: { r: 60, d: 156600, n: 'Feraligatr' } }),
      mon('Feraligatr', 160, 1349, [8, 8, 8], {
        g: { r: 100, d: 9400, n: 'Feraligatr' }, u: { r: 60, d: 170400, n: 'Feraligatr' } }),
    ]);
  });

  it('Little keeps both a Totodile and a caught Croconaw (different species in Little)', () => {
    const little = res.pokemon.filter(p => p.slots.includes('L'));
    const names = little.map(p => p.name).sort();
    expect(names).toEqual(expect.arrayContaining(['Croconaw', 'Totodile']));
  });

  it('Great keeps both a Totodile→Croconaw and a caught Feraligatr (different species in Great)', () => {
    const fer = find(res, 'Feraligatr', 1349);
    expect(fer.slots).toContain('G');
    const crocGreat = res.pokemon.find(p => p.name === 'Totodile' && p.slots.includes('G'));
    expect(crocGreat).toBeDefined();
    expect(crocGreat.nickname).toContain('Ⓖ');
  });
});
