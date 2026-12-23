'use strict';
// #193 — Cull modal: form/variant tag on every family row, and the 🔍 Fam string separates
// form-keyed families (Indeedee Male/Female, Paldean Tauros breeds, Oricorio styles).
//   familyFormLabel / familyFormTagHTML — one label helper for the main list header and the modal.
//   FORM_TO_GO_SEARCH — one form→GO term map for every search builder (type words for Tauros/Oricorio).
//   buildFamilyNamesSearchStr / familyNamesSearchStr — the 🔍 + Fam and Cull 🔍 Fam string.

const { parseCSV } = require('./csvParser');
const { load } = require('./go-search-loader');

const HEADER = 'Index,Name,Form,Pokemon Number,Gender,CP,HP,Atk IV,Def IV,Sta IV,IV Avg,Level Min,Level Max,Quick Move,Charge Move,Charge Move 2,Scan Date,Original Scan Date,Catch Date,Weight,Height,Lucky,Shadow/Purified,Favorite,Dust,Rank % (G),Rank # (G),Stat Prod (G),Dust Cost (G),Candy Cost (G),Name (G),Form (G),Sha/Pur (G),Rank % (U),Rank # (U),Stat Prod (U),Dust Cost (U),Candy Cost (U),Name (U),Form (U),Sha/Pur (U),Rank % (L),Rank # (L),Stat Prod (L),Dust Cost (L),Candy Cost (L),Name (L),Form (L),Sha/Pur (L),Marked for PvP use';

// o: { form, gender, fav, rankG, rankU }
function row(idx, name, num, cp, [a, d, s], evoG, evoU, o = {}) {
  const ivAvg = ((a + d + s) / 45 * 100).toFixed(1);
  return `${idx},${name},${o.form || ''},${num},${o.gender || ''},${cp},100,${a},${d},${s},${ivAvg},20.0,20.0,,,,` +
    `2026-01-01 10:00,2026-01-0${1 + idx % 8} 10:00,2025-01-01,,,0,0,${o.fav || 0},5000,` +
    `${o.rankG || 97}%,5,98%,${10000 + idx * 100},50,${evoG},,0,` +
    `${o.rankU || 96}%,8,97%,${20000 + idx * 100},50,${evoU},,0,,,,,,,,0,`;
}

function analyseRows(api, rows) {
  const orig = console.warn;
  console.warn = () => {};
  try { return api.analyse(parseCSV(HEADER + '\n' + rows.join('\n'))); } finally { console.warn = orig; }
}

// The Cull modal lists a family only once every suggested keeper is starred.
function starAllKeepers(result) {
  result.pokemon.forEach(p => { if (p.suggestStar) p.isFavorite = true; });
}

const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const famOf = (result, name, form) => result.families.find(f =>
  f.members.some(p => p.name === name && (p.form || 'Normal') === form));

// ─── Labels ────────────────────────────────────────────────────────────────

describe('#193 familyFormLabel — form/variant tag beside a family name', () => {
  const { api, html } = load();
  let result;

  beforeAll(() => {
    result = analyseRows(api, [
      row(1, 'Geodude', 74, 500, [15, 15, 14], 'Golem', 'Golem', { fav: 1, rankG: 99 }),
      row(2, 'Geodude', 74, 480, [10, 12, 14], 'Golem', 'Golem'),
      row(3, 'Geodude', 74, 520, [15, 15, 13], 'Golem', 'Golem', { form: 'Alola', fav: 1, rankG: 99 }),
      row(4, 'Geodude', 74, 470, [8, 12, 14], 'Golem', 'Golem', { form: 'Alola' }),
      row(5, 'Indeedee', 876, 1500, [15, 15, 14], '', '', { form: 'Male', gender: '♂', fav: 1, rankU: 99 }),
      row(6, 'Indeedee', 876, 1400, [9, 12, 14], '', '', { form: 'Male', gender: '♂' }),
      row(7, 'Indeedee', 876, 1500, [15, 15, 13], '', '', { form: 'Female', gender: '♀', fav: 1, rankU: 99 }),
      row(8, 'Indeedee', 876, 1400, [9, 11, 14], '', '', { form: 'Female', gender: '♀' }),
      row(9, 'Snorlax', 143, 2500, [15, 15, 14], '', '', { fav: 1, rankU: 99 }),
      row(10, 'Snorlax', 143, 2400, [5, 12, 14], '', ''),
      row(11, 'Oricorio', 741, 1600, [15, 15, 14], '', '', { form: "Pa'u", fav: 1, rankG: 99 }),
      row(12, 'Oricorio', 741, 1500, [7, 12, 14], '', '', { form: "Pa'u" }),
    ]);
    api.setCollection(result.pokemon, result.families);
  });

  it('labels both rows of a Normal + Alola pair (Normal and Alola, the main list spelling)', () => {
    expect(api.familyFormLabel(famOf(result, 'Geodude', 'Normal'), result.families)).toBe('Normal');
    expect(api.familyFormLabel(famOf(result, 'Geodude', 'Alola'), result.families)).toBe('Alola');
  });

  it('leaves a species with one Normal family untagged', () => {
    expect(api.familyFormLabel(famOf(result, 'Snorlax', 'Normal'), result.families)).toBe('');
  });

  it('labels Indeedee Male and Female', () => {
    expect(api.familyFormLabel(famOf(result, 'Indeedee', 'Male'), result.families)).toBe('Male');
    expect(api.familyFormLabel(famOf(result, 'Indeedee', 'Female'), result.families)).toBe('Female');
  });

  it('labels a gender-split family (Frillish ♂/♀) Male/Female, not Normal', () => {
    const fams = [
      { key: '592|♂', primaryName: 'Jellicent', members: [{ name: 'Jellicent', form: 'Normal', gender: '♂' }] },
      { key: '592|♀', primaryName: 'Jellicent', members: [{ name: 'Jellicent', form: 'Normal', gender: '♀' }] },
    ];
    expect(api.familyFormLabel(fams[0], fams)).toBe('Male');
    expect(api.familyFormLabel(fams[1], fams)).toBe('Female');
  });

  it('HTML-escapes the label', () => {
    expect(api.familyFormTagHTML('<b>x</b>')).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(api.familyFormTagHTML('')).toBe('');
  });

  it('the main list header uses the same tag (Normal now shown on the Normal Geodude)', () => {
    const h = api.renderFamily(famOf(result, 'Geodude', 'Normal'), false);
    expect(h).toMatch(/fam-form-tag[^>]*>Normal</);
  });

  describe('Cull modal rows', () => {
    let body;
    beforeAll(() => {
      starAllKeepers(result);
      api.openCullModal();
      body = html('cull-modal-body');
    });

    it('tags every Geodude row and both Indeedee rows', () => {
      const tags = [...body.matchAll(/title="View family in main list">([^<]*)<\/span>\s*(?:<span[^>]*>·<\/span> <span class="fam-form-tag"[^>]*>([^<]*)<\/span>)?/g)]
        .map(m => `${m[1]}${m[2] ? ' · ' + m[2] : ''}`);
      expect(tags).toEqual(expect.arrayContaining(['Geodude · Normal', 'Geodude · Alola', 'Indeedee · Male', 'Indeedee · Female']));
      expect(tags).toContain('Snorlax');
    });

    it("Oricorio Pa'u (apostrophe) keeps the markup intact", () => {
      expect(body).toContain(">Pa'u</span>");
      // the row still has its 🔍 Fam button with the type-word string
      expect(unesc(body)).toContain('data-copy="oricorio&psychic"');
    });

    it('Cull 🔍 Fam separates the Indeedee families', () => {
      const s = unesc(body);
      expect(s).toContain('data-copy="indeedee&male"');
      expect(s).toContain('data-copy="indeedee&female"');
    });
  });
});

// ─── Single-Pokémon 🔍 with type words ──────────────────────────────────────

describe('#193 buildGoSearchStr — type words for Paldean Tauros and Oricorio', () => {
  const { api } = load();
  let result;
  beforeAll(() => {
    result = analyseRows(api, [
      row(1, 'Tauros', 128, 1800, [15, 15, 14], '', '', { form: 'Normal', gender: '♂' }),
      row(2, 'Tauros', 128, 1700, [12, 15, 14], '', '', { form: 'Normal', gender: '♀' }),
      row(3, 'Tauros', 128, 1800, [15, 15, 14], '', '', { form: 'Aqua', gender: '♂' }),
      row(4, 'Tauros', 128, 1750, [12, 15, 14], '', '', { form: 'Aqua', gender: '♀' }),
      row(5, 'Tauros', 128, 1800, [15, 15, 14], '', '', { form: 'Blaze', gender: '♂' }),
      row(6, 'Tauros', 128, 1750, [12, 15, 14], '', '', { form: 'Blaze', gender: '♀' }),
      row(7, 'Tauros', 128, 1800, [15, 15, 14], '', '', { form: 'Combat', gender: '♂' }),
      row(8, 'Tauros', 128, 1750, [12, 15, 14], '', '', { form: 'Combat', gender: '♀' }),
      row(9, 'Oricorio', 741, 1600, [15, 15, 14], '', '', { form: 'Baile', gender: '♂' }),
      row(10, 'Oricorio', 741, 1500, [7, 12, 14], '', '', { form: 'Baile', gender: '♀' }),
      row(11, 'Wormadam', 413, 1400, [15, 15, 14], '', '', { form: 'Plant', gender: '♀' }),
    ]);
    api.setCollection(result.pokemon, result.families);
  });
  const go = (name, form) => { const f = famOf(result, name, form); return api.buildGoSearchStr(f.primaryName, f.members); };

  it.each([
    ['Tauros', 'Aqua', 'tauros&water'],
    ['Tauros', 'Blaze', 'tauros&fire'],
    ['Tauros', 'Combat', 'tauros&fighting&!fire&!water'],
    ['Tauros', 'Normal', 'tauros&!paldea'],
    ['Oricorio', 'Baile', 'oricorio&fire'],
    ['Wormadam', 'Plant', 'wormadam&female&grass'], // unchanged by #193
  ])('%s %s → %s', (name, form, expected) => {
    expect(go(name, form)).toBe(expected);
  });

  it('the family strings match (one-species families take the type word)', () => {
    const fam = (name, form) => api.familyNamesSearchStr(famOf(result, name, form));
    expect(fam('Tauros', 'Aqua')).toBe('tauros&water');
    expect(fam('Tauros', 'Combat')).toBe('tauros&fighting&!fire&!water');
    expect(fam('Tauros', 'Normal')).toBe('tauros&!paldea');
    expect(fam('Oricorio', 'Baile')).toBe('oricorio&fire');
  });

  it('maps every Oricorio style and leaves Castform, Genesect and Primal Groudon out', () => {
    const m = api.FORM_TO_GO_SEARCH;
    expect(m["Pa'u"]).toBe('psychic');
    expect(m['Pom-Pom']).toBe('electric');
    expect(m.Sensu).toBe('ghost');
    ['Sunny', 'Rainy', 'Snowy', 'Burn', 'Chill', 'Douse', 'Shock', 'Primal'].forEach(f => expect(m[f]).toBeUndefined());
  });
});

// ─── buildFamilyNamesSearchStr ─────────────────────────────────────────────

describe('#193 buildFamilyNamesSearchStr — form-keyed families', () => {
  const { api } = load();
  const f = api.buildFamilyNamesSearchStr;

  beforeAll(() => {
    api.setCollection([
      { name: 'Vulpix', form: 'Alola' }, { name: 'Vulpix', form: 'Normal' },
      { name: 'Tornadus', form: 'Therian' }, { name: 'Tornadus', form: 'Normal' },
    ], []);
  });

  it.each([
    [['Indeedee'], 'Female', 'indeedee&female'],
    [['Indeedee'], 'Male', 'indeedee&male'],
    [['Oinkologne'], 'Male', 'oinkologne&male'],
    [['Oinkologne'], 'Female', 'oinkologne&female'],
    [['Espurr', 'Meowstic'], 'Female', 'espurr,meowstic&female'],
    [['Vulpix', 'Ninetales'], 'Alola', 'vulpix,ninetales&alola'],
    [['Vulpix', 'Ninetales'], 'Normal', 'vulpix,ninetales&!alola'],
    [['Tornadus'], 'Therian', 'tornadus'],
    [['Tornadus'], 'Normal', 'tornadus'],
  ])('%j %s → %s', (names, form, expected) => {
    expect(f(names, form)).toBe(expected);
  });

  it('never writes &undefined', () => {
    ['Therian', 'Origin', 'Midday', 'Incarnate', 'Sunny', ''].forEach(form =>
      expect(f(['Tornadus'], form)).not.toMatch(/undefined/));
  });

  it('a species-only term (type word) is not used when the family has several species', () => {
    // 'burmy,wormadam&grass' would rule out every Burmy (Burmy is pure Bug whatever its cloak)
    expect(f(['Burmy', 'Wormadam', 'Mothim'], 'Plant')).toBe('burmy,wormadam,mothim');
  });

  it('a gender-split family gets the gender', () => {
    expect(f(['Frillish', 'Jellicent'], 'Normal', '♂')).toBe('frillish,jellicent&male');
    expect(f(['Frillish', 'Jellicent'], 'Normal', '♀')).toBe('frillish,jellicent&female');
  });
});

// ─── Main list v Cull modal, and the "also matches other forms" note ────────

describe('#193 main-list 🔍 + Fam and the Cull 🔍 Fam are the same string', () => {
  const { api, html } = load();
  let result, body;
  beforeAll(() => {
    result = analyseRows(api, [
      row(1, 'Vulpix', 37, 500, [15, 15, 14], 'Ninetales', 'Ninetales', { fav: 1, rankG: 99 }),
      row(2, 'Ninetales', 38, 1500, [10, 12, 14], '', ''),
      row(3, 'Vulpix', 37, 520, [15, 15, 13], 'Ninetales', 'Ninetales', { form: 'Alola', fav: 1, rankG: 99 }),
      row(4, 'Ninetales', 38, 1470, [8, 12, 14], '', '', { form: 'Alola' }),
      row(5, 'Tornadus', 641, 2000, [15, 15, 14], '', '', { fav: 1, rankU: 99 }),
      row(6, 'Tornadus', 641, 1900, [6, 12, 14], '', ''),
      row(7, 'Tornadus', 641, 2000, [15, 15, 13], '', '', { form: 'Therian', fav: 1, rankU: 99 }),
      row(8, 'Tornadus', 641, 1900, [6, 11, 14], '', '', { form: 'Therian' }),
    ]);
    api.setCollection(result.pokemon, result.families);
    starAllKeepers(result);
    api.openCullModal();
    body = unesc(html('cull-modal-body'));
  });

  it('for every multi-species family, renderFamily, renderFamilyFiltered and the Cull row agree', () => {
    for (const fam of result.families) {
      const want = api.familyNamesSearchStr(fam);
      const names = api.familyAllNames(fam);
      if (names.length > 1) {
        const main = /data-copy="([^"]*)"[^>]*>🔍 \+ Fam/.exec(api.renderFamily(fam, false));
        const filt = /data-copy="([^"]*)"[^>]*>🔍 \+ Fam/.exec(api.renderFamilyFiltered(fam, false, [], {}));
        expect(unesc(main[1])).toBe(want);
        expect(unesc(filt[1])).toBe(want);
      }
      expect(body).toContain(`data-copy="${want}"`);
    }
  });

  it('Tornadus Normal v Therian: the Cull 🔍 Fam tooltip says it also matches other forms', () => {
    const t = famOf(result, 'Tornadus', 'Normal');
    expect(api.familySearchAlsoMatchesOtherForms(t)).toBe(true);
    expect(body).toContain('title="Copy GO search — whole family (also matches other forms)">🔍 Fam');
  });

  it('Vulpix Normal v Alola needs no note (the region separates them)', () => {
    expect(api.familySearchAlsoMatchesOtherForms(famOf(result, 'Vulpix', 'Normal'))).toBe(false);
    expect(api.familySearchAlsoMatchesOtherForms(famOf(result, 'Vulpix', 'Alola'))).toBe(false);
  });
});
