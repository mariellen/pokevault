# #181 — Dex Missing view: forms rows respect the filters; ✗ Evolvable on form lines

## What changed
- `pokevault-refactor/js/app.js`
  - `renderDexMissingView`: the #155 forms block now runs before ✗ Evolvable, Excl. Family,
    Dmax, Gmax and ✨ Available only. Those filters run once on the combined list.
    `speciesLevelMissingNums` is taken from the qualifier test only, before any filter, so a
    species that a filter removes is never re-added as a forms row.
  - ✗ Evolvable: species-level rows filtered as before (`findOwnedAncestor`); forms rows are
    narrowed per form (rule B). A species with no forms left is not listed.
  - Dmax/Gmax: forms rows keep the release gate; the "already own one" test only applies to
    species-level rows (a forms row owns one by definition).
  - New helpers `ancestorOwnsForm(s, form, speciesById, ownedFormsByNum)` and
    `buildOwnedFormsByNum(pokemon, speciesById)` (uses `getFormKey`, no qualifiers).
- `pokevault-refactor/tests/dex-forms-loader.js`: setters for ✗ Evolvable, Excl. Family and
  Available only; exports the two helpers.
- `pokevault-refactor/tests/dex_forms.test.js`: 18 new tests (#181 A and B blocks).
- `RULES.md` (Forms in the dex), `index.html` v3.5.103, `HANDOFF.md`.

## Why
Squawkabilly and Enamorus (owned, no shiny in GO) were removed by Available only and then put back
by the forms block with the "No shiny in GO ✨" notice. The same bypass affected Excl. Family and
Dmax/Gmax. Rule B lets Mariellen see which forms she actually can't evolve.

## Test results
Full Jest suite: 60 suites, 1150 passed, 40 skipped, 1 todo. 10 of the new tests fail on the old
code. e2e runs in CI only (Playwright browsers can't be downloaded in this session).

## PR
https://github.com/mariellen/pokevault/pull/183

## Deviations
- The issue's test list covers Dmax/Gmax "not re-added"; I also added 2b, a forms row that owns a
  Dynamax member still lists the forms it lacks, so the release gate doesn't swallow real forms rows.
- Excl. Family applied to the combined list means a forms row is always hidden under it (the
  species itself holds the family's shiny/lucky). That follows the issue's "run them on the
  combined list"; noted in RULES.md.

## Open questions
- None blocking. #182 builds on this branch.
