# #191 — spare hundo nick uses the evolution target — impl summary (v3.5.110)

## What changed
- `pokevault-refactor/js/analyse.js` — `buildNickname`: a **spare hundo** (15/15/15, not Lucky, no
  `L`/`G`/`U`/`M` slot and no `best_overall`) is named after its evolution target in the `review`
  holding nick (and in the shiny-with-no-slot `Ⓡ` branch). Target = `evolvedNameU || evolvedNameG`
  (form qualifier stripped through the existing `evoDisplayName`), else `terminalEvoFor(p)`. Only the
  name changes; the mid (`100m`, `100u100m`, `100m93l`…) and suffixes (`Ⓗ`, `*`, `※`) are as before.
- `pokevault-refactor/tests/analyse.spare-hundo-nick.test.js` — 21 tests (2 skip without the personal export).
- `pokevault-refactor/tests/analyse.holding-nick-evo-target.test.js` — the #174 export 402 smoke test
  expected Numel CP 906 → `CameruptⒽ`; since #190 it is a spare hundo, so it now expects `Camerup100mⒽ`.
  (That test only runs when `tests/export402.csv` is present, so CI never saw it fail.)
- `RULES.md` — Hundo section (spare hundo rule) and the `review` row in "Nick by slot".
- `pokevault-refactor/index.html` — 3.5.110.

## Why
Decided on #174 that hundos use the evolved name. That only reached hundos holding `best_overall`
(the `lucky` nick slot). A hundo that lost `best_overall` to a better hundo in the family fell to the
`review` holding nick on its own species. Mariellen (23 Dec 2026): spare hundos read like
`Espath100mⒽ` — evolved name, `100m` mid kept, `Ⓗ` — so they differ from the family's best-overall
hundo (`EspathraⒽ`).

Note on length: `fitName` fills the name up to the 12-character limit, and GO counts `Ⓗ` as one
character (#19), so the Flittle example comes out `Espathr100mⒽ` (12 characters), one letter longer
than the issue's `Espath100mⒽ`. The rule ("12-character limit via fitName, as everywhere") is followed.

## Test results
- `npx jest`: 65 suites, 1251 passed, 46 skipped, 1 todo (without the personal export, as in CI).
  With `tests/export402.csv` present: 1258 passed, 39 skipped.
- e2e (Playwright) runs only in CI.

## Export 402 before/after (`scripts/compare-analyse.js`, 13,466 rows, main v3.5.109 vs this branch)
Export 410 is not in the project files, so export 402 was used. Only `nickname` changes, on **26** rows,
all spare hundos with an evolution target. No decision, star, slot, targetEvo or reason change.
Repo fixtures (`poke_genie_fixture.csv`, `lycanroc_fixture.csv`): no changes.

| Index | Pokémon | CP | Before | After |
|---|---|---|---|---|
| 938 | Pikachu (Normal) | 402 | Pikachu100mⒽ | Raichu100mⒽ |
| 2906 | Mareep | 821 | Mareep100mⒽ | Ampharo100mⒽ |
| 3125 | Spewpa | 205 | Spewpa100mⒽ | Vivillo100mⒽ |
| 3126 | Scatterbug | 211 | Scatter100mⒽ | Vivillo100mⒽ |
| 3254 | Scatterbug | 211 | Scatter100mⒽ | Vivillo100mⒽ |
| 3325 | Tinkatink | 491 | Tinkati100mⒽ | Tinkato100mⒽ |
| 3768 | Cottonee | 300 | Cottone100mⒽ | Whimsic100mⒽ |
| 4010 | Wattrel | 236 | Wattrel100mⒽ | Kilowat100mⒽ |
| 4738 | Fennekin | 440 | Fenneki100mⒽ | Delphox100mⒽ |
| 6931 | Frigibax | 17 | Frigiba100mⒽ | Baxcali100mⒽ |
| 7713 | Elekid | 689 | Elekid100mⒽ | Electab100mⒽ |
| 8167 | Flittle | 300 | Flittle100mⒽ | Espathr100mⒽ |
| 9402 | Nuzleaf | 526 | Nuzleaf100mⒽ | Shiftry100mⒽ |
| 9844 | Joltik | 230 | Jolt100m93lⒽ | Galv100m93lⒽ |
| 10066 | Mareep | 133 | Mareep100mⒽ | Ampharo100mⒽ |
| 10817 | Meowth (Normal) | 406 | Meowth100mⒽ | Persian100mⒽ |
| 11187 | Litwick | 196 | Litwick100mⒽ | Chandel100mⒽ |
| 11547 | Numel | 906 | Numel100mⒽ | Camerup100mⒽ |
| 12104 | Frigibax | 712 | Frigiba100mⒽ | Baxcali100mⒽ |
| 12263 | Woobat | 493 | Woobat100mⒽ | Swoobat100mⒽ |
| 12304 | Venipede | 545 | Veniped100mⒽ | Scolipe100mⒽ |
| 12399 | Elekid | 689 | Elekid100mⒽ | Electab100mⒽ |
| 12453 | Dreepy | 438 | Dreepy100mⒽ | Dragapu100mⒽ |
| 12486 | Pawniard | 819 | Pawniar100mⒽ | Bisharp100mⒽ |
| 12526 | Growlithe (Normal) | 533 | Growlit100mⒽ | Arcanin100mⒽ |
| 13276 | Charcadet | 418 | Charcad100mⒽ | Ceruled100mⒽ |

Unchanged spare hundos (already final, no target): Galarian Stunfisk, Vivillon, Baxcalibur, Furfrou,
Scizor, Komala, Golduck, Carbink. Elekid takes Pokégenie's Electabuzz target (not Electivire) and
Pawniard Pokégenie's Bisharp, per the "Pokégenie target first" rule. The Pikachu CP 402 row is an
untagged Pikachu; tagging it Clone keeps `Pikachu100mⒽ`.

## PR URL
https://github.com/mariellen/pokevault/pull/192
