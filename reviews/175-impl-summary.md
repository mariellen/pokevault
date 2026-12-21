# Issue #175 — Farfetch'd/Sirfetch'd apostrophes + GO search tokens — impl summary

## What changed
- `pokevault-refactor/js/data.js`
  - New `normSpeciesName(name)` — the one helper that turns curly/look-alike apostrophes
    (`’ ‘ ‛ ʼ ` ´ ′`) into a straight `'`. `normaliseRowSpeciesNames(r)` applies it to `Name`,
    `Name (G)`, `Name (U)`, `Name (L)` and returns a copy only when something changed.
  - `VALID_EVOLUTIONS`: `'Farfetch’d':['Sirfetch’d']` → `'Farfetch\'d':['Sirfetch\'d']`, same spelling as
    `'Farfetch\'d|Galar'`.
- `pokevault-refactor/js/analyse.js`
  - `analyse()` and `buildFamilyMap()` normalise every row first, so validateEvo, `VALID_EVOLUTIONS`,
    family keys, `BEST_MOVES`/`SHADOW_MOVES`, `GENDER_LOCKED_EVO`/`EVO_OVERRIDES` lookups and every
    `p.name` vs `evolvedName*` comparison see one spelling.
  - `validateEvo` normalises its argument (covers `EVO_OVERRIDES` targets); `evalMoves` normalises the
    name; `normSpeciesId` (base-stat id) also strips `’`/`‘`.
- `pokevault-refactor/js/render.js`
  - `goSpeciesToken` also strips curly apostrophes and keeps only the species of a `Name|Form` target.
  - Main-list row 🔍 (`rowSearchEsc`) uses `goSpeciesToken`.
- `pokevault-refactor/js/app.js`
  - `buildGoSearchStr` and `buildFamilySearchStr` use `goSpeciesToken`.
  - New `buildFamilyNamesSearchStr(allNames, regionalForm)` replaces three copies of the 🔍 + Fam /
    Cull 🔍 Fam logic (renderFamily, renderFamilyFiltered, openCullModal); outputs tokens, de-duped.
  - Purify modal 🔍 (`token&cpNNN&shadow`), Shiny modal 🔍 Me, Merge modal 🔍, Collection Tracker row
    tap, 📋 copy and running selection use `goSpeciesToken`.
- `pokevault-refactor/js/supabase.js` — `getFullFamily()` normalises the name (chain table is straight).
- `pokevault-refactor/scripts/compare-analyse.js` — new: before/after analysis diff for an export.
- Tests: new `tests/issue-175-apostrophes-go-search.test.js` (42 tests + 1 export-402 smoke test that
  skips when the file is absent) and `tests/go-search-loader.js` (all six JS files with DOM shims, so the
  real builders and modals run).
- `index.html` 3.5.100 → 3.5.101. `RULES.md`: "Species-name normalisation" (§8) and "All GO search
  strings go through goSpeciesToken" (§12). `HANDOFF.md`.

## Why
Pokégenie sends `Farfetch'd` (straight) in `Name` but `Sirfetch’d` (curly) in `Name (G/U/L)`, so
validateEvo dropped every Galarian Farfetch'd target (36 warnings on export 402). Four search builders
used the raw name, so 🔍 copied strings GO can't parse for 178 rows of export 402.

## Analysis diff
Export 402 wasn't available in the session (gitignored; not in the repo or project files).
- Repo fixtures (`poke_genie_fixture.csv`, `lycanroc_fixture.csv`, `synthetic-collection.csv`): 0 rows changed.
- A 104-row synthetic export with every affected species: `[validateEvo]` warnings 16 → 0; 6 rows changed,
  all Farfetch'd (Galar) or Sirfetch’d, nickname/targetEvo only (no decision, star or slot change).
  Full list in the PR description.
- Real diff: `node scripts/compare-analyse.js export402.csv /tmp/pv-main/pokevault-refactor/js js`
  (after `git worktree add /tmp/pv-main main`).

## Test results
`npx jest`: 60 suites, 1136 passed, 40 skipped, 1 todo. Reverting the row 🔍 fix fails three of the new
tests (checked). Playwright not run locally (browser download blocked); runs in CI.

## Deviations
- The issue says display names may keep what Pokégenie sends. Normalising once at ingest was the only
  way to make every engine comparison agree, so `Sirfetch’d` rows now display and nick as `Sirfetch'd`
  (straight apostrophe). Search strings never contain either.
- The issue lists base stats and BEST_MOVES lookups: neither table has a Farfetch'd/Sirfetch'd moves
  entry, so this only matters for base stats (Sirfetch'd purify estimates now use Sirfetch'd's own
  stats instead of falling back to the dex number).
- Beyond the four builders named in the issue, the Purify, Shiny and Merge modal 🔍 and the Collection
  Tracker copies also used raw names; they now use `goSpeciesToken` too.

## Open questions
- The export 402 diff still needs running locally (command above).
- `'Farfetch\'d'` (Kanto key) keeps `['Sirfetch\'d']` as the issue asked. If Pokégenie ever gives a Kanto
  Farfetch'd a Sirfetch'd target it would now be kept; making that entry `[]` would encode "only Galar
  evolves". Not changed without your call.
- Sirfetch'd rows still form their own family, separate from Galarian Farfetch'd (`865` vs `83|Galar`,
  pre-existing). Out of scope here.

## After merge (Mariellen)
Check the tokens in GO: `farfetchd`, `mrmime`, `mimejr`, `tapukoko`, `flabebe`, `nidoran♂`, `nidoran♀`.
Any correction is one line in `goSpeciesToken` (render.js).

## PR URL
https://github.com/mariellen/pokevault/pull/177
