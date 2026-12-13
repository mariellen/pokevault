'use strict';
// Tests for #160 — Cull modal sorts families by ONE shared "deletable" count, which is also
// the 🗑 number on each row and the subtitle total.

const fs = require('fs');
const path = require('path');
const { load } = require('./cull-modal-loader');
const { cullDeletableCount, sortCullFamilies, isUntaggedCollectionSpecies } = load();

// Member factory: defaults to an unstarred 'trade' member that shows no star (deletable).
const m = (over = {}) => ({
  name: 'Zubat', starType: 'none', slots: [],
  isFavorite: false, suggestStar: false, suggestStarExpensive: false,
  isMlPlaceholder: false, isLucky: false, isShiny: false, decision: 'trade', ...over,
});
const fam = (primaryName, members) => ({ primaryName, members });

// The pre-#160 sort key, kept here only to prove the new count disagrees with it.
const oldCountNonGold = f => f.members.filter(p => !(p.isFavorite && p.suggestStar) && !p.isMlPlaceholder).length;

describe('#160 cullDeletableCount — deletable = shows no star (13 Dec 2026 rule)', () => {
  it('counts an unstarred trade member', () => {
    expect(cullDeletableCount(fam('A', [m()]))).toBe(1);
  });

  it('counts an unstarred review member (e.g. ≥90% not best in family)', () => {
    const p = m({ decision: 'review', reason: '≥90% but not best in family — review' });
    expect(cullDeletableCount(fam('A', [p]))).toBe(1);
  });

  it('treats a missing starType as none, like starCell()', () => {
    expect(cullDeletableCount(fam('A', [m({ starType: undefined })]))).toBe(1);
  });

  it.each(['gold', 'green', 'blue', 'cyan', 'red', 'grey', 'visibility', 'shiny', 'swirl', 'formset'])(
    'does not count a member showing a %s star, even with decision trade',
    (starType) => {
      expect(cullDeletableCount(fam('A', [m({ starType }), m()]))).toBe(1);
    });

  it('does not count red-starred members (deliberate for now, see the comment in app.js)', () => {
    const red = m({ isFavorite: true, suggestStar: false, starType: 'red' });
    expect(cullDeletableCount(fam('A', [red, m()]))).toBe(1);
  });

  it('does not count ML placeholders (they display grey whatever their starType)', () => {
    expect(cullDeletableCount(fam('A', [m({ isMlPlaceholder: true, starType: 'none', decision: 'review' })]))).toBe(0);
  });

  it('does not count a collection-slot member', () => {
    expect(cullDeletableCount(fam('A', [m({ slots: ['collection'], decision: 'review' })]))).toBe(0);
  });

  it('does not count an untagged collection species (real COLLECTION_SETS, no hard-coded list)', () => {
    ['Furfrou', 'Squawkabilly', 'Deerling'].forEach(name => {
      const p = m({ name, decision: 'review', reason: 'Collection species — set pattern in override panel' });
      expect(isUntaggedCollectionSpecies(p)).toBe(true);
      expect(cullDeletableCount(fam(name, [p]))).toBe(0);
    });
  });

  it('does count a tagged collection species that is not the collection keeper', () => {
    expect(cullDeletableCount(fam('Furfrou', [m({ name: 'Furfrou', specialForm: 'Heart' })]))).toBe(1);
  });

  it('does not count forced keeps with no star (lucky non-winner, hundo, shiny keep) or protected', () => {
    const f = fam('A', [
      m({ isLucky: true, luckyNonWinner: true, decision: 'keep' }),
      m({ isShiny: true, decision: 'keep' }),
      m({ atkIV: 15, defIV: 15, staIV: 15, decision: 'keep' }),
      m({ decision: 'protected' }),
    ]);
    expect(cullDeletableCount(f)).toBe(0);
  });
});

describe('#160 sortCullFamilies — ordering', () => {
  it('sorts by deletable count where the old non-gold count disagreed', () => {
    // Red-heavy: old count 5 (4 red + 1 trade), deletable 1.
    const redHeavy = fam('Redheavy', [
      m({ isFavorite: true, suggestStar: true, decision: 'keep', starType: 'gold' }),
      ...Array.from({ length: 4 }, () => m({ isFavorite: true, suggestStar: false, starType: 'red' })),
      m(),
    ]);
    // Trade-heavy: old count 3, deletable 3.
    const tradeHeavy = fam('Tradeheavy', [
      m({ isFavorite: true, suggestStar: true, decision: 'keep', starType: 'gold' }),
      m(), m(), m({ decision: 'review' }),
    ]);
    expect(oldCountNonGold(redHeavy)).toBeGreaterThan(oldCountNonGold(tradeHeavy));
    expect(sortCullFamilies([redHeavy, tradeHeavy]).map(f => f.primaryName))
      .toEqual(['Tradeheavy', 'Redheavy']);
  });

  it('breaks ties alphabetically by primaryName', () => {
    const fams = [fam('Zubat', [m(), m()]), fam('Abra', [m(), m()]), fam('Mew', [m(), m(), m()])];
    expect(sortCullFamilies(fams).map(f => f.primaryName)).toEqual(['Mew', 'Abra', 'Zubat']);
  });

  it('returns a new array and leaves the input order alone', () => {
    const fams = [fam('B', [m()]), fam('A', [m(), m()])];
    const out = sortCullFamilies(fams);
    expect(out).not.toBe(fams);
    expect(fams.map(f => f.primaryName)).toEqual(['B', 'A']);
  });
});

describe('#160 openCullModal uses the one shared count everywhere', () => {
  const appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const fn = appSrc.slice(appSrc.indexOf('function openCullModal'), appSrc.indexOf('function closeCullModal'));

  it('sorts with sortCullFamilies and no longer uses the old proxy counts', () => {
    expect(fn).toMatch(/sortCullFamilies\(/);
    expect(fn).not.toMatch(/countNonGold/);
    expect(fn).not.toMatch(/unstarredCount/);
  });

  it('subtitle total and the row 🗑 number both come from cullDeletableCount', () => {
    expect(fn).toMatch(/reduce\(\(s,f\)=>s\+cullDeletableCount\(f\),0\)/);
    expect(fn).toMatch(/const deletableCount=cullDeletableCount\(fam\)/);
    expect(fn).toMatch(/\$\{deletableCount\}🗑/);
  });

  it('the count is not duplicated into render.js', () => {
    const renderSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'render.js'), 'utf8');
    expect(renderSrc).not.toMatch(/cullDeletableCount|deletableCount/);
  });
});
