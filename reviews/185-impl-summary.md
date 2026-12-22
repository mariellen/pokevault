# #185 — Family form filter: options from every species in the family

## What changed
- `pokevault-refactor/js/render.js`: new `familyFormFilterOptions(primaryName, speciesNames)`
  builds the union of `FORM_DROPDOWNS` across the family's species: primary's forms first in list
  order, then the rest alphabetically, `Unknown` dropped, no duplicates.
  `formFilterSelect(primaryName, key, speciesNames)` uses it; without `speciesNames` it falls back
  to the primary alone.
- `pokevault-refactor/js/app.js`: both family-header call sites pass `ownedNames` (members' names).
- `pokevault-refactor/tests/render-loader.js`: exports `familyFormFilterOptions` and `FORM_DROPDOWNS`.
- `pokevault-refactor/tests/form-filter-family-union.test.js`: 9 new tests.
- `RULES.md` (new "Family form filter options" section), `index.html` v3.5.105, `HANDOFF.md`.

## Why
The filter only read the primary species' list, so starter families labelled Bulbasaur/Charmander/
Squirtle had no Clone or None option even with a tagged Clone final stage in them.

## Test results
Full Jest suite: 62 suites, 1179 passed, 42 skipped, 1 todo. e2e runs in CI only.

## PR
https://github.com/mariellen/pokevault/pull/187 (branched from main; independent of PR #184).

## Deviations
- Option order for the starters is `Pikachu Visor`, `Clone`, `None`: the issue asks for the
  primary's list first, then the rest alphabetically, and allows that order.
- "Species in the family" = the members' names (owned species), as the issue says; a stage you
  don't own adds nothing.

## Open questions
- None.
