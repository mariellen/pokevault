'use strict';
// Tests for #160 — Cull modal sorts families by ONE shared "deletable" count, which is also
// the 🗑 number on each row and the subtitle total.

const fs = require('fs');
const path = require('path');
const { load } = require('./cull-modal-loader');
const { cullDeletableCount, sortCullFamilies } = load();

// Member factory: defaults to an unstarred 'trade' member (deletable).
const m = (over = {}) => ({
  isFavorite: false, suggestStar: false, suggestStarExpensive: false,
  isMlPlaceholder: false, isLucky: false, isShiny: false, decision: 'trade', ...over,
});
const fam = (primaryName, members) => ({ primaryName, members });

// The pre-#160 sort key, kept here only to prove the new count disagrees with it.
const oldCountNonGold = f => f.members.filter(p => !(p.isFavorite && p.suggestStar) && !p.isMlPlaceholder).length;

describe('#160 cullDeletableCount — what counts as deletable', () => {
  it('counts unstarred trade and review members', () => {
    expect(cullDeletableCount(fam('A', [m(), m({ decision: 'review' })]))).toBe(2);
  });

  it('does not count gold-starred keepers, including expensive-winner golds', () => {
    const f = fam('A', [
      m({ isFavorite: true, suggestStar: true, decision: 'keep' }),
      m({ isFavorite: true, suggestStarExpensive: true, decision: 'keep' }),
      m(),
    ]);
    expect(cullDeletableCount(f)).toBe(1);
  });

  it('does not count red-starred members (deliberate for now, see the comment in app.js)', () => {
    const f = fam('A', [m({ isFavorite: true, suggestStar: false, decision: 'trade' }), m()]);
    expect(cullDeletableCount(f)).toBe(1);
  });

  it('does not count ML placeholders, even with a trade/review decision', () => {
    expect(cullDeletableCount(fam('A', [m({ isMlPlaceholder: true, decision: 'review' })]))).toBe(0);
  });

  it('does not count forced keeps (lucky, hundo, shiny all carry decision keep) or protected', () => {
    const f = fam('A', [
      m({ isLucky: true, decision: 'keep' }),
      m({ isShiny: true, decision: 'keep' }),
      m({ decision: 'keep' }),          // e.g. a hundo
      m({ decision: 'protected' }),
    ]);
    expect(cullDeletableCount(f)).toBe(0);
  });
});

describe('#160 sortCullFamilies — ordering', () => {
  it('sorts by deletable count where the old non-gold count disagreed', () => {
    // Red-heavy: old count 5 (4 red + 1 trade), deletable 1.
    const redHeavy = fam('Redheavy', [
      m({ isFavorite: true, suggestStar: true, decision: 'keep' }),
      ...Array.from({ length: 4 }, () => m({ isFavorite: true, suggestStar: false })),
      m(),
    ]);
    // Trade-heavy: old count 3, deletable 3.
    const tradeHeavy = fam('Tradeheavy', [
      m({ isFavorite: true, suggestStar: true, decision: 'keep' }),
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
