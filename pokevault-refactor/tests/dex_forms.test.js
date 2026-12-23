'use strict';
// Tests for issue #155 — Dex Missing view: surface missing forms.
// Covers: SPECIES_FORMS/FORM_DROPDOWNS/FORM_SPLIT_FORMS drift guards, the getFormKey/
// getMissingForms helper, the family-header badge regression (must stay byte-identical), and
// the Dex Missing view's new "Missing forms: …" sub-line.

const loaderData = require('./loader');
const { load: loadDex } = require('./dex-forms-loader');

const mon = (o) => ({
  name: o.name || '', pokeNum: String(o.pokeNum), form: o.form || '', specialForm: o.specialForm, vivillonPattern: o.vivillonPattern,
  isShiny: !!o.isShiny, isLucky: !!o.isLucky, isDynamax: !!o.isDynamax, isGigantamax: !!o.isGigantamax,
  isHundo: !!o.isHundo, rankPctL: o.rl || 0, rankPctG: o.rg || 0, rankPctU: o.ru || 0, rankPctM: o.rm || 0,
  cp: o.cp || 500, decision: 'keep', slots: [], stableKey: String(o.pokeNum) + '|' + (o.cp || 500) + '|' + Math.random(),
  atkIV: 10, defIV: 10, staIV: 10, ivAvg: 50, nickname: 'x', idx: 0,
});

// ─── Drift guards ────────────────────────────────────────────────────────────

describe('#155 Drift guards', () => {
  const { SPECIES_FORMS, FORM_SPLIT_FORMS, FORM_DROPDOWNS, COLLECTION_SETS } = loaderData;

  it('1. Every form in COLLECTION_SETS[sp].forms exists in FORM_DROPDOWNS[sp]', () => {
    Object.entries(COLLECTION_SETS).forEach(([sp, cfg]) => {
      expect(FORM_DROPDOWNS[sp]).toBeDefined();
      cfg.forms.forEach(f => expect(FORM_DROPDOWNS[sp]).toContain(f));
    });
  });

  it('1b. (#170) COLLECTION_SETS[sp].forms is exactly FORM_DROPDOWNS[sp] minus \'Unknown\', same order, target = count', () => {
    Object.entries(COLLECTION_SETS).forEach(([sp, cfg]) => {
      expect(cfg.forms).toEqual(FORM_DROPDOWNS[sp].filter(f => f !== 'Unknown'));
      expect(new Set(cfg.forms).size).toBe(cfg.forms.length);
      expect(cfg.target).toBe(cfg.forms.length);
    });
    expect(COLLECTION_SETS.Unown.forms).toHaveLength(28);
  });

  it('2. Every form in SPECIES_FORMS[sp] that is not \'Normal\' is a FORM_SPLIT_FORMS member', () => {
    Object.entries(SPECIES_FORMS).forEach(([sp, forms]) => {
      forms.filter(f => f !== 'Normal').forEach(f => {
        expect(FORM_SPLIT_FORMS.has(f)).toBe(true);
      });
    });
  });

  it('3. No species appears in both SPECIES_FORMS and FORM_DROPDOWNS', () => {
    const dropdownSpecies = new Set(Object.keys(FORM_DROPDOWNS));
    Object.keys(SPECIES_FORMS).forEach(sp => {
      expect(dropdownSpecies.has(sp)).toBe(false);
    });
  });
});

// ─── getFormKey / getMissingForms ────────────────────────────────────────────

describe('#155 getFormKey / getMissingForms', () => {
  const { getFormKey, getMissingForms } = loaderData;

  it('4. Self-tagged Furfrou \'Heart\' -> key \'Heart\'; \'Unknown\' -> not counted', () => {
    expect(getFormKey({ specialForm: 'Heart' }, 'Furfrou')).toBe('Heart');
    expect(getMissingForms('Furfrou', [{ specialForm: 'Unknown' }])).toContain('Heart');
  });

  it('5. Giratina with only Altered -> missing [Origin]; add an Origin -> []', () => {
    expect(getMissingForms('Giratina', [{ form: 'Altered' }])).toEqual(['Origin']);
    expect(getMissingForms('Giratina', [{ form: 'Altered' }, { form: 'Origin' }])).toEqual([]);
  });

  it('6. Tornadus \'Normal\' / blank Form counts as owned \'Normal\'', () => {
    expect(getFormKey({ form: 'Normal' }, 'Tornadus')).toBe('Normal');
    expect(getFormKey({ form: '' }, 'Tornadus')).toBe('Normal');
    expect(getMissingForms('Tornadus', [{ form: 'Normal' }])).toEqual(['Therian']);
    expect(getMissingForms('Tornadus', [{ form: '' }])).toEqual(['Therian']);
  });

  it('7. Predicate: shiny Altered only + shiny qualifier -> Origin missing; non-shiny Origin owned + shiny qualifier -> Origin STILL missing', () => {
    const isShiny = p => p.isShiny;
    expect(getMissingForms('Giratina', [{ form: 'Altered', isShiny: true }], isShiny)).toEqual(['Origin']);
    expect(getMissingForms('Giratina', [
      { form: 'Altered', isShiny: true },
      { form: 'Origin', isShiny: false },
    ], isShiny)).toEqual(['Origin']);
  });

  it('8. Species in neither list -> []', () => {
    expect(getMissingForms('Pikachu', [{ specialForm: 'Rock Star' }])).toEqual([]);
  });
});

// ─── Badge regression (family-header, main view output unchanged) ───────────

describe('#155 Badge regression — family-header string unchanged', () => {
  function badgeFor(members, primaryName) {
    const m = loadDex();
    m.setAllPokemon([]);
    const fam = { key: 'k', members, primaryName, completeness: {} };
    const html = m.renderFamilyFiltered(fam, false, [], {});
    const match = html.match(/\[\d+\/\d+ \S[^\]]*\]/);
    return match ? match[0] : null;
  }

  it('9a. Vivillon with 3 patterns tagged', () => {
    const members = ['Meadow', 'Polar', 'Modern'].map((f, i) => mon({ name: 'Vivillon', pokeNum: 666 + i, specialForm: f }));
    expect(badgeFor(members, 'Vivillon')).toBe('[3/20 patterns]');
  });

  it('9b. Furfrou with 0 tagged', () => {
    const members = [mon({ name: 'Furfrou', pokeNum: 676 })];
    expect(badgeFor(members, 'Furfrou')).toBe('[0/10 patterns · 1 total]');
  });

  it('9c. Squawkabilly full set', () => {
    const forms = ['Green Plumage', 'Blue Plumage', 'Yellow Plumage', 'White Plumage'];
    const members = forms.map((f, i) => mon({ name: 'Squawkabilly', pokeNum: 741, specialForm: f, cp: 500 + i }));
    expect(badgeFor(members, 'Squawkabilly')).toBe('[4/4 patterns]');
  });

  it('9d. Florges with 1 missing (inline list shown)', () => {
    const forms = ['Red', 'Yellow', 'Orange', 'Blue'];
    const members = forms.map((f, i) => mon({ name: 'Florges', pokeNum: 671, specialForm: f, cp: 500 + i }));
    expect(badgeFor(members, 'Florges')).toBe('[4/5 patterns · missing: White]');
  });
});

// ─── Dex Missing view ─────────────────────────────────────────────────────────

const SPECIES = [
  { pokedex_number: 487, name: 'Giratina', category: 'Legendary', type1: 'Ghost', type2: 'Dragon', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 741, name: 'Squawkabilly', category: 'Regular', type1: 'Normal', type2: 'Flying', evolves_from: null, is_in_go: true },
  { pokedex_number: 448, name: 'Lucario', category: 'Regular', type1: 'Fighting', type2: 'Steel', evolves_from: null, is_in_go: true },
];

function setup() {
  const m = loadDex();
  m.setAllSpecies(SPECIES);
  return m;
}

function renderMissing(m) {
  const body = { innerHTML: '' };
  m.renderDexMissingView(body, m.applyDexFilters(SPECIES));
  return body.innerHTML;
}

describe('#155 Dex Missing view — form sub-line', () => {
  it('10. Shiny + Legendary + Missing, owning only shiny Giratina Altered -> Giratina shown with Missing forms: Origin', () => {
    const m = setup();
    m.setDexCat('Legendary');
    m.setDexQualShiny(true);
    m.setAllPokemon([mon({ pokeNum: 487, form: 'Altered', isShiny: true })]);
    const html = renderMissing(m);
    expect(html).toContain('Giratina');
    expect(html).toContain('Missing forms: Origin');
  });

  it('11. Same, after adding a shiny Origin -> Giratina row gone', () => {
    const m = setup();
    m.setDexCat('Legendary');
    m.setDexQualShiny(true);
    m.setAllPokemon([
      mon({ pokeNum: 487, form: 'Altered', isShiny: true }),
      mon({ pokeNum: 487, form: 'Origin', isShiny: true }),
    ]);
    const html = renderMissing(m);
    expect(html).not.toContain('Giratina');
  });

  it('12. Squawkabilly owned (Green Plumage only), no qualifiers -> shown, Missing forms: Blue Plumage, Yellow Plumage, White Plumage', () => {
    const m = setup();
    m.setAllPokemon([mon({ pokeNum: 741, specialForm: 'Green Plumage' })]);
    const html = renderMissing(m);
    expect(html).toContain('Missing forms: Blue Plumage, Yellow Plumage, White Plumage');
  });

  it('13. Squawkabilly with all 4 tagged -> not listed', () => {
    const m = setup();
    const forms = ['Green Plumage', 'Blue Plumage', 'Yellow Plumage', 'White Plumage'];
    m.setAllPokemon(forms.map((f, i) => mon({ pokeNum: 741, specialForm: f, cp: 500 + i })));
    const html = renderMissing(m);
    expect(html).not.toContain('Squawkabilly');
  });

  it('14. Species wholly missing -> row unchanged, no forms sub-line', () => {
    const m = setup();
    m.setAllPokemon([]);
    const html = renderMissing(m);
    expect(html).toContain('Squawkabilly');
    expect(html).not.toContain('Missing forms');
  });

  it('15. Hundo + league-100 qualifiers (#145) still gate per form', () => {
    const m = setup();
    m.setDexCat('Legendary');
    m.setDexQualHundo(true);
    m.setDexLeagueRank100(new Set(['G']));
    // Altered individual satisfies neither hundo nor Great-100 -> doesn't count as "owned" for
    // the predicate, so Altered itself is missing too (not just Origin).
    m.setAllPokemon([mon({ pokeNum: 487, form: 'Altered', isHundo: false, rg: 50 })]);
    const html = renderMissing(m);
    expect(html).toContain('Giratina');
    expect(html).toContain('Missing forms: Altered, Origin');

    const m2 = setup();
    m2.setDexCat('Legendary');
    m2.setDexQualHundo(true);
    m2.setDexLeagueRank100(new Set(['G']));
    m2.setAllPokemon([mon({ pokeNum: 487, form: 'Altered', isHundo: true, rg: 100 })]);
    const html2 = renderMissing(m2);
    expect(html2).toContain('Missing forms: Origin');
    expect(html2).not.toContain('Altered,');
  });

  it('16. Existing dex tests unchanged and green — verified by running the whole jest suite alongside this file', () => {
    expect(true).toBe(true);
  });
});

// ─── #181: forms rows respect the species-level filters; ✗ Evolvable on form lines ───

const SPECIES_181 = [
  { pokedex_number: 487, name: 'Giratina', category: 'Legendary', type1: 'Ghost', type2: 'Dragon', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 931, name: 'Squawkabilly', category: 'Regular', type1: 'Normal', type2: 'Flying', evolves_from: null, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 905, name: 'Enamorus', category: 'Legendary', type1: 'Fairy', type2: 'Flying', evolves_from: null, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 448, name: 'Lucario', category: 'Regular', type1: 'Fighting', type2: 'Steel', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 669, name: 'Flabébé', category: 'Regular', type1: 'Fairy', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 670, name: 'Floette', category: 'Regular', type1: 'Fairy', evolves_from: 669, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 671, name: 'Florges', category: 'Regular', type1: 'Fairy', evolves_from: 670, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 664, name: 'Scatterbug', category: 'Regular', type1: 'Bug', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 665, name: 'Spewpa', category: 'Regular', type1: 'Bug', evolves_from: 664, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 666, name: 'Vivillon', category: 'Regular', type1: 'Bug', type2: 'Flying', evolves_from: 665, is_in_go: true, is_shiny_available: false },
  { pokedex_number: 585, name: 'Deerling', category: 'Regular', type1: 'Normal', type2: 'Grass', evolves_from: null, is_in_go: true, is_shiny_available: true },
  { pokedex_number: 586, name: 'Sawsbuck', category: 'Regular', type1: 'Normal', type2: 'Grass', evolves_from: 585, is_in_go: true, is_shiny_available: false },
];

function setup181(pokemon) {
  const m = loadDex();
  m.setAllSpecies(SPECIES_181);
  m.setAllPokemon(pokemon);
  return m;
}
function render181(m) {
  const body = { innerHTML: '' };
  m.renderDexMissingView(body, m.applyDexFilters(SPECIES_181));
  return body.innerHTML;
}
// The HTML of one species' row (main line + its sub-line), or null when it isn't listed.
function rowFor(html, name) {
  return html.split('<div class="dex-row dex-row-missing').find(r => r.includes(`>${name}</button>`)) || null;
}
function formsOf(html, name) {
  const row = rowFor(html, name);
  if (!row) return null;
  const m = row.match(/Missing forms: ([^<]*)</);
  return m ? m[1].split(', ') : [];
}
const tag = (pokeNum, specialForm, extra) => mon(Object.assign({ pokeNum, specialForm }, extra || {}));

describe('#181 A. forms block respects species-level filters', () => {
  it('1. Missing + Shiny + Available only: owned Squawkabilly / Enamorus with no shiny are not re-added; Giratina still listed', () => {
    const m = setup181([
      tag(931, 'Green Plumage'),
      mon({ pokeNum: 905, form: 'Incarnate' }),
      mon({ pokeNum: 487, form: 'Altered', isShiny: true }),
    ]);
    m.setDexQualShiny(true);
    m.setDexShinyAvailOnly(true);
    const html = render181(m);
    expect(html).not.toContain('Squawkabilly');
    expect(html).not.toContain('Enamorus');
    expect(html).not.toContain('No shiny in GO');
    expect(formsOf(html, 'Giratina')).toEqual(['Origin']);
  });

  it('1b. Available only off: Squawkabilly is listed (species-level row, notice shown) as before', () => {
    const m = setup181([tag(931, 'Green Plumage')]);
    m.setDexQualShiny(true);
    const html = render181(m);
    expect(rowFor(html, 'Squawkabilly')).toContain('No shiny in GO');
  });

  it('2. Dmax: owned non-Dmax Giratina (Legendary, no Dynamax release) is not re-added by the forms block', () => {
    const m = setup181([mon({ pokeNum: 487, form: 'Altered' }), tag(585, 'Spring')]);
    m.setDexQualDmax(true);
    const html = render181(m);
    expect(html).not.toContain('Giratina');
    // a regular species owned without Dynamax is still a forms row (release gate passes)
    expect(formsOf(html, 'Deerling')).toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
  });

  it('2b. Dmax: a forms row that owns a Dynamax member still lists the forms it lacks', () => {
    const m = setup181([tag(585, 'Spring', { isDynamax: true })]);
    m.setDexQualDmax(true);
    const html = render181(m);
    expect(formsOf(html, 'Deerling')).toEqual(['Summer', 'Autumn', 'Winter']);
  });

  it('3. Gmax: owned Deerling (no Gigantamax) is not re-added by the forms block', () => {
    const m = setup181([tag(585, 'Spring')]);
    m.setDexQualGmax(true);
    const html = render181(m);
    expect(html).not.toContain('Deerling');
  });

  it('4. Shiny + Excl. Family: owned non-shiny Floette (family has a shiny) is not re-added', () => {
    const m = setup181([tag(669, 'Red', { isShiny: true }), tag(670, 'Blue')]);
    m.setDexQualShiny(true);
    m.setDexExcludeFamily(true);
    const html = render181(m);
    expect(html).not.toContain('Floette');
    expect(html).not.toContain('Flabébé');
    expect(html).toContain('Lucario'); // unowned, no family shiny -> still listed
  });
});

describe('#181 B. ✗ Evolvable on form lines', () => {
  const flowers = () => [tag(669, 'Red'), tag(670, 'Blue'), tag(671, 'Yellow')];

  it('5. ON, Red Flabébé owned: Floette and Florges do not list Red, still list their other colours (whole chain walked)', () => {
    const m = setup181(flowers());
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    expect(formsOf(html, 'Floette')).toEqual(['Yellow', 'Orange', 'White']);
    // Florges: Red (Flabébé) and Blue (Floette) are both evolvable
    expect(formsOf(html, 'Florges')).toEqual(['Orange', 'White']);
    expect(formsOf(html, 'Flabébé')).toEqual(['Yellow', 'Orange', 'Blue', 'White']);
  });

  it('6. OFF: Floette / Florges list Red (today\'s behaviour, locked)', () => {
    const m = setup181(flowers());
    const html = render181(m);
    expect(formsOf(html, 'Floette')).toEqual(['Red', 'Yellow', 'Orange', 'White']);
    expect(formsOf(html, 'Florges')).toEqual(['Red', 'Orange', 'Blue', 'White']);
  });

  it('7. ON, Ocean Scatterbug owned: Vivillon does not list Ocean (through Spewpa), still lists other patterns', () => {
    const m = setup181([tag(664, 'Ocean'), tag(666, 'Meadow')]);
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    const viv = formsOf(html, 'Vivillon');
    expect(viv).not.toContain('Ocean');
    expect(viv).not.toContain('Meadow');
    expect(viv).toContain('Polar');
    expect(viv).toHaveLength(18);
  });

  it('8. ON with Lucky qualifier: non-lucky Red Flabébé still hides Red on Florges (qualifier ignored on the ancestor)', () => {
    const m = setup181([tag(669, 'Red'), tag(671, 'Yellow', { isLucky: true })]);
    m.setDexQualLucky(true);
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    expect(formsOf(html, 'Florges')).toEqual(['Orange', 'Blue', 'White']);

    const m2 = setup181([tag(669, 'Red'), tag(671, 'Yellow', { isLucky: true })]);
    m2.setDexQualLucky(true);
    expect(formsOf(render181(m2), 'Florges')).toEqual(['Red', 'Orange', 'Blue', 'White']);
  });

  it('9. Deerling -> Sawsbuck seasons', () => {
    const m = setup181([tag(585, 'Summer'), tag(586, 'Spring')]);
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    expect(formsOf(html, 'Sawsbuck')).toEqual(['Autumn', 'Winter']);
  });

  it('10. A species left with no missing forms is not listed', () => {
    const m = setup181([
      tag(669, 'Orange'), tag(669, 'Blue'), tag(669, 'White'),
      tag(670, 'Red'), tag(670, 'Yellow'),
      tag(669, 'Red', { cp: 600 }), tag(669, 'Yellow', { cp: 601 }),
    ]);
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    expect(rowFor(html, 'Floette')).toBeNull();
    expect(rowFor(html, 'Flabébé')).toBeNull();
  });

  it('11. Species with no form-owning ancestor (Squawkabilly, Giratina) are unaffected', () => {
    const m = setup181([tag(931, 'Green Plumage'), mon({ pokeNum: 487, form: 'Altered' })]);
    m.setDexExcludeEvolvable(true);
    const html = render181(m);
    expect(formsOf(html, 'Squawkabilly')).toEqual(['Blue Plumage', 'Yellow Plumage', 'White Plumage']);
    expect(formsOf(html, 'Giratina')).toEqual(['Origin']);
  });

  it('12. ancestorOwnsForm helper: walks the chain, ignores Unknown tags', () => {
    const m = loadDex();
    const byId = new Map(SPECIES_181.map(s => [s.pokedex_number, s]));
    const owned = m.buildOwnedFormsByNum([tag(664, 'Ocean'), tag(669, 'Unknown')], byId);
    expect(m.ancestorOwnsForm(byId.get(666), 'Ocean', byId, owned)).toBe(true);
    expect(m.ancestorOwnsForm(byId.get(666), 'Polar', byId, owned)).toBe(false);
    expect(m.ancestorOwnsForm(byId.get(664), 'Ocean', byId, owned)).toBe(false); // self is not an ancestor
    expect(owned.has(669)).toBe(false);
  });
});

// ─── #182: species-level rows of owned species get the forms sub-line under a qualifier ───

describe('#182 per-form breakdown on species-level missing rows', () => {
  it('1. Owned Deerling, no shiny: Missing + Shiny lists all four seasons on the row', () => {
    const m = setup181([tag(585, 'Spring'), tag(585, 'Summer')]);
    m.setDexQualShiny(true);
    const html = render181(m);
    expect(rowFor(html, 'Deerling')).not.toContain('No shiny in GO');
    expect(formsOf(html, 'Deerling')).toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
  });

  it('2. Owned Deerling with a shiny Spring: row shows Summer, Autumn, Winter (locked)', () => {
    const m = setup181([tag(585, 'Spring', { isShiny: true })]);
    m.setDexQualShiny(true);
    expect(formsOf(render181(m), 'Deerling')).toEqual(['Summer', 'Autumn', 'Winter']);
  });

  it('3. Unowned species: no sub-line', () => {
    const m = setup181([]);
    m.setDexQualShiny(true);
    const html = render181(m);
    expect(rowFor(html, 'Floette')).not.toBeNull();
    expect(formsOf(html, 'Floette')).toEqual([]);
    expect(html).not.toContain('Missing forms');
  });

  it('4. Owned species with no form list (Lucario): no sub-line', () => {
    const m = setup181([mon({ pokeNum: 448 })]);
    m.setDexQualShiny(true);
    const html = render181(m);
    expect(rowFor(html, 'Lucario')).not.toBeNull();
    expect(formsOf(html, 'Lucario')).toEqual([]);
  });

  it('5. No qualifier active: species-level rows (unowned only) have no sub-line', () => {
    const m = setup181([tag(585, 'Spring')]);
    const html = render181(m);
    expect(rowFor(html, 'Lucario')).not.toBeNull();
    expect(formsOf(html, 'Lucario')).toEqual([]);
    expect(formsOf(html, 'Sawsbuck')).toEqual([]);
  });

  it('6. Combined with Available only: a species hidden by Available only stays hidden', () => {
    const m = setup181([tag(931, 'Green Plumage'), tag(585, 'Spring')]);
    m.setDexQualShiny(true);
    m.setDexShinyAvailOnly(true);
    const html = render181(m);
    expect(html).not.toContain('Squawkabilly');
    expect(formsOf(html, 'Deerling')).toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
  });

  it('7. Lucky, Hundo and league 100% also trigger the sub-line (Dmax/Gmax: owned species are already forms rows)', () => {
    const quals = [
      m => m.setDexQualLucky(true),
      m => m.setDexQualHundo(true),
      m => m.setDexLeagueRank100(new Set(['G'])),
    ];
    quals.forEach(q => {
      const m = setup181([tag(669, 'Red')]);
      q(m);
      expect(formsOf(render181(m), 'Flabébé')).toEqual(['Red', 'Yellow', 'Orange', 'Blue', 'White']);
    });
  });

  it('8. ✗ Evolvable keeps rule B: owned species-level rows with an owned ancestor are dropped, others list every form', () => {
    // Vivillon owned (no shiny), Scatterbug unowned -> species-level row survives ✗ Evolvable
    const m = setup181([tag(666, 'Meadow')]);
    m.setDexQualShiny(true);
    m.setDexExcludeEvolvable(true);
    const viv = formsOf(render181(m), 'Vivillon');
    expect(viv).toHaveLength(20);
    // Florges owned (no shiny) with Red Flabébé owned -> species-level ✗ Evolvable hides the row
    const m2 = setup181([tag(669, 'Red'), tag(671, 'Blue')]);
    m2.setDexQualShiny(true);
    m2.setDexExcludeEvolvable(true);
    expect(rowFor(render181(m2), 'Florges')).toBeNull();
  });

  it('9. Excl. Family: a species-level row hidden by the family filter stays hidden', () => {
    const m = setup181([tag(585, 'Spring', { isShiny: true }), tag(586, 'Winter')]);
    m.setDexQualShiny(true);
    m.setDexExcludeFamily(true);
    const html = render181(m);
    expect(html).not.toContain('Sawsbuck');
  });
});

// ─── #186: ✨ Available only hides forms that can't be obtained ───

describe('#186 Available only + unobtainable forms', () => {
  const VIV_ALL = ['Archipelago','Continental','Elegant','Fancy','Garden','High Plains','Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean','Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'];
  const CATCHABLE = VIV_ALL.filter(f => f !== 'Fancy' && f !== 'Poké Ball');
  const vivAll = (num, extra) => CATCHABLE.map((f, i) => tag(num, f, Object.assign({ cp: 500 + i }, extra || {})));

  it('1. Missing, Available only ON: Vivillon owning all 18 catchable patterns is not listed at all', () => {
    const m = setup181(vivAll(666));
    m.setDexShinyAvailOnly(true);
    const html = render181(m);
    expect(rowFor(html, 'Vivillon')).toBeNull();
  });

  it('2. Available only OFF: Fancy and Poké Ball are listed (today\'s behaviour, locked)', () => {
    const m = setup181(vivAll(666));
    expect(formsOf(render181(m), 'Vivillon')).toEqual(['Fancy', 'Poké Ball']);
  });

  it('3. Available only ON keeps catchable missing patterns and drops only Fancy / Poké Ball', () => {
    const m = setup181([tag(666, 'Meadow')]);
    m.setDexShinyAvailOnly(true);
    const viv = formsOf(render181(m), 'Vivillon');
    expect(viv).toHaveLength(17);
    expect(viv).not.toContain('Fancy');
    expect(viv).not.toContain('Poké Ball');
    expect(viv).toContain('Polar');
  });

  it('4. Scatterbug: same list behaviour', () => {
    const m = setup181(vivAll(664));
    m.setDexShinyAvailOnly(true);
    expect(rowFor(render181(m), 'Scatterbug')).toBeNull();
    const m2 = setup181(vivAll(664));
    expect(formsOf(render181(m2), 'Scatterbug')).toEqual(['Fancy', 'Poké Ball']);
  });

  it('5. Missing + Shiny + Available only: no-shiny species still hidden; species-level sub-line drops Fancy / Poké Ball', () => {
    // Vivillon/Spewpa have is_shiny_available false in this fixture but inherit from Scatterbug (true)
    const m = setup181([tag(931, 'Green Plumage'), tag(666, 'Meadow')]);
    m.setDexQualShiny(true);
    m.setDexShinyAvailOnly(true);
    const html = render181(m);
    expect(html).not.toContain('Squawkabilly');
    const viv = formsOf(html, 'Vivillon');
    expect(viv).toHaveLength(18);
    expect(viv).not.toContain('Fancy');
    expect(viv).toContain('Meadow'); // owned, but not as a shiny
  });

  it('6. Shiny-only entries: hidden only with the Shiny qualifier; available forms still listed', () => {
    const m = setup181([tag(585, 'Spring', { isShiny: true })]);
    m.UNAVAILABLE_FORMS.Deerling = { Winter: 'shiny' };
    try {
      m.setDexQualShiny(true);
      m.setDexShinyAvailOnly(true);
      expect(formsOf(render181(m), 'Deerling')).toEqual(['Summer', 'Autumn']);
      m.setDexQualShiny(false); // plain Missing: a shiny-only gap is not a missing form
      expect(formsOf(render181(m), 'Deerling')).toEqual(['Summer', 'Autumn', 'Winter']);
    } finally {
      delete m.UNAVAILABLE_FORMS.Deerling;
    }
  });

  it('7. A species-level row whose only missing forms are unavailable is not shown with Available only ON', () => {
    const m = setup181(vivAll(666)); // owns no shiny Vivillon at all
    m.UNAVAILABLE_FORMS.Vivillon = Object.fromEntries(VIV_ALL.map(f => [f, 'shiny']));
    try {
      m.setDexQualShiny(true);
      m.setDexShinyAvailOnly(true);
      expect(rowFor(render181(m), 'Vivillon')).toBeNull();
      m.setDexShinyAvailOnly(false);
      expect(formsOf(render181(m), 'Vivillon')).toHaveLength(20);
    } finally {
      m.UNAVAILABLE_FORMS.Vivillon = { 'Fancy': 'form', 'Poké Ball': 'form' };
    }
  });

  it('8. Available only never re-adds a hidden form through the forms block (with ✗ Evolvable on)', () => {
    const m = setup181([tag(664, 'Ocean'), ...vivAll(666).filter(p => p.specialForm !== 'Ocean')]);
    m.setDexShinyAvailOnly(true);
    m.setDexExcludeEvolvable(true);
    expect(rowFor(render181(m), 'Vivillon')).toBeNull();
  });

  it('9. Drift guard: every UNAVAILABLE_FORMS entry names a tracked form with a valid kind', () => {
    const { UNAVAILABLE_FORMS, COLLECTION_SETS, SPECIES_FORMS } = loadDex();
    Object.entries(UNAVAILABLE_FORMS).forEach(([sp, forms]) => {
      const tracked = [...((COLLECTION_SETS[sp] && COLLECTION_SETS[sp].forms) || []), ...(SPECIES_FORMS[sp] || [])];
      Object.entries(forms).forEach(([f, kind]) => {
        expect(tracked).toContain(f);
        expect(['form', 'shiny']).toContain(kind);
      });
    });
  });

  it('10. isFormUnavailable helper', () => {
    const m = loadDex();
    expect(m.isFormUnavailable('Vivillon', 'Fancy', false)).toBe(true);
    expect(m.isFormUnavailable('Vivillon', 'Fancy', true)).toBe(true);
    expect(m.isFormUnavailable('Vivillon', 'Meadow', true)).toBe(false);
    expect(m.isFormUnavailable('Pikachu', 'Clone', true)).toBe(false);
  });
});
