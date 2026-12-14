# Issue #167 — Import Forms / Set Forms refresh per-form keepers — impl summary

## What changed
- `pokevault-refactor/js/app.js`
  - Both `analyse()` call sites (CSV upload, `processCloudRows`) now keep their rows in `lastAnalysedRows`.
  - New `reanalyseCollection()`: re-runs `analyse(lastAnalysedRows)` and the same post-steps as a load
    (`mergeCandidateKeys`, nick convention, `applyOverridesToPokemon()`, `renderSummary`, `applyFilters`),
    then restores open families, open override panels, the page and the scroll position. Returns false
    (does nothing) when there are no rows or a load is in progress.
  - New `scheduleReanalyse()`: 300 ms debounce around it.
  - `confirmFormsImport()`: after the bulk save, calls `reanalyseCollection()` when at least one form saved;
    falls back to the old re-render plus a "reload to refresh keepers" toast if it can't.
  - `setOverride()`: calls `scheduleReanalyse()` for `special_form` / `vivillon_pattern`.
- `pokevault-refactor/js/supabase.js` — `applyOverridesToPokemon()` skips the form-override nick recompute
  for a Pokémon with the `collection_keep` slot, so `RaichuⓇ89` is not replaced by `Pikachu89m`.
- `pokevault-refactor/tests/forms-reanalyse.test.js` (new, 11 tests) and a `scheduleReanalyse` shim in
  `tests/set-override-loader.js`.
- `pokevault-refactor/index.html` 3.5.96 → 3.5.97; `RULES.md` new section; `HANDOFF.md`.

## Why
Per-form keepers are only computed inside `analyse()`'s family pass; the import and `setOverride` only
rebuilt the edited Pokémon's nick. `analyse()` already reads forms from `overridesCache`, so re-running it is
the issue's preferred fix and gives exactly the reload result. A per-family re-run was rejected: stable-key
de-dup and shiny reconcile work across the whole collection.

While testing, the re-run showed `Pikachu89m` instead of `RaichuⓇ89`: `applyOverridesToPokemon()` (which
the load path also runs once cloud overrides arrive) recomputed the nick via `resolveNickSlot()`, which has
no collection branch. Fixed there, so a normal reload is also correct.

## Test results
`npx jest`: 56 suites, 1032 passed, 39 skipped, 1 todo. The new tests fail on the keeper-nick assertions
if the `supabase.js` fix is reverted. Playwright not run locally (browser download blocked); runs in CI.

## PR URL
https://github.com/mariellen/pokevault/pull/168

## Deviations
- Only form fields trigger the re-run, per the issue. Shiny/Dynamax/Gigantamax ticks still update just the
  row until reload.

## Open questions
- Should shiny/Dynamax/Gigantamax override changes also re-run `analyse()`? Same mechanism would work.
- On a large collection on a phone the re-run may take about a second; no spinner is shown.
