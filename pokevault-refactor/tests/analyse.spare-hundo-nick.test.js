'use strict';
// #191 — a spare hundo (15/15/15, not Lucky, no league slot and no best_overall) is nicked after
// its EVOLUTION TARGET, like the #174 holding nick, but keeps the rest of its review format:
// Flittle100mⒽ → Espathr100mⒽ (12-char limit via fitName; the circled Ⓗ counts as one).
// The family's best-overall hundo keeps the #174 nick (EspathraⒽ), so the two read differently.
//
// Target = Pokégenie's Name (U) || Name (G), form qualifier stripped; terminalEvoFor(p) only when
// Pokégenie gives none (it keeps branching families and #172 final-stage forms on their own name).
//
//   npx jest tests/analyse.spare-hundo-nick.test.js

const fs = require('fs');
const path = require('path');
const loader = require('./loader');
const { analyse, buildNickname, resolveNickSlot } = loader;
const { parseCSV, loadCSV } = require('./csvParser');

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
const rowStr = (o) => HEADER.map(c => (o[c] !== undefined ? o[c] : '')).join(',');
const toCSV = (rows) => parseCSV([HEADER.join(','), ...rows].join('\n'));
const keyFor = (num, form, a, d, s, idx) => [String(num), form, '', a, d, s, '_idx' + idx].join('|');

const mon = (o) => rowStr(Object.assign({
  Index: String(o.idx || 1), Name: o.name, Form: o.form || '', 'Pokemon Number': String(o.num),
  CP: String(o.cp || 600), 'Atk IV': String(o.a ?? 15), 'Def IV': String(o.d ?? 15), 'Sta IV': String(o.s ?? 15),
  'IV Avg': (((o.a ?? 15) + (o.d ?? 15) + (o.s ?? 15)) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '1000',
  Lucky: o.lucky ? '1' : '0', 'Shadow/Purified': o.shadow ? '1' : o.purified ? '2' : '0',
  Favorite: o.fav ? '1' : '0',
}, o.extra || {}));

// Analyse one Pokémon, then build the nick it gets as a spare hundo: no league / best_overall slot,
// so analyse() and the recompute path (resolveNickSlot → 'review') both call buildNickname(p,'review').
// A lone Pokémon wins its family's Master slot in analyse(), so the spare state is set directly.
function spareNick(o, ovs, slots) {
  const a = ovs ? loader.createWithOverrides(ovs).analyse : analyse;
  const p = a(toCSV([mon(o)])).pokemon[0];
  p.slots = slots || ['hundo'];
  p.wonMasterSlot = false;
  p.purifyLeague = null;
  return buildNickname(p, 'review');
}

// Real export 402 rows (trimmed): Lucky hundo Flittle CP 401 holds Master, hundo Flittle CP 300 is spare.
const FLITTLE_RANKS = { 'Rank % (G)': '64.15', 'Rank # (G)': '1469', 'Name (G)': 'Espathra',
  'Rank % (U)': '67.89', 'Rank # (U)': '1316', 'Name (U)': 'Espathra' };
const FLITTLE_LUCKY = { idx: 1, name: 'Flittle', num: 955, cp: 401, lucky: true, extra: FLITTLE_RANKS };
const FLITTLE_SPARE = { idx: 2, name: 'Flittle', num: 955, cp: 300, extra: FLITTLE_RANKS };
const FLITTLE = { name: 'Flittle', num: 955, cp: 300, extra: FLITTLE_RANKS };

describe('#191 — spare hundo in a real family (analyse)', () => {
  const res = () => analyse(toCSV([mon(FLITTLE_LUCKY), mon(FLITTLE_SPARE)]));

  it('the spare Flittle hundo is named after Espathra, 100m mid kept → Espathr100mⒽ', () => {
    const p = res().pokemon.find(x => x.cp === 300);
    expect(p.decision).toBe('keep');
    expect(p.slots).not.toContain('best_overall');
    expect(p.nickname).toBe('Espathr100mⒽ');
  });

  it('the recompute path builds the same nick (buildNickname(p, resolveNickSlot(p)))', () => {
    const p = res().pokemon.find(x => x.cp === 300);
    expect(resolveNickSlot(p)).toBe('review');
    expect(buildNickname(p, resolveNickSlot(p))).toBe(p.nickname);
  });

  it('the Lucky hundo holding Master is unchanged (EspathrⓂ100Ⓗ)', () => {
    expect(res().pokemon.find(x => x.cp === 401).nickname).toBe('EspathrⓂ100Ⓗ');
  });

  it('a user nick override on the spare hundo is kept; only the suggestion changes', () => {
    const key = keyFor(955, '', 15, 15, 15, 2);
    const p = loader.createWithOverrides({ [key]: { nick: 'MyFlittle' } })
      .analyse(toCSV([mon(FLITTLE_LUCKY), mon(FLITTLE_SPARE)])).pokemon.find(x => x.cp === 300);
    expect(p.nickname).toBe('MyFlittle');
    expect(p.nickOverridden).toBe(true);
    expect(p.suggestedNickname).toBe('Espathr100mⒽ');
  });
});

describe('#191 — spare hundo nick format', () => {
  it('plain spare hundo → Espathr100mⒽ', () => {
    expect(spareNick(FLITTLE)).toBe('Espathr100mⒽ');
  });

  it('purified spare hundo keeps the suffix order Ⓗ then * (Espath100mⒽ*)', () => {
    expect(spareNick(Object.assign({}, FLITTLE, { purified: true }))).toBe('Espath100mⒽ*');
  });

  it('shiny spare hundo keeps the shiny Ⓡ format, evo name, Ⓗ then ※ (EspathⓇ100Ⓗ※)', () => {
    const p = analyse(toCSV([mon(FLITTLE)])).pokemon[0];
    p.slots = ['hundo']; p.wonMasterSlot = false; p.isShiny = true;
    expect(buildNickname(p, 'review')).toBe('EspathⓇ100Ⓗ※');
  });

  it('already-final species are unchanged (Tinkaton, Camerupt)', () => {
    expect(spareNick({ name: 'Tinkaton', num: 959 })).toBe('Tinkato100mⒽ');
    expect(spareNick({ name: 'Camerupt', num: 323 })).toBe('Camerup100mⒽ');
  });

  it("Pokégenie's target wins over terminalEvoFor; Name (U) before Name (G)", () => {
    const cynda = (extra) => spareNick({ name: 'Cyndaquil', num: 155, extra });
    expect(cynda({ 'Name (G)': 'Quilava', 'Name (U)': 'Typhlosion' })).toBe('Typhlos100mⒽ');
    expect(cynda({ 'Name (G)': 'Quilava' })).toBe('Quilava100mⒽ');
    // Tinkatink: Name (U)=Tinkaton beats Name (G)=Tinkatuff (export 402 row)
    expect(spareNick({ name: 'Tinkatink', num: 957,
      extra: { 'Name (G)': 'Tinkatuff', 'Name (U)': 'Tinkaton' } })).toBe('Tinkato100mⒽ');
  });

  it('no Pokégenie target → terminalEvoFor fallback (Numel → Camerupt)', () => {
    expect(spareNick({ name: 'Numel', num: 322 })).toBe('Camerup100mⒽ');
  });

  it('regional form: no "|Alola" leak and no form prefix (Alolan Vulpix → Ninetal100mⒽ)', () => {
    expect(spareNick({ name: 'Vulpix', form: 'Alola', num: 37,
      extra: { 'Name (U)': 'Ninetales', 'Form (U)': 'Alola' } })).toBe('Ninetal100mⒽ');
    expect(spareNick({ name: 'Vulpix', form: 'Alola', num: 37 })).toBe('Ninetal100mⒽ');
  });

  it('Clone Pikachu (#172 final-stage form) stays Pikachu100mⒽ, untagged Pikachu → Raichu100mⒽ', () => {
    const o = { name: 'Pikachu', form: 'Normal', num: 25, idx: 1, extra: { 'Name (U)': 'Raichu' } };
    const ovs = { [keyFor(25, 'Normal', 15, 15, 15, 1)]: { special_form: 'Clone' } };
    expect(spareNick(o, ovs)).toBe('Pikachu100mⒽ');
    expect(spareNick(o)).toBe('Raichu100mⒽ');
  });

  it('branching family with no Pokégenie target keeps its own name (Eevee100mⒽ)', () => {
    expect(spareNick({ name: 'Eevee', num: 133 })).toBe('Eevee100mⒽ');
  });
});

describe('#191 — only spare hundos change', () => {
  it('a hundo holding best_overall still gets the #174 nick (EspathraⒽ)', () => {
    const p = analyse(toCSV([mon(FLITTLE)])).pokemon[0];
    p.slots = ['best_overall', 'hundo']; p.wonMasterSlot = false;
    expect(buildNickname(p, 'lucky')).toBe('EspathraⒽ');
  });

  it('a hundo with a league slot keeps its own name on the review format', () => {
    expect(spareNick(FLITTLE, null, ['G', 'hundo'])).toBe('Flittle100mⒽ');
    expect(spareNick(FLITTLE, null, ['best_overall', 'hundo'])).toBe('Flittle100mⒽ');
  });

  it('a Lucky hundo is not a spare hundo (own name, Ⓡ holding format)', () => {
    expect(spareNick(Object.assign({}, FLITTLE, { lucky: true }))).toBe('FlittleⓇ100Ⓗ');
  });

  it('a non-hundo review Pokémon keeps its own name', () => {
    expect(spareNick(Object.assign({}, FLITTLE, { a: 15, d: 15, s: 14 }), null, []))
      .toMatch(/^Flittle/);
  });
});

// ─── Export 402 smoke test (personal export, gitignored — skipped when absent) ─────────────
describe('#191 — export 402 (skipped when the personal export is not present)', () => {
  const exportPath = path.join(__dirname, 'export402.csv');
  const maybe = fs.existsSync(exportPath) ? it : it.skip;
  let mons;
  const get = (name, cp) => mons.find(p => p.name === name && p.cp === cp);
  beforeAll(() => { if (fs.existsSync(exportPath)) mons = analyse(loadCSV(exportPath)).pokemon; });

  maybe('the issue examples get the evolved name', () => {
    expect(get('Flittle', 300).nickname).toBe('Espathr100mⒽ');
    expect(get('Numel', 906).nickname).toBe('Camerup100mⒽ');
    expect(get('Tinkatink', 491).nickname).toBe('Tinkato100mⒽ');
    expect(get('Flittle', 401).nickname).toBe('EspathrⓂ100Ⓗ');
  });

  maybe('every spare hundo with an evolution target is named after it; final species keep their name', () => {
    const spare = mons.filter(p => p.atkIV === 15 && p.defIV === 15 && p.staIV === 15 && !p.isLucky
      && !p.nickOverridden && !p.slots.some(s => ['L', 'G', 'U', 'M', 'best_overall'].includes(s)));
    expect(spare.length).toBeGreaterThan(20);
    spare.forEach(p => {
      const target = (p.evolvedNameU || p.evolvedNameG || p.name).split('|')[0];
      expect(target.startsWith(p.nickname.match(/^[^0-9ⓇⒽ]+/)[0])).toBe(true);
      expect(buildNickname(p, resolveNickSlot(p))).toBe(p.nickname);
    });
  });
});
