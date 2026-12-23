# #197 — Collection keepers per evolution family, all keepers green — impl summary (v3.5.113)

## What changed
- `pokevault-refactor/js/data.js`
  - `FAMILY_FORM_KEEPER_LINES`: Scatterbug / Spewpa / Vivillon, Flabébé / Floette / Florges,
    Deerling / Sawsbuck, each listed earliest stage → final stage.
  - `familyFormKeeperLine(name)` → `{ line, stage }` or `null`.
- `pokevault-refactor/js/analyse.js`
  - Per-form keeper bucket: for a species in one of those lines the bucket is the analysed family
    (`members`) limited to that line + the form; everyone else keeps species + form (the old
    `m.name === p.name` guard). The comment block that described the guard is rewritten.
  - Winner sort: IV, favourite, **more evolved stage**, CP.
  - A tagged Spewpa enters the keeper block (it has no `COLLECTION_SETS` entry). An untagged Spewpa
    is ordinary, as before.
  - `isCollectionSetKeeperSpecies(name)`: `COLLECTION_SETS` species or a line species. Its keepers
    set `suggestStar` whatever their IV%, so they're green, or gold if favourited. Costume keepers
    keep the IV ≥ 90 gate and the grey star. The shiny exclusion is untouched.
- `pokevault-refactor/tests/family-form-keepers.test.js` — 18 tests covering every case the issue
  lists (9 of them fail on main).
- Updated old expectations that #197 replaces (grey → green for sub-90 `COLLECTION_SETS` keepers):
  `analyse.per-form-collection.test.js` (Squawkabilly Blue 84%, Florges Blue 84%),
  `genesect-drives.test.js` (drive keepers), `forms-unown.test.js` (lone sub-90 letter).
- `RULES.md` — per-form keeper section, star rule, nick note, Genesect note, star ladder 0d, slot
  table.
- `pokevault-refactor/index.html` — 3.5.113.

## Why
Form keepers were chosen per species, so a Monsoon Scatterbug and a Monsoon Vivillon were both kept.
Mariellen keeps one of each form per line and evolves it herself; Dex ✗ Evolvable already treats
"I can evolve it" as owning it.

## Checks the issue asked for
- **Nick (rule 5):** `terminalEvoFor` already resolves all three lines (Scatterbug/Spewpa →
  Vivillon, Flabébé/Floette → Florges, Deerling → Sawsbuck) through `VALID_EVOLUTIONS`; no change
  needed. Tests assert `VivillonⓇ98`, `FlorgesⓇ89`, `FlorgesⓇ91`, `SawsbuckⓇ91`, `SawsbuckⓇ96`.
- **Dex Missing (rule 6):** nothing depends on one keeper per species. `getMissingForms` and the
  family header badge count tagged members' forms, not the `collection` slot. The only reader of the
  `collection` slot outside `analyse()` is `cullDeletableCount` (keepers aren't deletable), which is
  what makes non-winners show in the Cull modal.
- **Families:** on export 402 each line is one analysed family (Scatterbug/Spewpa/Vivillon 458,
  Flabébé/Floette/Florges 59, Deerling/Sawsbuck 23).

## Test results
`npx jest`: 68 suites, 1323 passed, 47 skipped (personal exports), 1 todo. E2E runs in CI only
(Playwright browser download is blocked in the build session).

## Export 402
Export 402 has no pattern/colour/season tags (those are overrides), so the family change can't show
on it. Only 2 rows change: the Burn and Chill Genesect drive keepers (Pokégenie's own drive tag),
star grey → green. The issue's 67 → 37 count on export 410 with Mariellen's tags wasn't checked here
(export 410 and the tags aren't in the project files).

## Deviations / choices
- **Tagged Spewpa competes** in the Vivillon line and is starred like the others. The issue says an
  unscanned Spewpa needs no handling; it doesn't say what a tagged one does, so it follows "whichever
  stage it is".
- The favourite tie-break comes before the stage tie-break, as the issue orders them.

## PR URL
https://github.com/mariellen/pokevault/pull/198

## Open questions
None.
