# #176 — Evolution table completeness — impl summary (v3.5.108)

## What changed
- `pokevault-refactor/js/data.js`
  - `VALID_EVOLUTIONS`: 46 new entries, in the existing style (a pre-evolution lists every later
    stage, all branches; every middle stage has its own entry): Arctibax, Arrokuda, Bramblin, Budew
    (Roselia/Roserade), Capsakid, Carkol, Chewtle, Combusken, Cosmog (Cosmoem/Solgaleo/Lunala), Cufant,
    Dipplin, Doublade, Drakloak, Duosion, Duraludon, Finizen, Fletchinder, Flittle, Floragato, Gabite,
    Graveler, Hakamo-o, Hattrem, Krokorok, Lairon, Machoke, Marshtomp, Maschiff, Metang, Milcery,
    Morgrem, Mudbray, Naclstack, Nidorina, Poipole, Poliwhirl (Poliwrath/Politoed), Poltchageist,
    Prinplup, Pupitar, Quilava, Quilladin, Rellor, Silicobra, Tinkatuff, Type: Null, Vibrava.
    That is the issue's 30 plus 16 the issue said would exist for species not caught yet.
  - Empty entries `'Basculin':[]` and `'Genesect':[]` (never evolve in GO; see the non-gaps below).
  - `SPECIES_NAME_ALIASES` + `normSpeciesName()`: Pokégenie's `Bramleghast` → `Brambleghast`.
  - Header comment: the table is the allow-list for Pokégenie's targets.
- `pokevault-refactor/js/analyse.js` — `validateEvo`: a species with no entry logs **one** console
  warning per species per `analyse()` run (was one per row: 321 on export 402) and is counted;
  `analyse()` returns `diagnostics.missingEvolutionEntries` = `[{species, dropped}]`. The drop is
  unchanged. The "target not in the entry" warning is unchanged.
- `pokevault-refactor/scripts/build-evolution-reference.js` (new) — builds
  `tests/pokeapi-evolutions.json` from PokéAPI's `pokemon_species.csv` (`evolves_from_species_id`)
  and English names on GitHub, limited to species in `GO_BASE_STATS_BY_DEX` (pvpoke's gamemaster).
- `pokevault-refactor/tests/valid-evolutions-completeness.test.js` (new, 23 tests).
- `pokevault-refactor/tests/analyse.holding-nick-evo-target.test.js` — Cyndaquil comment updated
  (terminalEvo now reaches Typhlosion too); no assertion change.
- `RULES.md` — new "Evolution table = the allow-list" section (§8), Bramleghast alias, #174 notes
  updated.
- `pokevault-refactor/index.html` — 3.5.108.

## Why
`validateEvo` silently dropped Pokégenie's target for any species missing from the table, so
mid-stage Pokémon behaved as final stages (own name in nicks, wrong evo-target slot pool,
`terminalEvo` returned the species, not counted as a pre-evolution for best_overall suppression).
The issue asked for a whole-table audit, not only the 30 owned gaps; PokéAPI's chains found 46.

## Test results
- `npx jest`: 63 suites, 1219 passed, 44 skipped, 1 todo (1224 passed, 39 skipped with the personal
  export 402 present locally). e2e (Playwright) runs only in CI.
- Completeness: every species in the PokéAPI reference has an entry (base or regional) listing every
  later stage with a final stage last; no entry lists a target outside the real line; every non-empty
  key is a species PokéAPI says evolves. The test fails on main with the 46 gaps.
- Gabite Name(U)=Garchomp → `evolvedNameU==='Garchomp'`, lone Ultra keeper `GarchompⓊ96`, a better
  Gible→Garchomp in the same family takes the Garchomp Ultra slot from it, holding-nick fallback
  `GarchompⓇ98`.
- Budew (Roselia/Roserade), Poliwhirl (Politoed/Poliwrath), Cosmog (Cosmoem/Solgaleo/Lunala),
  Bramblin → Brambleghast.
- Regression lock: Genesect→Shelgon/Salamence, Normal Basculin→Golisopod, Mime Jr.→Raticate/Rattata,
  Qwilfish→Elgyem/Beheeyem all still dropped; Hisui Basculin→Basculegion still accepted.
- Missing entry: three Mew rows with a bogus target → one warning, `{species:'Mew', dropped:6}`.
- Export 402 (skipped without the export): zero missing-entry warnings, every Gabite with
  Name(U)=Garchomp keeps it.

## Non-gaps (no table entry, as the issue asked)
Export 402 rows that produce them (all single rows):
- Index 12125 Genesect CP 1865 — Name (G/U) = Shelgon / Salamence.
- Index 12775 Basculin (Normal) CP 880 — Name (G/U/L) = Golisopod.
- Index 11895 Mime Jr. CP 595 — Name (G/U/L) = Raticate / Raticate / Rattata.
- Index 12390 Qwilfish CP 1155 — Name (G/U) = Elgyem / Beheeyem.

Mime Jr. and Qwilfish already had entries, so they were never "missing entry" warnings. Genesect and
Basculin had none; they now have empty entries so they show as known non-evolvers and export 402
reaches zero missing-entry warnings without accepting those targets.

## Export 402 before/after (`analyse()`, 13,466 rows, main v3.5.107 vs this branch)
- 221 rows change. 101 gain an `evolvedNameG`, 203 an `evolvedNameU`, 12 an `evolvedNameL`;
  76 nicks change; 45 rows change decision, slot or star (below). 36 rows change only the nick.
- The issue's two Gabite examples do **not** become `GarchompⓊ96` / `GarchompⓇ96`: now that they
  compete as Garchomp candidates, both lose their slot. CP 504 (Ultra 95.7%) is in the Garchomp
  Ultra pool with Gible CP 289 (Ultra 96.5%, same dust), which wins it (`GarchompⓊ97`). CP 798
  lost best_overall because it is now a pre-evolution of the family's Master keeper (purified hundo
  Garchomp), the same rule every other family follows (§3, #46).
- Repo fixtures (`poke_genie_fixture.csv`, `lycanroc_fixture.csv`): no change.

| Species | CP | IV% | Decision | Slots | Star | Nick |
|---|---|---|---|---|---|---|
| Arctibax | 360 | 28.9 |  | U_affordable, best_overall → L |  | ArctibaxⓊ91 → Arctibaxⓛ100 |
| Arrokuda | 530 | 66.7 | review → trade | G, G_tentative → — |  | Arroku87g67m → Arrokuda67t |
| Arrokuda | 403 | 88.9 | trade → review | — → G, G_tentative |  | Arrokuda89t → Arrokuda89m |
| Bramblin | 154 | 66.7 | trade → review | — → L, L_tentative |  | Bramblin67t → Bramblin67m |
| Carkol | 918 | 40 | trade → review | — → G, G_tentative |  | Carkol40t → Carkol67g40m |
| Carkol | 19 | 62.2 |  | U, U_tentative → L, L_tentative |  |  |
| Chespin | 920 | 93.3 | review → keep | — → U |  | Chespin93m → QuillaⓊ100 |
| Chespin | 913 | 82.2 | keep → review | U → — | gold → red | QuilladiⓊ97 → Chespi97u82m |
| Duosion | 1316 | 51.1 | keep → review | U → — | green → none | DuosionⓊ91 → Duosio97g91u |
| Duosion | 405 | 37.8 |  | G, shadow → U, shadow |  | DuosionⒼ97p → ReuniclusⓊ92 |
| Duosion | 402 | 35.6 |  | G_tentative → G, G_tentative |  |  |
| Fletchinder | 616 | 86.7 |  | U → best_overall |  | FletchiⓊ98 → TalonflamⓇ87 |
| Flittle | 391 | 93.3 |  | — → U, U_tentative |  |  |
| Floragato | 207 | 64.4 | keep → review | U → — | gold → red | FloragatoⓊ95 → Florag98g95u |
| Frigibax | 1130 | 95.6 | review → keep | — → U |  | Frigibax96m → ArctibaⓊ100 |
| Frigibax | 1080 | 86.7 | keep → review | G → — | gold → red | FrigibⒼ99 → Frigib99g87m |
| Frigibax | 1077 | 91.1 |  | U → G |  | ArctibaxⓊ99 → FrigibⒼ99 |
| Frigibax | 207 | 28.9 | keep → review | L → — | gold → red | Arctibaxⓛ100 → Frigi100l91u |
| Gabite | 798 | 95.6 | keep → review | best_overall → — | gold → red | GabiteⓇ96 → Gabite96m |
| Gabite | 504 | 68.9 | keep → review | U_affordable → — | gold → red | GabiteⓊ96 → Gabite96u |
| Gabite | 78 | 60 | trade → review | — → L, L_tentative |  | Gabite60t → Gabite74u60m |
| Geodude | 1146 | 91.1 | review → keep | — → U |  | Geodude91m → GravelerⓊ99 |
| Geodude | 1100 | 77.8 |  | U → G |  | GravelerⓊ94 → GeodudⒼ94 |
| Graveler | 1225 | 53.3 | keep → review | U_affordable, best_overall → — | gold → red | GravelerⓊ91 → Gravel91g91u |
| Larvitar | 918 | 91.1 | review → keep | — → G |  | Larvitar91m → LarvitⒼ99 |
| Machoke | 248 | 51.1 | keep → review | best_overall → — | gold → red | MachokeⓇ51 → Machoke93l |
| Machop | 1152 | 80 | keep → review | G → — | gold → red | MachopⒼ97 → Machop97g80m |
| Machop | 1134 | 91.1 | review → keep | — → U |  | Machop91m → MachokeⓊ99 |
| Machop | 1054 | 86.7 |  | U → G |  | MachokeⓊ99 → MachopⒼ98 |
| Metagross | 2166 | 100 |  | best_overall, hundo → M, hundo |  | MetagrossⒽ → MetagroⓂ100Ⓗ |
| Metang | 738 | 100 |  | M, hundo → best_overall, hundo |  | MetangⓂ100Ⓗ → MetagrossⒽ |
| Morgrem | 460 | 68.9 | keep → review | best_overall → — | gold → red | MorgremⓇ69 → Morgrem97l |
| Mudbray | 630 | 84.4 | trade → review | — → G, G_tentative |  | Mudbray84t → Mudbray84m |
| Nidoqueen | 1474 | 91.1 |  | lucky, best_overall → U, U_tentative, lucky |  |  |
| Nidorina | 553 | 91.1 | review → keep | — → G |  | Nidori99g91m → NidoriⒼ99 |
| Nidorina | 485 | 44.4 | keep → review | U → — | gold → red | NidorinⓊ97 → Nidori97u44m |
| Nidorina | 481 | 95.6 |  | G, shadow → M, shadow |  | NidⒼ100$$$p✪ → NidoqueenⓇ96 |
| Poltchageist | 474 | 88.9 | trade → review | — → G, G_tentative |  | Poltchage89t → Poltchage89m |
| Pupitar | 587 | 44.4 | review → trade | U, U_tentative → — |  | Pupita88u44m → Pupitar44t |
| Quilava | 1182 | 66.7 |  | U → G_affordable |  | QuilavaⓊ93 → QuilavaⒼ93 |
| Roselia | 180 | 55.6 | review → trade | G, G_tentative → — |  | Roseli82g56m → Roselia56t |
| Tinkatuff | 1254 | 91.1 |  | best_overall → U_affordable |  | TinkatuffⓇ91 → TinkatonⓊ98 |
| Tinkatuff | 540 | 84.4 | keep → review | U → — | gold → red | TinkatuⓊ98 → Tinkat98u84m |
| Vibrava | 409 | 51.1 |  | G, G_tentative → L, L_tentative |  |  |
| Vibrava | 244 | 37.8 | review → trade | L, L_tentative → — |  | Vibrava38m → Vibrava38t |

## PR URL
https://github.com/mariellen/pokevault/pull/189

## Deviations
- Issue step 3 asks for a count "in the app's diagnostics/footer if one exists". There is none, so
  the count is only returned on `analyse()`'s result (`diagnostics.missingEvolutionEntries`) and the
  console warning. Showing it in the UI would need a new element.
- Genesect and Basculin got empty entries rather than no entry, so the export 402 "zero warnings"
  test can pass while still dropping their targets.
- `Bramleghast` → `Brambleghast` alias is not in the issue. The issue's list says
  "Bramblin→Bramleghast", copying Pokégenie's spelling; the species is Brambleghast (PokéAPI).
  Without the alias, Bramblin's target would still be dropped (as "not in it").
- No new regional (`Name|Form`) keys. Hisuian Sliggoo and Galarian Mr. Mime validate through their
  base entries already.

## Open questions
- Is `Bramleghast` Pokégenie's own typo, or what GO shows? If GO itself spells it Bramleghast, the
  alias should go (GO search would need that spelling). Not checked in game.
- Budew/Roselia family split (RULES §14) is a family-map vote issue, not the table; not changed.
