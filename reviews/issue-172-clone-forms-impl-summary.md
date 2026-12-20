# Issue #172 — Clone forms + Clone Pikachu is final-stage — impl summary

## What changed
- `pokevault-refactor/js/data.js`
  - `FORM_DROPDOWNS.Venusaur/Charizard/Blastoise` = `'Unknown', 'None', 'Clone', 'Pikachu Visor'`.
  - `COSTUME_KEEPER_SPECIES` + `Venusaur`, `Charizard`, `Blastoise` (not `COLLECTION_SETS`).
  - New `NON_EVOLVING_FORMS = { Pikachu: new Set(['Clone']) }` and the one helper the engine reads,
    `isFinalStageForm(p)` (species + `specialForm||vivillonPattern`, normalised).
- `pokevault-refactor/js/analyse.js`
  - `terminalEvoFor(p)` — `terminalEvo(name, form)` unless `isFinalStageForm(p)`, then the Pokémon's
    own name. Used by the Dmax/Gmax nick path, purify dedup and the collection-keeper nick.
  - `applyFinalStageForm(p)` — run once right after overrides are read: clears `evolvedName/FormG/U/L`,
    zeroes the capped-league ranks/rank #/dust (they describe Raichu), sets `p.finalStageForm`.
  - `p.finalStageForm` skips the main slot loop (all leagues), the Master extra-candidate pool, the
    released-slot refill and `best_overall`. The ML grey-placeholder pass already skips
    costume-keeper species.
- Tests: new `tests/clone-forms.test.js` (21 tests); one more case in `tests/forms-reanalyse.test.js`
  (#167 refresh after setting Clone); `tests/pikachu-costume-dropdown.test.js` updated for the new
  starter lists.
- `index.html` 3.5.99 → 3.5.100. `RULES.md` new "Clone forms + final-stage forms" section; `HANDOFF.md`.

## Why
Clone Pikachu can't evolve, but the vault treated it like any Pikachu: Raichu target, Raichu league
ranks, a `RaichuⓇ…` nick, and a high-rank Clone could take a Great League slot from a real Raichu
candidate. Venusaur/Charizard/Blastoise Clones had no way to be tagged. Per the scope comment on the
issue, the final-stage rule is data-driven so more non-evolving costumes can be added by editing one list.

## Test results
`npx jest`: 59 suites, 1094 passed, 39 skipped, 1 todo. The engine tests in `clone-forms.test.js`
fail against the old `analyse.js` (checked). Playwright not run locally (browser download blocked); runs in CI.

## Surfaces checked
Set Forms / Import Forms (`planFormsImport` accepts Clone for Charizard and Pikachu, rejects it for
Eevee), override read path round-trip, `normalizeFormString`, dex missing forms (Clone not listed),
`buildRow` (no Raichu text on a Clone row), Cull modal (the keeper has the `collection` slot, so it is
protected; untagged/`None` unchanged), #167 refresh.

## Deviations
- The issue's list was `['Unknown','None','Clone']`. Those three species already had `'Pikachu Visor'`
  (#77), so it is kept at the end rather than dropped; removing it would orphan any Visor tags.
  Side effect: a tagged Visor Charizard/Venusaur/Blastoise now also gets the per-form keeper.
- A Clone Pikachu's Little/Great/Ultra columns now show `—` instead of Pokégenie's Raichu ranks, and
  the alt Raichu nick is gone.

## Open questions
- Which other Pikachu costumes have no Evolve button — add each to `NON_EVOLVING_FORMS.Pikachu`
  once confirmed in game.

## After merge (Mariellen)
Tag the clones with 🎨 Set Forms or a forms file, after the final Pokégenie rescan (blank Catch Date
rows are keyed on Original Scan Date, which a rescan overwrites).

## PR URL
https://github.com/mariellen/pokevault/pull/173
