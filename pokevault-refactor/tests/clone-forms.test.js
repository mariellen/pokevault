'use strict';
// #172 — Clone forms (Clone Raid Day, 19 Dec 2026).
//  • Venusaur/Charizard/Blastoise get a form list with 'Clone' and become COSTUME_KEEPER_SPECIES
//    (best IV kept per tagged form), NOT COLLECTION_SETS (no untagged-review, no "missing" badge).
//  • Clone Pikachu can never evolve: it is a final-stage Pokémon. Driven by one data list,
//    NON_EVOLVING_FORMS (data.js), read only through isFinalStageForm(p): no Raichu evo target,
//    no 'G→Raichu' hint, no league slot (G/U/L/M), nick PikachuⓇ{IV%}.
// Forms are set via the special_form override (Pokégenie exports Clones as Form=Normal), so
// fixtures attach them through an overrides map keyed by stableKey.

const fs = require('fs');
const path = require('path');
const { parseCSV } = require('./csvParser');

const jsDir = path.join(__dirname, '..', 'js');
const read = (n) => fs.readFileSync(path.join(jsDir, n), 'utf8');

// Same load order as index.html. `dataEdit` lets a test change data.js (e.g. add a fake form to
// NON_EVOLVING_FORMS, or rebuild the pre-#172 COSTUME_KEEPER_SPECIES for a regression lock).
function makeEnv(overrides = {}, dataEdit = (s) => s) {
  const combined = [
    `const overridesCache = ${JSON.stringify(overrides)};`,
    read('config.js'), dataEdit(read('data.js')), read('pokemon_go_base_stats.js'),
    read('analyse.js'), read('render.js'),
  ].join('\n\n');
  return new Function(combined + `
    return { analyse, buildRow, terminalEvoFor, isFinalStageForm, NON_EVOLVING_FORMS, FORM_DROPDOWNS,
      COSTUME_KEEPER_SPECIES, COLLECTION_SETS, planFormsImport, normalizeFormString, getMissingForms };`)();
}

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
// Rows carry Form=Normal, as Pokégenie exports every Clone.
const keyFor = (num, a, d, s, idx) => [String(num), 'Normal', '', a, d, s, '_idx' + idx].join('|');
const find = (mons, cp) => mons.find(p => p.cp === cp);
const LEAGUE_SLOTS = ['L', 'G', 'U', 'M', 'L_tentative', 'G_tentative', 'U_tentative', 'M_tentative',
  'L_affordable', 'G_affordable', 'U_affordable', 'M_affordable'];
const holdsLeagueSlot = (p) => p.slots.some(s => LEAGUE_SLOTS.includes(s));
const isFormKeeper = (p) => p.decision === 'keep' && p.slots.includes('collection');

const mon = (name, num, cp, a, d, s, idx, opts = {}) => row(Object.assign({
  Index: String(idx), Name: name, 'Pokemon Number': String(num), Form: 'Normal',
  CP: String(cp), 'Atk IV': String(a), 'Def IV': String(d), 'Sta IV': String(s),
  'IV Avg': ((a + d + s) / 45 * 100).toFixed(1), 'Level Min': '20', Dust: '5000',
  Favorite: opts.fav ? '1' : '',
}, opts.g ? { 'Rank % (G)': opts.g, 'Rank # (G)': '10', 'Dust Cost (G)': '20000', 'Name (G)': 'Raichu' } : {}));
const PIKA = 25, CHAR = 6;
const pika = (cp, a, d, s, idx, opts) => mon('Pikachu', PIKA, cp, a, d, s, idx, opts);
const zard = (cp, a, d, s, idx, opts) => mon('Charizard', CHAR, cp, a, d, s, idx, opts);
const tag = (num, a, d, s, idx, form) => ({ [keyFor(num, a, d, s, idx)]: { special_form: form } });

describe('#172 data — Clone form lists', () => {
  const env = makeEnv();
  it("Venusaur/Charizard/Blastoise lists: 'Unknown', 'None', 'Clone' (Pikachu Visor kept)", () => {
    ['Venusaur', 'Charizard', 'Blastoise'].forEach(sp => {
      expect(env.FORM_DROPDOWNS[sp].slice(0, 3)).toEqual(['Unknown', 'None', 'Clone']);
      expect(env.FORM_DROPDOWNS[sp]).toContain('Pikachu Visor');
    });
  });
  it('all three are costume-keeper species and none is a COLLECTION_SETS set', () => {
    ['Venusaur', 'Charizard', 'Blastoise'].forEach(sp => {
      expect(env.COSTUME_KEEPER_SPECIES.has(sp)).toBe(true);
      expect(env.COLLECTION_SETS).not.toHaveProperty(sp);
    });
  });
  it('NON_EVOLVING_FORMS is seeded with Clone Pikachu only', () => {
    expect(Object.keys(env.NON_EVOLVING_FORMS)).toEqual(['Pikachu']);
    expect([...env.NON_EVOLVING_FORMS.Pikachu]).toEqual(['Clone']);
    expect(env.isFinalStageForm({ name: 'Pikachu', specialForm: 'Clone' })).toBe(true);
    expect(env.isFinalStageForm({ name: 'Pikachu', vivillonPattern: 'Clone' })).toBe(true);
    expect(env.isFinalStageForm({ name: 'Pikachu', specialForm: 'Astronaut' })).toBe(false);
    expect(env.isFinalStageForm({ name: 'Pikachu', specialForm: '' })).toBe(false);
    expect(env.isFinalStageForm({ name: 'Charizard', specialForm: 'Clone' })).toBe(false); // already final
  });
  it("'Clone' passes through normalizeFormString unchanged", () => {
    expect(env.normalizeFormString('Clone')).toBe('Clone');
  });
  it('dex missing-forms does not list Clone (not collection-tracked)', () => {
    expect(env.getMissingForms('Charizard', [{ name: 'Charizard', form: 'Normal' }])).toEqual([]);
    expect(env.getMissingForms('Pikachu', [{ name: 'Pikachu', form: 'Normal' }])).toEqual([]);
  });
});

describe('#172 Set/Import Forms accept Clone where the list has it', () => {
  const env = makeEnv();
  const coll = [
    { stableKey: 'k-zard', name: 'Charizard', cp: 2000, specialForm: '', vivillonPattern: '' },
    { stableKey: 'k-eevee', name: 'Eevee', cp: 500, specialForm: '', vivillonPattern: '' },
    { stableKey: 'k-pika', name: 'Pikachu', cp: 500, specialForm: '', vivillonPattern: '' },
  ];
  it('planFormsImport: Clone → toSet for Charizard and Pikachu, invalid for Eevee', () => {
    const plan = env.planFormsImport([
      { stable_key: 'k-zard', special_form: 'Clone' },
      { stable_key: 'k-eevee', special_form: 'Clone' },
      { stable_key: 'k-pika', special_form: 'Clone' },
    ], coll);
    expect(plan.toSet.map(i => i.key).sort()).toEqual(['k-pika', 'k-zard']);
    expect(plan.invalid.map(i => i.key)).toEqual(['k-eevee']);
  });
  it('Clone round-trips through the override read path (reload keeps it)', () => {
    const e = makeEnv(tag(CHAR, 15, 13, 13, 1, 'Clone'));
    const p = find(e.analyse(toCSV([zard(2500, 15, 13, 13, 1)])).pokemon, 2500);
    expect(p.specialForm).toBe('Clone');
  });
});

describe('#172 Clone Charizard — per-form keeper', () => {
  // IV% 91 / 80 / 60
  const rows = [zard(2600, 15, 13, 13, 1), zard(2400, 12, 12, 12, 2), zard(2200, 9, 9, 9, 3)];
  const allClone = Object.assign({},
    tag(CHAR, 15, 13, 13, 1, 'Clone'), tag(CHAR, 12, 12, 12, 2, 'Clone'), tag(CHAR, 9, 9, 9, 3, 'Clone'));

  it('three Clone Charizard → only the 91% is the keeper, CharizardⓇ91 with a green star', () => {
    const mons = makeEnv(allClone).analyse(toCSV(rows)).pokemon;
    const best = find(mons, 2600);
    expect(isFormKeeper(best)).toBe(true);
    expect(best.nickname).toBe('CharizardⓇ91');
    expect(best.starType).toBe('green');
    expect(isFormKeeper(find(mons, 2400))).toBe(false);
    expect(isFormKeeper(find(mons, 2200))).toBe(false);
    // tagged keeper: Master slot stripped (costume-keeper rule)
    expect(best.slots).not.toContain('M');
  });

  it('untagged Charizards decide exactly as before #172 (regression lock)', () => {
    // Pre-#172 data: Charizard not a costume-keeper species and no Clone in its list.
    const pre = (s) => s.replace(
      "new Set(['Pikachu', 'Pichu', 'Raichu', 'Venusaur', 'Charizard', 'Blastoise'])",
      "new Set(['Pikachu', 'Pichu', 'Raichu'])");
    expect(pre(read('data.js'))).not.toBe(read('data.js')); // the edit really applied
    const pick = (list) => list.map(p => [p.stableKey, p.decision, p.nickname, p.starType, p.slots.slice().sort().join(',')]);
    const now = makeEnv().analyse(toCSV(rows)).pokemon;
    const before = makeEnv({}, pre).analyse(toCSV(rows)).pokemon;
    expect(pick(now)).toEqual(pick(before));
    // and 'None' on every member is the same as untagged
    const allNone = Object.assign({},
      tag(CHAR, 15, 13, 13, 1, 'None'), tag(CHAR, 12, 12, 12, 2, 'None'), tag(CHAR, 9, 9, 9, 3, 'None'));
    expect(pick(makeEnv(allNone).analyse(toCSV(rows)).pokemon)).toEqual(pick(before));
  });

  it('untagged and None members are not stripped of the Master slot', () => {
    const hundo = [zard(3200, 15, 15, 14, 1)];
    const untagged = find(makeEnv().analyse(toCSV(hundo)).pokemon, 3200);
    const none = find(makeEnv(tag(CHAR, 15, 15, 14, 1, 'None')).analyse(toCSV(hundo)).pokemon, 3200);
    expect(untagged.slots).toContain('M');
    expect(none.slots).toContain('M');
    expect(isFormKeeper(untagged)).toBe(false);
    expect(isFormKeeper(none)).toBe(false);
  });
});

describe('#172 Clone Pikachu is final-stage', () => {
  it('terminalEvoFor returns Pikachu for a Clone, Raichu for any other Pikachu', () => {
    const env = makeEnv();
    expect(env.terminalEvoFor({ name: 'Pikachu', form: '', specialForm: 'Clone' })).toBe('Pikachu');
    expect(env.terminalEvoFor({ name: 'Pikachu', form: '', specialForm: 'Astronaut' })).toBe('Raichu');
    expect(env.terminalEvoFor({ name: 'Pikachu', form: '', specialForm: '' })).toBe('Raichu');
  });

  it('Clone keeper nicks PikachuⓇ{IV%}, never Raichu', () => {
    const mons = makeEnv(tag(PIKA, 15, 14, 15, 1, 'Clone')).analyse(toCSV([pika(500, 15, 14, 15, 1)])).pokemon;
    const p = find(mons, 500);
    expect(isFormKeeper(p)).toBe(true);
    expect(p.nickname).toBe('PikachuⓇ98');
    expect(p.nickname).not.toContain('Raichu');
    expect(p.evolvedNameG).toBe('');
    expect(p.targetEvo || '').toBe('');
  });

  it('holds no league slot even at Rank % (G) 99, and a normal Pikachu with a lower rank still wins GL', () => {
    // Clone: IV 86.7 (< 90 so Master would not have claimed it first), Rank % (G) 99.
    // Normal: Rank % (G) 92 — without #172 the Clone's 99 would take the Raichu GL slot.
    const rows = [pika(900, 11, 14, 14, 1, { g: '99.0' }), pika(880, 10, 14, 13, 2, { g: '92.0' })];
    const mons = makeEnv(tag(PIKA, 11, 14, 14, 1, 'Clone')).analyse(toCSV(rows)).pokemon;
    const clone = find(mons, 900), normal = find(mons, 880);
    expect(holdsLeagueSlot(clone)).toBe(false);
    expect(clone.nickname).toBe('PikachuⓇ87');
    expect(isFormKeeper(clone)).toBe(true);
    expect(normal.slots).toContain('G');
    expect(normal.nickname).toMatch(/^RaichuⒼ/);
  });

  it('a high-IV Clone never takes Master from a real candidate', () => {
    const rows = [pika(600, 15, 15, 15, 1), pika(590, 14, 14, 14, 2)];
    const mons = makeEnv(tag(PIKA, 15, 15, 15, 1, 'Clone')).analyse(toCSV(rows)).pokemon;
    const clone = find(mons, 600);
    expect(holdsLeagueSlot(clone)).toBe(false);
    expect(clone.slots).not.toContain('best_overall');
    expect(clone.nickname).not.toContain('Raichu');
  });

  it('no G→Raichu hint on the row', () => {
    const env = makeEnv(tag(PIKA, 11, 14, 14, 1, 'Clone'));
    const mons = env.analyse(toCSV([pika(900, 11, 14, 14, 1, { g: '99.0' }), pika(880, 10, 14, 13, 2, { g: '92.0' })])).pokemon;
    expect(env.buildRow(find(mons, 900))).not.toContain('Raichu');
    // control: the normal Pikachu's row does mention Raichu
    expect(env.buildRow(find(mons, 880))).toContain('Raichu');
  });

  it('a non-Clone costume (Astronaut) is unchanged: RaichuⓇ…', () => {
    const mons = makeEnv(tag(PIKA, 15, 14, 15, 1, 'Astronaut')).analyse(toCSV([pika(500, 15, 14, 15, 1)])).pokemon;
    expect(find(mons, 500).nickname).toBe('RaichuⓇ98');
  });
});

describe('#172 NON_EVOLVING_FORMS drives every behaviour (fake form)', () => {
  // A made-up costume added to the list — no engine change — must behave exactly like Clone.
  const FAKE = 'Test Never Evolves';
  const withFake = (s) => {
    const out = s.replace("Pikachu: new Set(['Clone'])", `Pikachu: new Set(['Clone', '${FAKE}'])`);
    if (out === s) throw new Error('NON_EVOLVING_FORMS seed not found in data.js');
    return out;
  };
  const rows = [pika(900, 11, 14, 14, 1, { g: '99.0' }), pika(880, 10, 14, 13, 2, { g: '92.0' })];
  const env = makeEnv(tag(PIKA, 11, 14, 14, 1, FAKE), withFake);
  const mons = env.analyse(toCSV(rows)).pokemon;
  const p = find(mons, 900);

  it('evo target: none (terminalEvoFor → Pikachu, no evolvedName*)', () => {
    expect(env.isFinalStageForm(p)).toBe(true);
    expect(env.terminalEvoFor(p)).toBe('Pikachu');
    expect([p.evolvedNameG, p.evolvedNameU, p.evolvedNameL]).toEqual(['', '', '']);
  });
  it('no league slot, and the normal Pikachu still wins GL', () => {
    expect(holdsLeagueSlot(p)).toBe(false);
    expect(find(mons, 880).slots).toContain('G');
  });
  it('nick is PikachuⓇ{IV%}', () => {
    expect(p.nickname).toBe('PikachuⓇ87');
  });
  it('no G→Raichu hint', () => {
    expect(env.buildRow(p)).not.toContain('Raichu');
  });
  it('without the list entry the same costume evolves as before (control)', () => {
    const plain = makeEnv(tag(PIKA, 11, 14, 14, 1, FAKE)).analyse(toCSV(rows)).pokemon;
    expect(find(plain, 900).nickname).toMatch(/^Raichu/);
  });
});
