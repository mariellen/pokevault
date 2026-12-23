'use strict';
// #194 — Genesect drives (None/Burn/Chill/Douse/Shock) as a tracked collection set.
// The drive is self-tagged (Pokégenie exports most drives as Normal). Best IV% of each tagged drive
// is kept; untagged Genesect go to review; Pokégenie's own Burn/Chill/Douse/Shock rows join the one
// Genesect family and count as the tag until a manual tag is set. Unlike the cosmetic sets,
// Genesect keeps its IV-based Master slot (COLLECTION_SETS.Genesect.keepMaster).

const fs = require('fs');
const path = require('path');
const loader = require('./loader');
const { parseCSV } = require('./csvParser');

const jsDir = path.join(__dirname, '..', 'js');
const read = (n) => fs.readFileSync(path.join(jsDir, n), 'utf8');
const dataMod = new Function(read('config.js') + '\n' + read('data.js') +
  '\nreturn { planFormsImport, getFormKey, getMissingForms, collectionCountsNone, FORM_SEARCH, FORM_NICK_PREFIXES: typeof FORM_NICK_PREFIXES !== "undefined" ? FORM_NICK_PREFIXES : {} };')();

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
const NUM = 649;
const keyFor = (a, d, s, idx, form = '') => [String(NUM), form, '', a, d, s, '_idx' + idx].join('|');

// Synthetic Genesect (no Pokégenie league ranks unless given; Master rank = IV%).
const gen = (cp, a, d, s, idx, opts = {}) => row({
  Index: String(idx), Name: 'Genesect', Form: opts.form || 'Normal', 'Pokemon Number': String(NUM),
  CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
  'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '2500',
  'Name (U)': opts.rankU ? 'Genesect' : '', 'Form (U)': opts.rankU ? (opts.form || 'Normal') : '',
  'Rank % (U)': opts.rankU ? String(opts.rankU) + '%' : '',
});
const analyseWith = (rows, ov = {}) => loader.createWithOverrides(ov).analyse(toCSV(rows)).pokemon;
const byCp = (mons, cp) => mons.find(p => p.cp === cp);

describe('#194 — data shapes', () => {
  it('FORM_DROPDOWNS.Genesect lists Unknown, None, then the four drives alphabetically', () => {
    expect(loader.FORM_DROPDOWNS.Genesect).toEqual(['Unknown', 'None', 'Burn', 'Chill', 'Douse', 'Shock']);
  });
  it('COLLECTION_SETS.Genesect tracks all five drives (None included), target 5, keeps Master', () => {
    expect(loader.COLLECTION_SETS.Genesect).toEqual({
      forms: ['None', 'Burn', 'Chill', 'Douse', 'Shock'], target: 5, label: 'Genesect drives', keepMaster: true,
    });
  });
  it('drives are decorative: no nick prefix and no GO search word', () => {
    ['Burn', 'Chill', 'Douse', 'Shock'].forEach(f => {
      expect(dataMod.FORM_SEARCH[f]).toBeUndefined();
      expect(dataMod.FORM_NICK_PREFIXES[f]).toBeUndefined();
    });
  });
  it("'None' counts as a form only for a set that lists it", () => {
    expect(dataMod.collectionCountsNone('Genesect')).toBe(true);
    expect(dataMod.collectionCountsNone('Pikachu')).toBe(false);
    expect(dataMod.collectionCountsNone('Furfrou')).toBe(false);
    expect(dataMod.getFormKey({ specialForm: 'None', form: 'Normal' }, 'Genesect')).toBe('None');
    expect(dataMod.getFormKey({ specialForm: 'None', form: '' }, 'Pikachu')).toBe('');
    expect(dataMod.getFormKey({ specialForm: 'Unknown', form: 'Normal' }, 'Genesect')).toBe('');
  });
  it('Burn/Chill/Douse/Shock no longer split families', () => {
    ['Burn', 'Chill', 'Douse', 'Shock'].forEach(f => expect(loader.FORM_SPLIT_FORMS.has(f)).toBe(false));
  });
});

describe('#194 — forms import accepts the drives', () => {
  const pokemon = [
    { stableKey: 'k1', name: 'Genesect', cp: 1890, specialForm: '', vivillonPattern: '' },
    { stableKey: 'k2', name: 'Genesect', cp: 1891, specialForm: '', vivillonPattern: '' },
    { stableKey: 'k3', name: 'Genesect', cp: 1887, specialForm: 'Burn', vivillonPattern: '' }, // Pokégenie-tagged
  ];
  it('Burn/Chill/Douse/Shock/None are accepted, Water is rejected', () => {
    ['Burn', 'Chill', 'Douse', 'Shock', 'None'].forEach(f => {
      const plan = dataMod.planFormsImport([{ stable_key: 'k1', special_form: f }], pokemon);
      expect(plan.toSet.map(i => i.form)).toEqual([f]);
    });
    const bad = dataMod.planFormsImport([{ stable_key: 'k2', special_form: 'Water' }], pokemon);
    expect(bad.invalid).toHaveLength(1);
    expect(bad.toSet).toHaveLength(0);
  });
  it('a row Pokégenie already tagged Burn reads as unchanged when the file says Burn', () => {
    const plan = dataMod.planFormsImport([{ stable_key: 'k3', special_form: 'Burn' }], pokemon);
    expect(plan.unchanged).toHaveLength(1);
  });
});

describe('#194 — best of each drive is kept, the rest trade', () => {
  const rows = [
    gen(1900, 14, 14, 14, 1), // Burn 93.3 — best overall → Master
    gen(1880, 12, 12, 12, 2), // Burn 80.0
    gen(1870, 13, 13, 13, 3), // Chill 86.7
    gen(1860, 11, 11, 11, 4), // Chill 73.3
    gen(1850, 12, 13, 12, 5), // Douse 82.2
    gen(1840, 12, 12, 13, 6), // Shock 82.2
    gen(1830, 11, 12, 11, 7), // None 75.6
    gen(1820, 10, 10, 10, 8), // untagged 66.7
  ];
  const ov = {
    [keyFor(14, 14, 14, 1, 'Normal')]: { special_form: 'Burn' },
    [keyFor(12, 12, 12, 2, 'Normal')]: { special_form: 'Burn' },
    [keyFor(13, 13, 13, 3, 'Normal')]: { special_form: 'Chill' },
    [keyFor(11, 11, 11, 4, 'Normal')]: { special_form: 'Chill' },
    [keyFor(12, 13, 12, 5, 'Normal')]: { special_form: 'Douse' },
    [keyFor(12, 12, 13, 6, 'Normal')]: { special_form: 'Shock' },
    [keyFor(11, 12, 11, 7, 'Normal')]: { special_form: 'None' },
  };
  let mons;
  beforeAll(() => { mons = analyseWith(rows, ov); });

  it('the overall best keeps its Master slot and Ⓜ nick (keepMaster) and is the Burn keeper', () => {
    const p = byCp(mons, 1900);
    expect(p.decision).toBe('keep');
    expect(p.slots).toEqual(expect.arrayContaining(['M', 'collection']));
    expect(p.nickname).toBe('GenesectⓂ93');
  });
  it('best Chill, Douse, Shock and None are kept as GenesectⓇ{IV%} collection keepers (green star since #197, was grey)', () => {
    [[1870, 'GenesectⓇ87'], [1850, 'GenesectⓇ82'], [1840, 'GenesectⓇ82'], [1830, 'GenesectⓇ76']].forEach(([cp, nick]) => {
      const p = byCp(mons, cp);
      expect(p.decision).toBe('keep');
      expect(p.slots).toContain('collection');
      expect(p.nickname).toBe(nick);
      expect(p.starType).toBe('green');
    });
  });
  it('the second Burn and second Chill are trade candidates', () => {
    expect(byCp(mons, 1880).decision).toBe('trade');
    expect(byCp(mons, 1860).decision).toBe('trade');
  });
  it('an untagged Genesect goes to review, not trade', () => {
    const p = byCp(mons, 1820);
    expect(p.decision).toBe('review');
    expect(p.reason).toMatch(/set pattern/);
  });
});

describe('#194 — untagged Genesect are never newly culled', () => {
  it('no untagged Genesect is a trade candidate', () => {
    const mons = analyseWith([gen(1900, 14, 14, 14, 1), gen(1880, 12, 12, 12, 2), gen(1860, 10, 11, 10, 3)]);
    mons.forEach(p => expect(p.decision).not.toBe('trade'));
    expect(byCp(mons, 1900).nickname).toBe('GenesectⓂ93');
  });
});

describe('#194 — Pokégenie Burn/Chill rows join the one family and count as the tag', () => {
  const rows = [
    gen(1900, 14, 13, 15, 1),                          // Normal
    gen(1887, 15, 13, 11, 2, { form: 'Burn', rankU: 79 }),
    gen(1871, 14, 11, 11, 3, { form: 'Chill', rankU: 48 }),
    gen(1869, 11, 12, 14, 4, { form: 'Chill' }),       // manual override wins
  ];
  const ov = { [keyFor(11, 12, 14, 4, 'Chill')]: { special_form: 'Douse' } };
  let mons;
  beforeAll(() => { mons = analyseWith(rows, ov); });

  it('all Genesect share one family key', () => {
    expect(new Set(mons.map(p => p.familyKey)).size).toBe(1);
  });
  it('stable keys still include the Pokégenie form (existing overrides keep working)', () => {
    expect(byCp(mons, 1887).stableKey).toBe(keyFor(15, 13, 11, 2, 'Burn'));
  });
  it('the Pokégenie form is the tag when no manual tag is set', () => {
    expect(byCp(mons, 1887).specialForm).toBe('Burn');
    expect(byCp(mons, 1871).specialForm).toBe('Chill');
    expect(byCp(mons, 1900).specialForm).toBe('');
  });
  it('a manual tag wins over the Pokégenie form', () => {
    expect(byCp(mons, 1869).specialForm).toBe('Douse');
  });
  it('a drive-exported Genesect competes in the same league pools as the Normal ones', () => {
    expect(byCp(mons, 1887).evolvedFormU).toBe('');
    expect(byCp(mons, 1887).slots).not.toContain('M');
    expect(byCp(mons, 1871).slots).not.toContain('M');
    expect(byCp(mons, 1900).slots).toContain('M');
  });
  it('Pokégenie-tagged rows are drive keepers', () => {
    expect(byCp(mons, 1887).slots).toContain('collection');
    expect(byCp(mons, 1871).slots).toContain('collection');
    expect(byCp(mons, 1869).slots).toContain('collection');
  });
});

describe('#194 — Dex missing drives', () => {
  const m = (specialForm, extra = {}) => Object.assign({ name: 'Genesect', form: 'Normal', specialForm, vivillonPattern: '' }, extra);
  it('owning Burn, Chill, Shock and None lists Douse as missing', () => {
    expect(dataMod.getMissingForms('Genesect', [m('Burn'), m('Chill'), m('Shock'), m('None')])).toEqual(['Douse']);
  });
  it('owning all five lists nothing', () => {
    expect(dataMod.getMissingForms('Genesect', [m('Burn'), m('Chill'), m('Shock'), m('None'), m('Douse')])).toEqual([]);
  });
  it('an untagged or Unknown Genesect fills no drive; a raw Pokégenie Burn does', () => {
    expect(dataMod.getMissingForms('Genesect', [m(''), m('Unknown'), m('', { form: 'Burn' })]))
      .toEqual(['None', 'Chill', 'Douse', 'Shock']);
  });
});

describe('#194 — shiny Genesect (same rule as Furfrou/Vivillon: shinies are in the drive bucket)', () => {
  const rows = [gen(2347, 11, 15, 13, 1), gen(1880, 14, 12, 12, 2)];
  const ov = {
    [keyFor(11, 15, 13, 1, 'Normal')]: { special_form: 'Shock', is_shiny: true },
    [keyFor(14, 12, 12, 2, 'Normal')]: { special_form: 'Shock' },
  };
  let mons;
  beforeAll(() => { mons = analyseWith(rows, ov); });
  it('a higher-IV shiny Shock is kept as a shiny and fills the Shock slot', () => {
    const p = byCp(mons, 2347);
    expect(p.decision).toBe('keep');
    expect(p.isShiny).toBe(true);
    expect(p.slots).toContain('collection');
    expect(dataMod.getMissingForms('Genesect', mons)).not.toContain('Shock');
  });
});

// ─── Export 402 smoke test (personal export, gitignored — skipped when absent) ─────────────
describe('#194 — export 402 (skipped when the personal export is not present)', () => {
  const exportPath = path.join(__dirname, 'export402.csv');
  const maybe = fs.existsSync(exportPath) ? it : it.skip;
  let mons;
  beforeAll(() => {
    if (fs.existsSync(exportPath)) {
      mons = loader.analyse(parseCSV(fs.readFileSync(exportPath, 'utf8').replace(/^\uFEFF/, ''))).pokemon;
    }
  });
  maybe('every Genesect is in one family and the two Pokégenie-tagged drives are tagged', () => {
    const g = mons.filter(p => p.name === 'Genesect');
    expect(g.length).toBe(18);
    expect(new Set(g.map(p => p.familyKey)).size).toBe(1);
    expect(g.find(p => p.cp === 1887).specialForm).toBe('Burn');
    expect(g.find(p => p.cp === 1871).specialForm).toBe('Chill');
    expect(g.filter(p => p.decision === 'trade')).toHaveLength(0);
  });
});
