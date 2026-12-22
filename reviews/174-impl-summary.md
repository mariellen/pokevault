# #174 — Ⓡ holding nick uses the evolution target — impl summary (v3.5.102)

## What changed
- `pokevault-refactor/js/analyse.js`
  - `buildNickname`: the `lucky` nick slot now sets `base` the same way as the Master slot
    (`evolvedNameU || evolvedNameG`, form qualifier stripped) and, when Pokégenie gives no target,
    falls back to `terminalEvoFor(p)` (the same fallback Dmax/Gmax already use). The existing
    form-prefix logic then runs on that base, so Alolan Vulpix → `NinetalesⓇ…` with no `|Alola`
    and no prefix.
  - The hundo-no-league branch inside the `lucky` slot uses that `base` instead of `p.name`
    (`DratiniⒽ` → `DragoniteⒽ`; suffix order `Ⓗ…*` unchanged).
  - `applyFallbackSlotDecision` (Lucky branch): a Lucky with no ≥90% **capped** league now builds its
    nick with the `lucky` slot instead of `M`. Same output as before (no Master winner reaches this
    branch, so `M` was `Ⓡ{rankPctM}` too), except for the evolution-target fallback. This keeps
    `analyse()` and the recompute paths (`resolveNickSlot` → `lucky`, used by `rebuildOverrideNick`,
    `applyOverridesToPokemon` and the nick-convention switch) on the same nick. The #126 tripwire
    test caught the divergence when only `buildNickname` was changed.
- `pokevault-refactor/tests/analyse.holding-nick-evo-target.test.js` — 20 tests (2 skip without
  the personal export).
- `RULES.md` — `Ⓡ` symbol row, Lucky / Hundo / Shadow sections, collection-keeper note, the
  `lucky` row in "Nick by slot", and a new "Holding nick names the evolution target (#174)" section.
- `pokevault-refactor/index.html` — 3.5.102 (3.5.101 is #175 / PR #177, merged into this branch from main).

## Why
The issue: the generic holding nick named the Pokémon after its current species, unlike the
Master slot and the per-form collection keepers. Fix follows the issue's order: Pokégenie's target
first, `terminalEvoFor` only as fallback (so incomplete chains like Cyndaquil still get Typhlosion).
Hundos use the evolved name too (decided by Mariellen, 22 Dec 2026).

## Test results
- `npx jest` (after merging main with #177): 61 suites, 1156 passed, 42 skipped, 1 todo.
- New file covers every case in the issue's "Tests to add": purified Tyrunt `TyrantruⓇ98*`,
  shadow Tyrunt `TyrantrumⓇ84`, best_overall and Lucky-no-league Squirtle `BlastoiseⓇ98`,
  Cyndaquil `TyphlosioⓇ93` (Pokégenie beats terminalEvo), Alolan Vulpix / Galarian Darumaka,
  Raichu / Tyrantrum unchanged, Eevee unchanged, Clone Pikachu `PikachuⓇ98`, nick override kept
  (only `suggestedNickname` changes), `DragoniteⒽ`, `DragoniteⒽ*`, `MamoswineⒽ`, `CameruptⒽ`.
- Export 402 smoke test (skipped when `tests/export402.csv` is absent) asserts the issue examples and
  that every best-in-family / best-shadow / hundo keeper's nick equals `buildNickname(p, resolveNickSlot(p))`.
- e2e (Playwright) runs only in CI.

## Export 402 before/after (`analyse()`, 13,466 rows, main with #177 vs this branch)
- Only `nickname` / `suggestedNickname` change: **80** rows. No decision, star, slot or reason change.
- 76 are exactly the issue's measured set (73 Ⓡ + 3 Ⓗ).
- 4 extra, all Lucky with no league and no Pokégenie target, via the `terminalEvoFor` fallback:
  Magmar ×3 `MagmarⓇ89` → `MagmortarⓇ89`, Porygon2 `Porygon2Ⓡ87` → `Porygon-ZⓇ87`.
  (Before #177 there was a 5th, Galarian Farfetch'd; #177 now gives it Pokégenie's Sirfetch'd target.)
- Repo fixtures: `poke_genie_fixture.csv` 1 change (`QwilfishⓇ93` → `OverqwilⓇ93`),
  `lycanroc_fixture.csv` none.

## PR URL
https://github.com/mariellen/pokevault/pull/178

## Deviations
- **Decided (Mariellen, 22 Dec 2026):** the 4 Lucky rows keep the evolved name, unless there is
  another reason to keep their own, such as being best in a league. Checked on export 402: none of
  the 4 is. Lucky Magmar CP 1341 holds only a tentative Great slot at 54% (Ultra 88%) inside the
  Lucky sub-group, below the 90% threshold; Magmar CP 232 holds the real Great slot (~100%).
  Magmar CP 674 / 1685 and Porygon2 CP 2494 hold no league slot. A Lucky that *is* best in a league
  gets that league's nick on its own species (`MagmarⒼ95`) and never reaches the Ⓡ holding nick;
  two tests lock both cases. No code change was needed.
- The Lucky branch change in `applyFallbackSlotDecision` is not in the issue. Without it, a Lucky
  with no Pokégenie target would get `MagmarⓇ89` from `analyse()` but `MagmortarⓇ89` after any
  override recompute (shiny toggle, cloud load). With it, both paths agree and the 4 Lucky rows above
  change (4 rows). If Mariellen prefers Lucky to keep its own name when Pokégenie gives no target, the
  fallback can be limited to non-Lucky Pokémon (one condition) and those 4 rows go back.

## Open questions / found along the way (not changed)
- Older divergence between `analyse()` and `resolveNickSlot()` for a Lucky with a ≥90% capped rank
  but no slot (e.g. Lucky Snivy `SerperiorⓊ98` from analyse, `SerperiorⓇ84` after a recompute),
  a shadow on its purify league, and a Rockruff review row. Present before this change; worth its
  own issue.
- Mid-stage species with no `VALID_EVOLUTIONS` entry still keep their own name (issue's "not in scope").
