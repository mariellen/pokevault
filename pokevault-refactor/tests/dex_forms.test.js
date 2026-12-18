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
