'use strict';
// #197 — collection keepers per EVOLUTION FAMILY, not per species, for the lines whose cosmetic
// form carries through evolution (FAMILY_FORM_KEEPER_LINES in data.js):
//   Scatterbug / Spewpa / Vivillon (pattern), Flabébé / Floette / Florges (colour),
//   Deerling / Sawsbuck (season).
// The single best of each form across the line is kept (whichever stage), ties go more evolved
// stage → favourite → higher CP (#200; #197 had favourite first), and every COLLECTION_SETS keeper is starred green (gold if
// favourited) whatever its IV%. Costume keepers (Pikachu line) are unchanged: per species, grey
// below keepThreshold.
// Forms come from the special_form override (keyed by stableKey pokeNum|form|gender|a|d|s|_idx),
// as in analyse.per-form-collection.test.js. Each row carries Name (G)/(U) evo targets the way
// Pokégenie does, so buildFamilyMap groups each line into one family.

const loader = require('./loader');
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

const NUM = {
  Scatterbug: 664, Spewpa: 665, Vivillon: 666,
  'Flabébé': 669, Floette: 670, Florges: 671,
  Deerling: 585, Sawsbuck: 586,
  Furfrou: 676, Squawkabilly: 931, Unown: 201, Genesect: 649,
  Pikachu: 25, Raichu: 26,
};
// Final evolution of each line, written into Name (G)/(U) so the family groups like a real export.
const FINAL = {
  Scatterbug: 'Vivillon', Spewpa: 'Vivillon', Vivillon: 'Vivillon',
  'Flabébé': 'Florges', Floette: 'Florges', Florges: 'Florges',
  Deerling: 'Sawsbuck', Sawsbuck: 'Sawsbuck',
  Pikachu: 'Raichu', Raichu: 'Raichu',
};
const keyFor = (name, a, d, s, idx) => [String(NUM[name]), '', '', a, d, s, '_idx' + idx].join('|');

// A cosmetic-form mon with no PvP ranks, so it's a pure collection candidate.
const mon = (name, idx, cp, a, d, s, opts = {}) => row({
  Index: String(idx), Name: name, 'Pokemon Number': String(NUM[name]),
  CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
  'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '5000',
  Favorite: opts.fav ? '1' : '',
  'Name (G)': FINAL[name] || '', 'Name (U)': FINAL[name] || '',
});

// Build rows + overrides from [name, idx, cp, a, d, s, form, opts] specs.
const run = (specs, extraOv = {}) => {
  const rows = specs.map(([name, idx, cp, a, d, s, , opts]) => mon(name, idx, cp, a, d, s, opts));
  const ov = { ...extraOv };
  specs.forEach(([name, idx, , a, d, s, form]) => {
    if (form) ov[keyFor(name, a, d, s, idx)] = { ...(ov[keyFor(name, a, d, s, idx)] || {}), special_form: form };
  });
  return loader.createWithOverrides(ov).analyse(toCSV(rows)).pokemon;
};
const byIdx = (mons, idx) => mons.find(p => String(p.idx) === String(idx));
const isKeeper = p => p.slots.includes('collection');

describe('#197 — Scatterbug / Vivillon: one keeper per pattern across the line', () => {
  // Issue example: Scatterbug CP 210 Monsoon 98% beats Vivillon CP 768 Monsoon 82%.
  let mons;
  beforeAll(() => {
    mons = run([
      ['Scatterbug', 1, 210, 15, 15, 14, 'Monsoon'], // 97.8%
      ['Vivillon',   2, 768, 12, 12, 13, 'Monsoon'], // 82.2%
    ]);
  });
  it('the 98% Scatterbug is the Monsoon keeper, nicked with the final evolution', () => {
    const p = byIdx(mons, 1);
    expect(isKeeper(p)).toBe(true);
    expect(p.decision).toBe('keep');
    expect(p.nickname).toBe('VivillonⓇ98');
    expect(p.starType).toBe('green');
  });
  it('the 82% Vivillon is not a keeper and gets a normal decision with no collection nick', () => {
    const p = byIdx(mons, 2);
    expect(isKeeper(p)).toBe(false);
    expect(p.slots).not.toContain('collection_keep');
    expect(['trade', 'review']).toContain(p.decision);
    expect(p.nickname).not.toBe('VivillonⓇ82');
    expect(p.starType).toBe('none'); // shows in the Cull modal
  });
});

describe('#197 — a tagged Spewpa competes in the Vivillon line', () => {
  it('Spewpa 100% Polar beats Scatterbug and Vivillon Polar, nicked VivillonⓇ (final evolution)', () => {
    const mons = run([
      ['Scatterbug', 1, 200, 13, 13, 13, 'Polar'],
      ['Spewpa',     2, 300, 15, 15, 15, 'Polar'],
      ['Vivillon',   3, 900, 14, 14, 14, 'Polar'],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(byIdx(mons, 2).nickname).toMatch(/^VivillonⓇ/);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
    expect(isKeeper(byIdx(mons, 3))).toBe(false);
  });
});

describe('#197 — Flabébé / Floette / Florges: same IVs (one Pokémon after evolving) collapse to Florges', () => {
  // Issue example: Flabébé Red 603, Floette Red 870 and Florges Red 1840 at the same IVs.
  let mons;
  beforeAll(() => {
    mons = run([
      ['Flabébé', 1,  603, 14, 13, 13, 'Red'],
      ['Floette', 2,  870, 14, 13, 13, 'Red'],
      ['Florges', 3, 1840, 14, 13, 13, 'Red'],
    ]);
  });
  it('only the Florges is the keeper (more evolved stage wins the tie)', () => {
    expect(isKeeper(byIdx(mons, 3))).toBe(true);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
  });
  it('the 89% Florges keeper is green, not grey, and nicked FlorgesⓇ89', () => {
    const p = byIdx(mons, 3);
    expect(p.starType).toBe('green');
    expect(p.nickname).toBe('FlorgesⓇ89');
  });
  it('a Flabébé keeper (no Florges of that colour) is nicked with the final evolution', () => {
    const m = run([['Flabébé', 1, 603, 14, 14, 13, 'Blue']]);
    expect(isKeeper(byIdx(m, 1))).toBe(true);
    expect(byIdx(m, 1).nickname).toBe('FlorgesⓇ91');
  });
});

describe('#197 — Deerling / Sawsbuck: the higher IV of a season wins', () => {
  it('Sawsbuck Spring 91% beats Deerling Spring 87% (issue example)', () => {
    const mons = run([
      ['Deerling', 1,  475, 13, 13, 13, 'Spring'], // 86.7%
      ['Sawsbuck', 2, 1638, 14, 14, 13, 'Spring'], // 91.1%
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(byIdx(mons, 2).nickname).toBe('SawsbuckⓇ91');
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('a higher-IV Deerling beats a Sawsbuck of the same season and is nicked SawsbuckⓇ', () => {
    const mons = run([
      ['Deerling', 1,  500, 15, 14, 14, 'Winter'], // 95.6%
      ['Sawsbuck', 2, 1500, 13, 13, 13, 'Winter'], // 86.7%
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(byIdx(mons, 1).nickname).toBe('SawsbuckⓇ96');
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
  });
  it('at the same IV the more evolved stage beats a favourite (#200)', () => {
    const mons = run([
      ['Deerling', 1,  500, 13, 13, 13, 'Autumn', { fav: true }],
      ['Sawsbuck', 2, 1500, 13, 13, 13, 'Autumn'],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('different seasons do not compete', () => {
    const mons = run([
      ['Deerling', 1,  500, 15, 15, 15, 'Summer'],
      ['Sawsbuck', 2, 1500, 10, 10, 10, 'Spring'],
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
  });
});

describe('#197 — different forms in one family do not compete', () => {
  it('Vivillon Monsoon and Vivillon Polar both keep one', () => {
    const mons = run([
      ['Vivillon',   1, 900, 15, 15, 14, 'Monsoon'],
      ['Scatterbug', 2, 200, 10, 10, 10, 'Polar'],
      ['Vivillon',   3, 800, 12, 12, 12, 'Polar'],
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(isKeeper(byIdx(mons, 3))).toBe(true);
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
  });
});

describe('#197 — stars for collection keepers', () => {
  it('an 80% keeper is green', () => {
    const p = byIdx(run([['Vivillon', 1, 700, 12, 12, 12, 'River']]), 1);
    expect(isKeeper(p)).toBe(true);
    expect(p.starType).toBe('green');
  });
  it('an 80% favourited keeper is gold', () => {
    const p = byIdx(run([['Vivillon', 1, 700, 12, 12, 12, 'River', { fav: true }]]), 1);
    expect(p.starType).toBe('gold');
  });
  it('a shiny keeper keeps its existing shiny star', () => {
    const ov = { [keyFor('Vivillon', 12, 12, 12, 1)]: { is_shiny: true } };
    const p = byIdx(run([['Vivillon', 1, 700, 12, 12, 12, 'River']], ov), 1);
    expect(isKeeper(p)).toBe(true);
    expect(p.starType).toBe('shiny');
  });
  it('Genesect drive keepers under 90% are green too', () => {
    const p = byIdx(run([['Genesect', 1, 2000, 12, 12, 12, 'Burn']]), 1);
    expect(isKeeper(p)).toBe(true);
    expect(p.starType).toBe('green');
  });
});

describe('#197 — unchanged sets still keep one per form per species', () => {
  it('Furfrou, Squawkabilly and Unown keep the best of each form', () => {
    const mons = run([
      ['Furfrou',      1, 1000, 14, 14, 14, 'Dandy'],
      ['Furfrou',      2,  990, 12, 12, 12, 'Dandy'],
      ['Furfrou',      3,  980, 11, 11, 11, 'Kabuki'],
      ['Squawkabilly', 4,  500, 14, 14, 13, 'Green Plumage'],
      ['Squawkabilly', 5,  490, 12, 12, 12, 'Green Plumage'],
      ['Unown',        6,  600, 13, 13, 13, 'A'],
      ['Unown',        7,  610, 12, 12, 12, 'A'],
      ['Unown',        8,  620, 10, 10, 10, 'B'],
    ]);
    [1, 3, 4, 6, 8].forEach(i => expect(isKeeper(byIdx(mons, i))).toBe(true));
    [2, 5, 7].forEach(i => expect(isKeeper(byIdx(mons, i))).toBe(false));
  });
  it('Genesect keeps one per drive', () => {
    const mons = run([
      ['Genesect', 1, 2200, 14, 14, 14, 'Burn'],
      ['Genesect', 2, 2100, 12, 12, 12, 'Burn'],
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
  });
  it('Pikachu and Raichu costumes still keep one each per species (grey below 90%)', () => {
    const mons = run([
      ['Pikachu', 1, 400, 13, 13, 13, 'Rock Star'],
      ['Raichu',  2, 900, 12, 12, 12, 'Rock Star'],
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(byIdx(mons, 1).starType).toBe('grey');
  });
});

describe('#200 — keeper ties rank the more evolved stage before favourite', () => {
  // Pokégenie keeps the old pre-evolution row after an evolve, and it can carry a stale favourite.
  it('Flabébé (favourite) and Florges at the same IV%: Florges is the keeper (issue example)', () => {
    const mons = run([
      ['Flabébé', 1,  603, 15, 14, 14, 'Red', { fav: true }],
      ['Floette', 2,  870, 15, 14, 14, 'Red'],
      ['Florges', 3, 1840, 15, 14, 14, 'Red'],
    ]);
    expect(isKeeper(byIdx(mons, 3))).toBe(true);
    expect(byIdx(mons, 3).nickname).toBe('FlorgesⓇ96');
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
    expect(byIdx(mons, 1).nickname).not.toMatch(/Ⓡ/);
  });
  it('Flabébé (favourite, 100%) and Florges (100%): Florges wins', () => {
    const mons = run([
      ['Flabébé', 1,  972, 15, 15, 15, 'Blue', { fav: true }],
      ['Florges', 2, 2957, 15, 15, 15, 'Blue'],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('Scatterbug (favourite) and Vivillon at the same IV%: Vivillon wins', () => {
    const mons = run([
      ['Scatterbug', 1, 209, 15, 15, 14, 'Savanna', { fav: true }],
      ['Vivillon',   2, 923, 15, 15, 14, 'Savanna'],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('same stage, same IV%: the favourite wins', () => {
    const mons = run([
      ['Vivillon', 1, 1200, 14, 14, 14, 'Marine'],
      ['Vivillon', 2,  900, 14, 14, 14, 'Marine', { fav: true }],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(byIdx(mons, 2).starType).toBe('gold');
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('same stage, same IV%, neither favourite: the higher CP wins', () => {
    const mons = run([
      ['Florges', 1, 1700, 14, 14, 14, 'Yellow'],
      ['Florges', 2, 1900, 14, 14, 14, 'Yellow'],
    ]);
    expect(isKeeper(byIdx(mons, 2))).toBe(true);
    expect(isKeeper(byIdx(mons, 1))).toBe(false);
  });
  it('a lower-stage row with a higher IV% still beats a higher-stage row with a lower IV%', () => {
    const mons = run([
      ['Flabébé', 1,  650, 15, 15, 15, 'White'],
      ['Florges', 2, 2500, 14, 14, 14, 'White', { fav: true }],
    ]);
    expect(isKeeper(byIdx(mons, 1))).toBe(true);
    expect(byIdx(mons, 1).nickname).toMatch(/^FlorgesⓇ/);
    expect(isKeeper(byIdx(mons, 2))).toBe(false);
  });
  it('single-stage sets are unchanged: favourite still breaks a same-IV tie', () => {
    const mons = run([
      ['Furfrou',      1, 1000, 13, 13, 13, 'Heart'],
      ['Furfrou',      2,  900, 13, 13, 13, 'Heart', { fav: true }],
      ['Squawkabilly', 3,  500, 12, 12, 12, 'Blue Plumage'],
      ['Squawkabilly', 4,  550, 12, 12, 12, 'Blue Plumage'],
      ['Unown',        5,  600, 11, 11, 11, 'C', { fav: true }],
      ['Unown',        6,  700, 11, 11, 11, 'C'],
    ]);
    [2, 4, 5].forEach(i => expect(isKeeper(byIdx(mons, i))).toBe(true));
    [1, 3, 6].forEach(i => expect(isKeeper(byIdx(mons, i))).toBe(false));
  });
});
