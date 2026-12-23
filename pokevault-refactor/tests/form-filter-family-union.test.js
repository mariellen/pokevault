'use strict';
// #185 — the family form filter's options are the union of FORM_DROPDOWNS for every species in
// the family (render.js familyFormFilterOptions / formFilterSelect), not the primary's list only.

const r = require('./render-loader');

const optionsOf = html => [...html.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]).filter(v => v !== '__all__');

describe('#185 familyFormFilterOptions / formFilterSelect union', () => {
  it.each([
    ['Bulbasaur', ['Bulbasaur', 'Ivysaur', 'Venusaur']],
    ['Charmander', ['Charmander', 'Charmeleon', 'Charizard']],
    ['Squirtle', ['Squirtle', 'Wartortle', 'Blastoise']],
  ])('%s family with its final stage: Clone, None and Pikachu Visor are options, Unknown is not', (primary, names) => {
    const opts = optionsOf(r.formFilterSelect(primary, primary + '|', names));
    expect(opts).toEqual(['Pikachu Visor', 'Clone', 'None']); // primary's own first, then alphabetical
    expect(opts).not.toContain('Unknown');
  });

  it('Bulbasaur family without a Venusaur member: only Pikachu Visor (same as before)', () => {
    expect(optionsOf(r.formFilterSelect('Bulbasaur', 'b', ['Bulbasaur', 'Ivysaur']))).toEqual(['Pikachu Visor']);
  });

  it('Pikachu family with Pichu and Raichu: options unchanged versus the Pikachu list alone (regression lock)', () => {
    const before = r.formFilterSelect('Pikachu', '25');
    const after = r.formFilterSelect('Pikachu', '25', ['Pikachu', 'Pichu', 'Raichu']);
    expect(after).toBe(before);
    expect(optionsOf(after)).toEqual(r.FORM_DROPDOWNS.Pikachu.filter(f => f !== 'Unknown'));
  });

  it('family whose primary species has no FORM_DROPDOWNS entry but another stage does: filter renders', () => {
    r.FORM_DROPDOWNS.TestEvo = ['Unknown', 'Shown Form'];
    try {
      const html = r.formFilterSelect('TestBase', 'tb', ['TestBase', 'TestEvo']);
      expect(html).toContain('<select class="fam-form-filter"');
      expect(optionsOf(html)).toEqual(['Shown Form']);
    } finally {
      delete r.FORM_DROPDOWNS.TestEvo;
    }
  });

  it('family with no form list at all returns an empty string', () => {
    expect(r.formFilterSelect('Rattata', '19', ['Rattata', 'Raticate'])).toBe('');
    expect(r.formFilterSelect('Rattata', '19')).toBe('');
  });

  it('options contain no duplicates (repeated member names, shared forms)', () => {
    const opts = r.familyFormFilterOptions('Venusaur', ['Bulbasaur', 'Venusaur', 'Venusaur', 'Ivysaur', 'Ivysaur']);
    expect(opts).toEqual(['None', 'Clone', 'Pikachu Visor']);
    expect(new Set(opts).size).toBe(opts.length);
  });

  it('the active form is still pre-selected (#88) when it comes from another stage', () => {
    r.formFilterActiveByKey['bulba-185'] = 'Clone';
    try {
      const html = r.formFilterSelect('Bulbasaur', 'bulba-185', ['Bulbasaur', 'Venusaur']);
      expect(html).toContain('<option value="Clone" selected>');
    } finally {
      delete r.formFilterActiveByKey['bulba-185'];
    }
  });
});
