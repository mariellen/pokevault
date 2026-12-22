# #186 — Dex ✨ Available only hides unobtainable forms

## What changed
- `pokevault-refactor/js/data.js`: `UNAVAILABLE_FORMS` (species → form → `'form'` | `'shiny'`) and
  `isFormUnavailable(speciesName, form, shinyQualifier)`. Seeded with Vivillon and Scatterbug
  `Fancy` and `Poké Ball` as `'form'`. No `'shiny'` entries.
- `pokevault-refactor/js/app.js` (`renderDexMissingView`): with Available only on, the shared
  form-narrowing helper (#181's `dropEvolvableForms`) also drops unavailable forms, so forms rows
  and #182 species-level sub-lines both lose them, and a dropped form can't come back. A
  species-level row whose only missing forms are unavailable is removed. The "No shiny in GO"
  species rule is unchanged (Shiny on only).
- Button `dex-shiny-avail` now shows in every Missing view (was Missing + Shiny only); tooltip
  updated in `index.html`. URL param `shinyavail` reused, old links still work.
- `pokevault-refactor/tests/dex-forms-loader.js`, `tests/dex_forms.test.js`: 10 new tests incl. a
  drift guard on `UNAVAILABLE_FORMS`.
- `RULES.md`, `index.html` v3.5.106, `HANDOFF.md`.

## Why
Mariellen wants Fancy / Poké Ball Vivillon gone from the Missing lists without a new toggle.

## Test results
Full Jest suite: 61 suites, 1189 passed, 42 skipped, 1 todo (this branch doesn't have #185's
test file). e2e runs in CI only.

## PR
https://github.com/mariellen/pokevault/pull/188 (branched from PR #184's branch; merge #184 first).

## Deviations
- Spewpa isn't in the table: it has no tracked form list (not in `COLLECTION_SETS`), so the drift
  guard would reject it and it never shows a Missing forms line anyway.
- The button keeps its label "✨ Available only".

## Open questions (Mariellen)
- Are Vivillon and Scatterbug Fancy and Poké Ball really unobtainable in GO? Only these are listed;
  nothing else was guessed.
- Any forms that exist but have no shiny yet (`'shiny'` kind)? None listed.
- OK to show the button in every Missing view (proposal in the issue)?
