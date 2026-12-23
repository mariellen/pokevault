'use strict';
// #174 — the Ⓡ holding nick (the shared 'lucky' nick slot: Lucky with no league, best_overall,
// best shadow, purified best-in-family) and the hundo-no-league Ⓗ nick are named after the
// Pokémon's EVOLUTION TARGET, not the species it is now: purified Tyrunt → TyrantruⓇ98*,
// shadow Tyrunt → TyrantrumⓇ84, Dratini hundo → DragoniteⒽ.
//
// Target = Pokégenie's Name (U) || Name (G) (same as the Master slot), form qualifier stripped;
// terminalEvoFor(p) only when Pokégenie gives none. terminalEvoFor keeps #172 final-stage forms
// (Clone Pikachu) and branching families (Eevee) on their own name.
//
//   npx jest tests/analyse.holding-nick-evo-target.test.js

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
  CP: String(o.cp || 600), 'Atk IV': String(o.a), 'Def IV': String(o.d), 'Sta IV': String(o.s),
  'IV Avg': ((o.a + o.d + o.s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '1000',
  Lucky: o.lucky ? '1' : '0', 'Shadow/Purified': o.shadow ? '1' : o.purified ? '2' : '0',
  Favorite: o.fav ? '1' : '0',
}, o.extra || {}));

// Analyse one Pokémon, then build its holding nick as the 'lucky' nick slot would for the given
// keeper slots (best_overall / shadow / purified). A lone Pokémon wins the family Master slot in
// analyse(), so the keeper slot it would hold in a real collection (where a final-stage member
// owns Master, as in export 402) is set directly. buildNickname is the code under test.
function holdingNick(o, slots, ovs) {
  const a = ovs ? loader.createWithOverrides(ovs).analyse : analyse;
  const p = a(toCSV([mon(o)])).pokemon[0];
  p.slots = slots;
  p.wonMasterSlot = false;
  p.purifyLeague = null; // keeper with no purify recommendation (no trailing 'p'), as in export 402
  return buildNickname(p, 'lucky');
}

// Real export 402 rows (14/15/15 purified Tyrunt, CP 1161; 12/11/15 shadow Tyrunt, CP 588).
const TYRUNT_PUR = { name: 'Tyrunt', num: 696, cp: 1161, a: 14, d: 15, s: 15, purified: true,
  extra: { 'Rank % (G)': '59.78', 'Name (G)': 'Tyrunt', 'Rank % (U)': '78.56', 'Name (U)': 'Tyrantrum' } };
const TYRUNT_SHA = { name: 'Tyrunt', num: 696, cp: 588, a: 12, d: 11, s: 15, shadow: true,
  extra: { 'Rank % (G)': '69.08', 'Name (G)': 'Tyrantrum', 'Rank % (U)': '70.92', 'Name (U)': 'Tyrantrum' } };
const SQUIRTLE = { name: 'Squirtle', num: 7, cp: 401, a: 15, d: 14, s: 15,
  extra: { 'Rank % (U)': '50.0', 'Name (U)': 'Blastoise' } };

describe('#174 — best_overall / shadow / purified holding nick uses the evolution target', () => {
  it('purified Tyrunt best-in-family → TyrantruⓇ98* (12-char limit truncates the name)', () => {
    expect(holdingNick(TYRUNT_PUR, ['purified', 'best_overall'])).toBe('TyrantruⓇ98*');
  });

  it('shadow Tyrunt best shadow → TyrantrumⓇ84', () => {
    expect(holdingNick(TYRUNT_SHA, ['shadow'])).toBe('TyrantrumⓇ84');
  });

  it('best_overall Squirtle → BlastoiseⓇ98', () => {
    expect(holdingNick(SQUIRTLE, ['best_overall'])).toBe('BlastoiseⓇ98');
  });

  it("Pokégenie's target wins over terminalEvoFor: Cyndaquil with Name (U)=Typhlosion → TyphlosioⓇ93", () => {
    // Pokégenie's Name (U) names it, not terminalEvo (which, since #176 completed the Quilava
    // entry, would also give Typhlosion). Name (G)=Quilava is ignored (U first).
    const o = { name: 'Cyndaquil', num: 155, cp: 632, a: 13, d: 15, s: 14,
      extra: { 'Rank % (G)': '48.55', 'Name (G)': 'Quilava', 'Rank % (U)': '65.84', 'Name (U)': 'Typhlosion', 'Form (U)': 'Normal' } };
    expect(holdingNick(o, ['best_overall'])).toBe('TyphlosioⓇ93');
  });

  it('Name (G) is used when Name (U) is empty', () => {
    const o = Object.assign({}, SQUIRTLE, { extra: { 'Rank % (G)': '50.0', 'Name (G)': 'Wartortle' } });
    expect(holdingNick(o, ['best_overall'])).toBe('WartortleⓇ98');
  });

  it('no Pokégenie target → terminalEvoFor fallback (Squirtle → Blastoise)', () => {
    const o = Object.assign({}, SQUIRTLE, { extra: {} });
    expect(holdingNick(o, ['best_overall'])).toBe('BlastoiseⓇ98');
  });

  it('regional form: Alolan Vulpix → NinetalesⓇ98, no "|Alola" leak and no form prefix', () => {
    const o = { name: 'Vulpix', form: 'Alola', num: 37, a: 14, d: 15, s: 15,
      extra: { 'Rank % (U)': '50.0', 'Name (U)': 'Ninetales', 'Form (U)': 'Alola' } };
    expect(holdingNick(o, ['best_overall'])).toBe('NinetalesⓇ98');
  });

  it('regional form via terminalEvoFor: Alolan Vulpix with no target → NinetalesⓇ98', () => {
    const o = { name: 'Vulpix', form: 'Alola', num: 37, a: 14, d: 15, s: 15 };
    expect(holdingNick(o, ['best_overall'])).toBe('NinetalesⓇ98');
  });

  it('regional form: Galarian Darumaka → DarmanitaⓇ98', () => {
    const o = { name: 'Darumaka', form: 'Galar', num: 554, a: 14, d: 15, s: 15,
      extra: { 'Rank % (U)': '50.0', 'Name (U)': 'Darmanitan', 'Form (U)': 'Galar' } };
    expect(holdingNick(o, ['best_overall'])).toBe('DarmanitaⓇ98');
  });

  it('already-final species keep their own name (Raichu, Tyrantrum)', () => {
    expect(holdingNick({ name: 'Raichu', num: 26, a: 14, d: 15, s: 15 }, ['best_overall'])).toBe('RaichuⓇ98');
    expect(holdingNick({ name: 'Tyrantrum', num: 697, a: 12, d: 11, s: 15, shadow: true }, ['shadow'])).toBe('TyrantrumⓇ84');
  });

  it('branching family with no Pokégenie target keeps its own name (Eevee)', () => {
    expect(holdingNick({ name: 'Eevee', num: 133, a: 14, d: 15, s: 15 }, ['best_overall'])).toBe('EeveeⓇ98');
  });

  it('Clone Pikachu (#172 final-stage form) stays PikachuⓇ…, even with a Raichu target', () => {
    const o = { name: 'Pikachu', form: 'Normal', num: 25, idx: 1, a: 14, d: 15, s: 15,
      extra: { 'Rank % (U)': '50.0', 'Name (U)': 'Raichu' } };
    const ovs = { [keyFor(25, 'Normal', 14, 15, 15, 1)]: { special_form: 'Clone' } };
    expect(holdingNick(o, ['best_overall'], ovs)).toBe('PikachuⓇ98');
    // Untagged Pikachu still evolves
    expect(holdingNick(o, ['best_overall'])).toBe('RaichuⓇ98');
  });
});

describe('#174 — hundo with no league slot (Ⓗ) uses the evolution target', () => {
  const DRATINI = { name: 'Dratini', num: 147, cp: 574, a: 15, d: 15, s: 15,
    extra: { 'Rank % (U)': '50.0', 'Name (U)': 'Dragonite' } };

  it('Dratini hundo → DragoniteⒽ', () => {
    expect(holdingNick(DRATINI, ['best_overall', 'hundo'])).toBe('DragoniteⒽ');
  });

  it('purified hundo keeps the suffix order Ⓗ then * (DragoniteⒽ*)', () => {
    expect(holdingNick(Object.assign({}, DRATINI, { purified: true }), ['purified', 'best_overall', 'hundo']))
      .toBe('DragoniteⒽ*');
  });

  it('Piloswine hundo → MamoswineⒽ, Numel hundo → CameruptⒽ (terminalEvoFor fallback)', () => {
    expect(holdingNick({ name: 'Piloswine', num: 221, a: 15, d: 15, s: 15 }, ['best_overall', 'hundo'])).toBe('MamoswineⒽ');
    expect(holdingNick({ name: 'Numel', num: 322, a: 15, d: 15, s: 15 }, ['best_overall', 'hundo'])).toBe('CameruptⒽ');
  });
});

describe('#174 — Lucky with no league slot: analyse() and the recompute path agree', () => {
  // A hundo Blastoise owns Master, so the Lucky Squirtle reaches the Lucky fallback branch.
  const blastoise = mon({ idx: 1, name: 'Blastoise', num: 9, cp: 2500, a: 15, d: 15, s: 15, fav: true });
  const luckySquirtle = mon(Object.assign({ idx: 2, lucky: true }, SQUIRTLE));

  it('Lucky Squirtle → BlastoiseⓇ98 from analyse(), same as buildNickname(p, resolveNickSlot(p))', () => {
    const p = analyse(toCSV([blastoise, luckySquirtle])).pokemon.find(x => x.name === 'Squirtle');
    expect(p.reason).toMatch(/Lucky/);
    expect(p.nickname).toBe('BlastoiseⓇ98');
    expect(resolveNickSlot(p)).toBe('lucky');
    expect(buildNickname(p, resolveNickSlot(p))).toBe(p.nickname);
  });

  it('Lucky with no Pokégenie target uses terminalEvoFor in both paths (Magmar → Magmortar)', () => {
    const p = analyse(toCSV([mon({ name: 'Magmar', num: 126, a: 13, d: 13, s: 14, lucky: true,
      extra: { 'Rank % (G)': '50.0', 'Rank % (U)': '60.0' } })])).pokemon[0];
    expect(p.reason).toMatch(/Lucky/);
    expect(p.nickname).toBe('MagmortarⓇ89');
    expect(buildNickname(p, resolveNickSlot(p))).toBe(p.nickname);
  });

  // Mariellen (22 Dec 2026): a Lucky takes the evolved name unless it has another reason to keep
  // its own, such as being best in a league. A Lucky that is best in a league never reaches the
  // Ⓡ holding nick: it gets that league's nick on its own species.
  const magmar = (o) => mon(Object.assign({ name: 'Magmar', num: 126 }, o));

  it('a Lucky that is best in a league keeps its own name with the league nick (MagmarⒼ95)', () => {
    const p = analyse(toCSV([magmar({ idx: 1, cp: 1341, a: 13, d: 13, s: 14, lucky: true,
      extra: { 'Rank % (G)': '95.0', 'Rank # (G)': '50', 'Rank % (U)': '60.0' } })])).pokemon[0];
    expect(p.slots).toContain('G');
    expect(p.nickname).toBe('MagmarⒼ95');
    expect(buildNickname(p, resolveNickSlot(p))).toBe(p.nickname);
  });

  it('a Lucky below 90% in every league (another Magmar is best Ultra) → MagmortarⓇ89', () => {
    // Export 402 shape: Lucky Magmar CP 1341 (Great 54%, Ultra 88%) while Magmar CP 232 holds the
    // real league slot at ~100%.
    const res = analyse(toCSV([
      magmar({ idx: 1, cp: 232, a: 9, d: 10, s: 9, extra: { 'Rank % (G)': '99.54', 'Rank # (G)': '5', 'Rank % (U)': '99.83' } }),
      magmar({ idx: 2, cp: 1341, a: 13, d: 13, s: 14, lucky: true, extra: { 'Rank % (G)': '54.07', 'Rank % (U)': '88.03' } }),
    ]));
    const best = res.pokemon.find(x => x.cp === 232);
    const lucky = res.pokemon.find(x => x.cp === 1341);
    expect(best.nickname).toMatch(/^Magmar[ⒼⓊ]/);
    expect(lucky.reason).toMatch(/Lucky/);
    expect(lucky.nickname).toBe('MagmortarⓇ89');
    expect(buildNickname(lucky, resolveNickSlot(lucky))).toBe(lucky.nickname);
  });

  it('a user nick override on an affected Pokémon is kept; only the suggestion changes', () => {
    const key = keyFor(7, '', 15, 14, 15, 2);
    const p = loader.createWithOverrides({ [key]: { nick: 'MySquirtle' } })
      .analyse(toCSV([blastoise, luckySquirtle])).pokemon.find(x => x.name === 'Squirtle');
    expect(p.nickname).toBe('MySquirtle');
    expect(p.nickOverridden).toBe(true);
    expect(p.suggestedNickname).toBe('BlastoiseⓇ98');
  });
});

// ─── Export 402 smoke test (personal export, gitignored — skipped when absent) ─────────────
describe('#174 — export 402 (skipped when the personal export is not present)', () => {
  const exportPath = path.join(__dirname, 'export402.csv');
  const maybe = fs.existsSync(exportPath) ? it : it.skip;
  let mons;
  const get = (name, cp) => mons.find(p => p.name === name && p.cp === cp);
  beforeAll(() => { if (fs.existsSync(exportPath)) mons = analyse(loadCSV(exportPath)).pokemon; });

  maybe('the issue examples get the evolved name', () => {
    expect(get('Tyrunt', 1161).nickname).toBe('TyrantruⓇ98*');
    expect(get('Tyrunt', 588).nickname).toBe('TyrantrumⓇ84');
    expect(get('Squirtle', 401).nickname).toBe('BlastoiseⓇ98');
    expect(get('Cyndaquil', 632).nickname).toBe('TyphlosioⓇ93');
    expect(get('Dratini', 574).nickname).toBe('DragoniteⒽ');
    expect(get('Piloswine', 1675).nickname).toBe('MamoswineⒽ');
    // #191: since #190 a purified hundo Numel (CP 755) holds Master, so CP 906 is a spare hundo
    // (no best_overall) and takes the #191 spare-hundo nick, still on the evolved name.
    expect(get('Numel', 906).nickname).toBe('Camerup100mⒽ');
  });

  // The keepers whose nick this issue changes: best in family / best Legendary / best shadow
  // (Ⓡ) and hundo-no-league (Ⓗ). Other 'lucky'-slot Pokémon (a Lucky with a ≥90% capped rank,
  // a shadow on its purify league) get a different nick from analyse() than from resolveNickSlot
  // — older, separate divergences, not part of #174.
  maybe('every best-in-family / best-shadow / hundo keeper matches the recompute path', () => {
    const holders = mons.filter(p => !p.isLucky && !p.nickOverridden && resolveNickSlot(p) === 'lucky'
      && /^(Best in family|Best Legendary|Best shadow|Hundo \(15\/15\/15\))/.test(p.reason));
    expect(holders.length).toBeGreaterThan(70);
    const mismatched = holders.filter(p => buildNickname(p, 'lucky') !== p.nickname)
      .map(p => `${p.name} ${p.cp}: ${p.nickname} vs ${buildNickname(p, 'lucky')}`);
    expect(mismatched).toEqual([]);
  });
});
