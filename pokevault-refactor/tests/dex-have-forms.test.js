'use strict';
// Tests for issue #199 — Dex Have view by form (expandable form lines, forms badge, per-form
// Trade, "held as Scatterbug") and the copy-as-text Missing and Available-to-trade lists.

const { load: loadDex } = require('./dex-forms-loader');

let seq = 0;
const mon = (o) => ({
  name: o.name || '', pokeNum: String(o.pokeNum), form: o.form || '', specialForm: o.specialForm, vivillonPattern: o.vivillonPattern,
  isShiny: !!o.isShiny, isLucky: !!o.isLucky, isDynamax: !!o.isDynamax, isGigantamax: !!o.isGigantamax,
  isHundo: !!o.isHundo, isFavorite: !!o.isFavorite, suggestStar: !!o.suggestStar,
  rankPctL: 0, rankPctG: 0, rankPctU: 0, rankPctM: 0,
  cp: o.cp || 500 + (seq++), decision: 'review', slots: o.keeper ? ['collection'] : [],
  stableKey: String(o.pokeNum) + '|' + (seq++), ivAvg: o.iv || 50, nickname: 'x', idx: 0,
});
// Vivillon line keepers are decided across the line (#197); in these tests the keeper is marked by hand.
const viv = (form, o = {}) => mon({ name: 'Vivillon', pokeNum: 666, specialForm: form, ...o });
const bug = (form, o = {}) => mon({ name: 'Scatterbug', pokeNum: 664, specialForm: form, ...o });

const SPECIES = [
  { pokedex_number: 664, name: 'Scatterbug', category: 'Regular', type1: 'Bug', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 665, name: 'Spewpa', category: 'Regular', type1: 'Bug', evolves_from: 664, is_in_go: true },
  { pokedex_number: 666, name: 'Vivillon', category: 'Regular', type1: 'Bug', type2: 'Flying', evolves_from: 665, is_in_go: true },
  { pokedex_number: 676, name: 'Furfrou', category: 'Regular', type1: 'Normal', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 741, name: 'Squawkabilly', category: 'Regular', type1: 'Normal', type2: 'Flying', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 1, name: 'Bulbasaur', category: 'Regular', type1: 'Grass', type2: 'Poison', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 487, name: 'Giratina', category: 'Legendary', type1: 'Ghost', type2: 'Dragon', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 649, name: 'Genesect', category: 'Mythical', type1: 'Bug', type2: 'Steel', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 1008, name: 'Miraidon', category: 'Legendary', type1: 'Electric', type2: 'Dragon', evolves_from: null, is_in_go: false },
  { pokedex_number: 448, name: 'Lucario', category: 'Regular', type1: 'Fighting', type2: 'Steel', evolves_from: null, is_in_go: true, is_shiny_available: false },
];

function setup(pokemon, opts = {}) {
  const m = loadDex();
  m.setAllSpecies(SPECIES);
  m.setAllPokemon(pokemon);
  Object.entries(opts).forEach(([k, v]) => m['set' + k](v));
  return m;
}
const rowsOf = m => m.computeDexHave(m.applyDexFilters(SPECIES)).sections.flatMap(sec => sec.rows);
const rowFor = (m, name) => rowsOf(m).find(r => r.s.name === name) || null;
const lineFor = (row, form) => row.formInfo.lines.find(l => l.form === form) || null;
function renderHave(m) {
  const body = { innerHTML: '' };
  m.renderDexHaveView(body, m.applyDexFilters(SPECIES));
  return body.innerHTML;
}
const trade = m => m.buildDexTradeText(m.applyDexFilters(SPECIES));
const missingText = m => m.buildDexMissingText(m.applyDexFilters(SPECIES));

describe('#199 Have view — form lines', () => {
  it('1. three tracked forms -> one line per form, species total = sum of the lines', () => {
    const m = setup([
      viv('Polar', { keeper: true }), viv('Polar'), viv('Marine', { keeper: true }),
      viv('Garden', { keeper: true }), viv('Garden'), viv('Garden'),
    ]);
    const r = rowFor(m, 'Vivillon');
    expect(r.formInfo.lines.map(l => [l.form, l.count])).toEqual([['Garden', 3], ['Marine', 1], ['Polar', 2]]);
    expect(r.count).toBe(6);
    expect(r.formInfo.lines.reduce((t, l) => t + l.count, 0)).toBe(r.count);
  });

  it('2. lines follow the app form order (COLLECTION_SETS) and carry lucky and starred counts', () => {
    const m = setup([viv('Polar', { isLucky: true }), viv('Polar', { suggestStar: true, isFavorite: true, keeper: true })]);
    const l = lineFor(rowFor(m, 'Vivillon'), 'Polar');
    expect(l.luckyCount).toBe(1);
    expect(l.starCount).toBe(1);
  });

  it('3. forms badge counts the tracked forms this species holds: forms 3/20', () => {
    const m = setup([viv('Polar'), viv('Marine'), viv('Garden'), viv('Garden')]);
    const r = rowFor(m, 'Vivillon');
    expect(r.formInfo.owned).toBe(3);
    expect(r.formInfo.total).toBe(20);
    expect(renderHave(m)).toContain('forms 3/20');
  });

  it('4. untagged members get a "Form not set" line with no spares counted', () => {
    const m = setup([viv('Polar', { keeper: true }), viv(undefined), viv('Unknown')]);
    const r = rowFor(m, 'Vivillon');
    const unset = lineFor(r, m.DEX_FORM_NOT_SET);
    expect(unset.count).toBe(2);
    expect(unset.tradeCount).toBe(0);
    expect(r.formInfo.owned).toBe(1);
  });

  it('5. SPECIES_FORMS species (Giratina) get form lines too, from the Pokégenie Form column', () => {
    const m = setup([
      mon({ name: 'Giratina', pokeNum: 487, form: 'Altered' }),
      mon({ name: 'Giratina', pokeNum: 487, form: 'Altered' }),
      mon({ name: 'Giratina', pokeNum: 487, form: 'Origin' }),
    ]);
    const r = rowFor(m, 'Giratina');
    expect(r.formInfo.lines.map(l => [l.form, l.count])).toEqual([['Altered', 2], ['Origin', 1]]);
    expect(r.formInfo.total).toBe(2);
  });
});

describe('#199 Have view — per-form Trade', () => {
  it('6. a form\'s Trade excludes its keeper and counts the spares', () => {
    const m = setup([
      viv('Polar', { keeper: true }), viv('Polar'), viv('Polar'),
      viv('Marine', { keeper: true }),
    ]);
    const r = rowFor(m, 'Vivillon');
    expect(lineFor(r, 'Polar').tradeCount).toBe(2);
    expect(lineFor(r, 'Marine').tradeCount).toBe(0);
    expect(r.tradeCount).toBe(2); // species Trade = sum of form lines
  });

  it('7. a grey-star (sub-90) collection keeper is still not a spare', () => {
    const keeper = viv('Polar', { keeper: true });
    keeper.starType = 'grey';
    const m = setup([keeper, viv('Polar')]);
    expect(lineFor(rowFor(m, 'Vivillon'), 'Polar').tradeCount).toBe(1);
  });

  it('8. luckies and starred members are never spares', () => {
    const m = setup([
      viv('Polar', { keeper: true }), viv('Polar', { isLucky: true }),
      viv('Polar', { suggestStar: true }), viv('Polar'),
    ]);
    expect(lineFor(rowFor(m, 'Vivillon'), 'Polar').tradeCount).toBe(1);
  });
});

describe('#199 Have view — best held as an earlier stage', () => {
  it('9. best Polar is a Scatterbug -> Vivillon Polar line says held as Scatterbug and counts the Vivillons as spares', () => {
    const m = setup([bug('Polar', { keeper: true, iv: 90 }), viv('Polar', { iv: 80 }), viv('Polar', { iv: 70 })]);
    const l = lineFor(rowFor(m, 'Vivillon'), 'Polar');
    expect(l.heldAs).toBe('Scatterbug');
    expect(l.heldEarlier).toBe(true);
    expect(l.count).toBe(2);
    expect(l.tradeCount).toBe(2);
    expect(renderHave(m)).toContain('held as Scatterbug');
  });

  it('10. a form held ONLY as an earlier stage shows on the Vivillon row as ×0, held as Scatterbug', () => {
    const m = setup([bug('Polar', { keeper: true }), viv('Marine', { keeper: true })]);
    const r = rowFor(m, 'Vivillon');
    const l = lineFor(r, 'Polar');
    expect(l).not.toBeNull();
    expect(l.count).toBe(0);
    expect(l.heldEarlier).toBe(true);
    expect(r.formInfo.owned).toBe(1); // the badge counts Vivillon's own forms only
  });

  it('11. Scatterbug row: a form whose keeper is a Vivillon says held as Vivillon (not an earlier stage)', () => {
    const m = setup([bug('Polar'), viv('Polar', { keeper: true })]);
    const l = lineFor(rowFor(m, 'Scatterbug'), 'Polar');
    expect(l.heldAs).toBe('Vivillon');
    expect(l.heldEarlier).toBe(false);
    expect(l.tradeCount).toBe(1);
    // and the Vivillon row holds its own keeper, so no "held as" there
    expect(lineFor(rowFor(m, 'Vivillon'), 'Polar').heldAs).toBeNull();
  });

  it('12. the keeper on the same species -> no "held as"', () => {
    const m = setup([viv('Polar', { keeper: true }), viv('Polar')]);
    expect(lineFor(rowFor(m, 'Vivillon'), 'Polar').heldAs).toBeNull();
  });

  it('13. shiny qualifier: a non-shiny Scatterbug keeper adds no ×0 line to the shiny Vivillon row', () => {
    const m = setup([bug('Polar', { keeper: true }), viv('Marine', { keeper: true, isShiny: true })], { DexQualShiny: true });
    expect(lineFor(rowFor(m, 'Vivillon'), 'Polar')).toBeNull();
  });
});

describe('#199 Have view — species with no tracked forms (regression lock)', () => {
  it('14. Bulbasaur renders exactly as before: one row, no badge, no form lines', () => {
    const m = setup([mon({ name: 'Bulbasaur', pokeNum: 1 }), mon({ name: 'Bulbasaur', pokeNum: 1, isLucky: true })]);
    const html = renderHave(m);
    const r = rowFor(m, 'Bulbasaur');
    expect(r.formInfo).toBeNull();
    expect(r.tradeCount).toBe(1);
    expect(html).toBe(`<div class="dex-cat-section"><div class="dex-row">
  <div class="dex-row-main">
    <span class="dex-num">#001</span>
    <button class="dex-name-link" onclick="dexNavigate('Bulbasaur')">Bulbasaur</button>
    <span class="dex-types">Grass/Poison</span>
    <span class="dex-count">×2</span><span class="dex-lucky">🍀1</span><span class="dex-trade">Trade: 1</span>
  </div>
</div></div>`);
  });

  it('15. Solo / Spares on a no-forms species still filter on the species count', () => {
    const pk = [mon({ name: 'Bulbasaur', pokeNum: 1 }), mon({ name: 'Bulbasaur', pokeNum: 1 })];
    expect(rowFor(setup(pk, { DexSolo: true }), 'Bulbasaur')).toBeNull();
    expect(rowFor(setup(pk, { DexSpare: true }), 'Bulbasaur')).not.toBeNull();
  });
});

describe('#199 Have view — qualifiers apply per form line', () => {
  const pk = () => [
    viv('Polar', { keeper: true }), viv('Polar', { isShiny: true }),
    viv('Marine', { isLucky: true, keeper: true }), viv('Garden', { isHundo: true }),
  ];
  it('16. shiny -> only the shiny Polar line', () => {
    const r = rowFor(setup(pk(), { DexQualShiny: true }), 'Vivillon');
    expect(r.formInfo.lines.map(l => [l.form, l.count])).toEqual([['Polar', 1]]);
  });
  it('17. lucky -> only the lucky Marine line', () => {
    const r = rowFor(setup(pk(), { DexQualLucky: true }), 'Vivillon');
    expect(r.formInfo.lines.map(l => [l.form, l.count])).toEqual([['Marine', 1]]);
  });
  it('18. hundo -> only the hundo Garden line', () => {
    const r = rowFor(setup(pk(), { DexQualHundo: true }), 'Vivillon');
    expect(r.formInfo.lines.map(l => [l.form, l.count])).toEqual([['Garden', 1]]);
  });
  it('19. Solo shows Vivillon ×4 by its single-copy form lines (Polar ×2 hidden)', () => {
    const m = setup(pk(), { DexSolo: true });
    const r = rowFor(m, 'Vivillon');
    expect(r).not.toBeNull();
    expect(r.visibleLines.map(l => l.form)).toEqual(['Garden', 'Marine']);
    expect(renderHave(m)).toContain('▾ forms 3/20'); // lines open by default under a line filter
  });
  it('20. Spares shows only Polar ×2', () => {
    const r = rowFor(setup(pk(), { DexSpare: true }), 'Vivillon');
    expect(r.visibleLines.map(l => l.form)).toEqual(['Polar']);
  });
  it('21. Excl. Lucky hides an all-lucky form line; Excl. Keeps hides lines with nothing to trade', () => {
    expect(rowFor(setup(pk(), { DexExcludeLucky: true }), 'Vivillon').visibleLines.map(l => l.form))
      .toEqual(['Garden', 'Polar']);
    // Polar: one keeper + the species' shiny keeper -> nothing to trade
    expect(rowFor(setup(pk(), { DexExcludeKeeps: true }), 'Vivillon').visibleLines.map(l => l.form))
      .toEqual(['Garden']);
  });
  it('22. a forms species with no line left after Solo is not listed', () => {
    const m = setup([viv('Polar'), viv('Polar')], { DexSolo: true });
    expect(rowFor(m, 'Vivillon')).toBeNull();
  });
  it('23. lines start closed with no line filter on', () => {
    const html = renderHave(setup(pk()));
    expect(html).toContain('▸ forms 3/20');
    expect(html).toContain('id="dex-forms-666" style="display:none"');
  });
});

describe('#199 Copy trade list', () => {
  it('24. lists forms with spares only, with their counts, in the app\'s form names', () => {
    const m = setup([
      viv('Polar', { keeper: true }), viv('Polar'), viv('Polar'),
      viv('Marine', { keeper: true }),
      mon({ name: 'Furfrou', pokeNum: 676, specialForm: 'Heart', keeper: true }),
      mon({ name: 'Furfrou', pokeNum: 676, specialForm: 'Heart' }),
      mon({ name: 'Bulbasaur', pokeNum: 1 }), mon({ name: 'Bulbasaur', pokeNum: 1 }),
    ]);
    expect(trade(m).split('\n')).toEqual(['Bulbasaur ×2', 'Furfrou – Heart ×1', 'Vivillon – Polar ×2']);
  });

  it('25. spares held as an earlier stage keeper are listed; untagged ones are not', () => {
    const m = setup([bug('Polar', { keeper: true }), viv('Polar'), viv(undefined)]);
    expect(trade(m)).toBe('Vivillon – Polar ×1');
  });

  it('26. follows the active filters (Solo)', () => {
    const m = setup([
      viv('Polar', { keeper: true }), viv('Polar'),
      bug('Marine', { keeper: true }), viv('Marine'),
    ], { DexSolo: true });
    expect(trade(m)).toBe('Vivillon – Marine ×1');
  });

  it('27. nothing to trade -> empty text', () => {
    expect(trade(setup([viv('Polar', { keeper: true })]))).toBe('');
  });
});

describe('#199 Copy missing list', () => {
  it('28. same entries as the view: missing species by name, missing forms as Species – Form', () => {
    const forms = ['Green Plumage', 'Yellow Plumage', 'White Plumage'];
    const pk = [
      ...forms.map(f => mon({ name: 'Squawkabilly', pokeNum: 741, specialForm: f })),
      ...['Altered', 'Origin'].map(f => mon({ name: 'Giratina', pokeNum: 487, form: f })),
      ...['Natural','Star','Diamond','Debutante','Matron','Dandy','La Reine','Kabuki','Pharaoh']
        .map(f => mon({ name: 'Furfrou', pokeNum: 676, specialForm: f })),
    ];
    const m = setup(pk, { DexView: 'missing' });
    const lines = missingText(m).split('\n');
    expect(lines).toContain('Squawkabilly – Blue Plumage');
    expect(lines).toContain('Furfrou – Heart');
    expect(lines).toContain('Bulbasaur');
    expect(lines).not.toContain('Giratina');
    // same entries as the view with ✨ Available only on, minus its not-in-GO rows
    m.setDexShinyAvailOnly(true);
    const { missing } = m.computeDexMissing(m.applyDexFilters(SPECIES));
    m.setDexShinyAvailOnly(false);
    const names = new Set(lines.map(l => l.split(' – ')[0]));
    expect(names).toEqual(new Set(missing.filter(s => s.is_in_go).map(s => s.name)));
  });

  it('29. ✗ Evolvable on: no entry for a form an earlier stage holds, and none for an owned form', () => {
    const pk = [
      bug('Polar', { keeper: true }),
      viv('Marine', { keeper: true }),
    ];
    const m = setup(pk, { DexView: 'missing', DexExcludeEvolvable: true });
    const lines = missingText(m).split('\n');
    expect(lines).not.toContain('Vivillon – Polar');
    expect(lines).not.toContain('Vivillon – Marine');
    expect(lines).toContain('Vivillon – Garden');
    // without ✗ Evolvable the evolvable Polar is listed
    const m2 = setup(pk, { DexView: 'missing' });
    expect(missingText(m2).split('\n')).toContain('Vivillon – Polar');
  });

  it('30. shiny qualifier: only forms missing a shiny', () => {
    const m = setup([
      mon({ name: 'Giratina', pokeNum: 487, form: 'Altered', isShiny: true }),
      mon({ name: 'Giratina', pokeNum: 487, form: 'Origin' }),
    ], { DexView: 'missing', DexQualShiny: true, DexCat: 'Legendary' });
    expect(missingText(m)).toBe('Giratina – Origin');
  });

  it('31. ✨ Available only drops forms that can\'t be obtained (Fancy, Poké Ball)', () => {
    const m = setup([viv('Polar')], { DexView: 'missing', DexShinyAvailOnly: true });
    const lines = missingText(m).split('\n');
    expect(lines).not.toContain('Vivillon – Fancy');
    expect(lines).not.toContain('Vivillon – Poké Ball');
    expect(lines).toContain('Vivillon – Marine');
  });

  it('32. leaves out species that are not in GO, though the view lists them', () => {
    const m = setup([], { DexView: 'missing' });
    const { missing } = m.computeDexMissing(m.applyDexFilters(SPECIES));
    expect(missing.map(s => s.name)).toContain('Miraidon');
    expect(missingText(m).split('\n')).not.toContain('Miraidon');
  });

  it('33. leaves out Vivillon and Scatterbug Fancy and Poké Ball without ✨ Available only on', () => {
    const m = setup([viv('Polar'), bug('Polar')], { DexView: 'missing' });
    const lines = missingText(m).split('\n');
    ['Vivillon', 'Scatterbug'].forEach(sp => {
      expect(lines).not.toContain(`${sp} – Fancy`);
      expect(lines).not.toContain(`${sp} – Poké Ball`);
      expect(lines).toContain(`${sp} – Marine`);
    });
    // the view itself still lists them
    const { missingFormsByNum } = m.computeDexMissing(m.applyDexFilters(SPECIES));
    expect(missingFormsByNum.get(666)).toContain('Fancy');
  });

  it('34. Shiny on: leaves out a species with no shiny in GO', () => {
    const m = setup([], { DexView: 'missing', DexQualShiny: true });
    const lines = missingText(m).split('\n');
    expect(lines).not.toContain('Lucario');
    expect(lines).toContain('Bulbasaur');
  });

  it('35. a species left with no forms after that is not listed', () => {
    const others = ['Archipelago','Continental','Elegant','Garden','High Plains','Icy Snow','Jungle','Marine',
      'Meadow','Modern','Monsoon','Ocean','Polar','River','Sandstorm','Savanna','Sun','Tundra'];
    const m = setup(others.map(f => viv(f)), { DexView: 'missing' });
    expect(missingText(m).split('\n').some(l => l.startsWith('Vivillon'))).toBe(false);
  });

  it('36. Genesect\'s no-drive slot copies as "No drive"', () => {
    const g = (f, o = {}) => mon({ name: 'Genesect', pokeNum: 649, specialForm: f, ...o });
    const m = setup([g('Burn'), g('Chill'), g('Douse'), g('Shock')], { DexView: 'missing' });
    expect(missingText(m).split('\n')).toContain('Genesect – No drive');
    const m2 = setup([g('None', { keeper: true }), g('None'), g('None'), g('Burn', { keeper: true })]);
    expect(trade(m2)).toBe('Genesect – No drive ×2');
  });
});
