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

## Update — 13 Dec 2026 (PR comment: star-based deletable rule)

Per the PR comment and the 13 Dec decision on #160, "deletable" now means "shows no star":

- **`js/app.js`** `cullDeletableCount(fam)`: a member counts when its displayed star (same
  expression as `starCell()`: `isMlPlaceholder ? 'grey' : (starType || 'none')`) is `none`, it is
  not in the `collection` slot, it is not an untagged collection species, and its `decision` is not
  `keep` or `protected`. The `decision === 'trade' || 'review'` test is gone. The code comment now
  describes the new rule and still marks the red exclusion as deliberate.
- **`js/analyse.js`**: new `isUntaggedCollectionSpecies(p)` next to `isCollectionKeeperSpecies`,
  holding the existing `COLLECTION_SETS[p.name] && !specialForm && !vivillonPattern` check. The
  "Collection species — set pattern in override panel" branch now calls it, and the Cull modal
  reuses it, so there is no hard-coded species list.
- **`tests/cull-modal-loader.js`**: now loads config/data/base-stats/analyse with app.js, so tests
  use the real `COLLECTION_SETS` and helper.
- **`tests/cull-modal-sort.test.js`** (25 tests): unstarred trade and review members count; gold,
  green, blue, cyan, red, grey, visibility (purple), shiny, swirl and formset members don't; ML
  placeholders don't; collection-slot members and untagged Furfrou/Squawkabilly/Deerling don't
  (a tagged Furfrou that isn't the keeper does); lucky non-winner, hundo, shiny keep and
  protected don't; sort, row number and subtitle total still share the one helper.
- **`RULES.md`**: "Cull modal ordering" rewritten for the new rule.
- Version stays v3.5.94 (main is still on v3.5.93).

**Test results:** full Jest suite run locally: 54 suites, 996 passed, 39 skipped, 1 todo.

**PR:** https://github.com/mariellen/pokevault/pull/161

