# Impl summary — issue-160-cull-deletable-sort

## What changed

- **`js/app.js`**: two new top-level helpers just above `openCullModal`:
  - `cullDeletableCount(fam)` — members that are unstarred (`!isFavorite`), not an ML
    placeholder, and have `decision` `trade` or `review`. Red-starred members are excluded by
    the `!isFavorite` check; a comment says this is deliberate (decision on #160) and to be
    revisited once red stars are cleared routinely.
  - `sortCullFamilies(fams)` — returns a new array sorted by `cullDeletableCount` descending,
    ties alphabetical by `primaryName` (`localeCompare`).
  - `openCullModal`: the qualifying list now goes through `sortCullFamilies`; the old
    `countNonGold` proxy is gone; the subtitle total and the row 🗑 number both use
    `cullDeletableCount` (the row previously showed `!isFavorite` count, which included
    `keep`/`protected` members). The 🗑 number has a hover title explaining what it counts.
    Red ★ and lucky 🍀 counts on the row are unchanged.
- **`tests/cull-modal-loader.js`** (new): same DOM-shim loader pattern as
  `hundred-percent-modal-loader.js`, returning the two helpers.
- **`tests/cull-modal-sort.test.js`** (new, 11 tests): what counts as deletable (trade/review,
  gold and expensive-winner golds excluded, red excluded, ML placeholder excluded, keep and
  protected excluded); two families where the old non-gold count and the new count disagree;
  alphabetical tie-break; input not mutated; source checks that `openCullModal` uses the one
  helper for sort, row and total, and that the count isn't copied into `render.js`.
- **`RULES.md`**: new "Cull modal ordering" subsection under §10.
- **`index.html`**: v3.5.93 → v3.5.94 (title, logo, `?v=` strings).

## Reading of the spec

Followed the decision comment on #160: deletable = not a starred keeper, not an ML placeholder,
not forced-keep, not red-starred — i.e. unstarred members with `decision` `trade`/`review`.
Implemented literally as the `decision` check, so `protected` members (and anything else not
`trade`/`review`) are also not counted. Forced keeps (lucky, hundo, shiny) all end up with
`decision: 'keep'` in `analyse.js`, so the decision check covers them without separate flags.

## Testing

The new test file and the existing `modal-row-helpers.test.js` were run locally with a minimal
stand-in runner (Jest wasn't installed in the session): all new tests pass, `app.js` parses.
The full Jest suite runs in CI on the PR.
