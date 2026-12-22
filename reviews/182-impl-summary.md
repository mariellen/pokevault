# #182 — Dex Missing view: per-form breakdown on species with no shiny

## What changed
- `pokevault-refactor/js/app.js` (`renderDexMissingView`): after every filter, when any qualifier
  is active (shiny, lucky, hundo, Dmax, Gmax, league 100%), each species-level missing row that is
  owned and has a tracked form list gets the `Missing forms: …` sub-line, using the same
  `dexFormPredicate` and #181's ✗ Evolvable rule (`dropEvolvableForms`).
- `pokevault-refactor/tests/dex_forms.test.js`: 9 new tests (#182 block).
- `RULES.md` (Forms in the dex), `index.html` v3.5.104, `HANDOFF.md`.

## Why
Under Missing + Shiny, an owned species with zero shinies was a species-level row with no
sub-line, so Mariellen couldn't see which Deerling seasons, Vivillon patterns or Flabébé colours
she is missing shinies of.

## Test results
Full Jest suite: 60 suites, 1159 passed, 40 skipped, 1 todo. 4 of the new tests fail on #181's
code. e2e runs in CI only.

## PR
https://github.com/mariellen/pokevault/pull/184 (branched from #181's branch; merge #181 first).

## Deviations
- Issue's "Dmax" qualifier: with Dmax/Gmax only, species-level rows are the unowned species (the
  species-level test for those qualifiers starts from "not owned"), so owned species are already
  forms rows with a sub-line from #155/#181. Nothing extra was needed; test 7 covers Lucky, Hundo
  and league 100%.
- Lucky + IV-under ("Friendship Fridays"): the sub-line counts any lucky in that form, not only
  luckies under the IV bar, same as the existing forms rows.

## Open questions
- Do you want a way to hide forms that can't be obtained (e.g. shiny Fancy / Poké Ball Vivillon)?
  They stay in the list for now.
- Scatterbug/Spewpa rows aren't tagged yet, so they show every pattern until tagged.
