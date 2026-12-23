# #122 — Same role, same competition: impl summary

**Version:** v3.5.109 · **Branch:** `feature/122-same-role-competition` · **PR:** https://github.com/mariellen/pokevault/pull/190

## What changed
- `pokevault-refactor/js/config.js` — new `RULES.affordableBackupMaxRankGap = 1`.
- `pokevault-refactor/js/analyse.js`
  - **Backup rule (decision 23 Dec 2026, N = 1).** The `X_affordable` pick behind an expensive
    winner now also needs `Math.round(rank) >= Math.round(winnerRank) - 1`. A clear winner gets no
    backup. Nothing else about the backup changed (dust ≤ league affordable threshold, rank ≥ 90%).
    A winner that is already powered up has ~0 dust left, so it never reaches the expensive-winner
    path and never makes a backup (verified by test).
  - **Master keeper target in `best_overall`.** The #46 check compared candidates with the Master
    keeper's *current* name. When the keeper is an unevolved Pokémon (hundo Treecko → Sceptile), a
    caught Grovyle or a lower-IV caught Sceptile slipped through as "Best in family" Ⓡ. The pass now
    also compares against the keeper's Master evolution target (`slotEvoTarget(keeper, 'M')`): a
    pre-evolution of that target, or the same species (not `masterDemoted`), is suppressed, **only when
    its IV is not above the keeper's**. This is the original #122 symptom (lower stage re-recommended
    for Master when the final evolution is already kept) and the Grovyle CP 886 example.
- Tests: new `tests/analyse.issue122.test.js` (15 tests). Updated three older tests that encoded
  the old "backup at any gap" rule (`analyse.fixture` Group 29, `analyse.dust-twopass` Fix 1,
  `analyse.affordability-gate` Tests 1 and 2: alternative ranks moved into the 1-point window, or the
  assertion flipped to "no backup").
- `RULES.md` — §"Affordable winner vs expensive winner" and the `best_overall` row.
- `index.html` — v3.5.109.

## Why
Issue #122 asks that candidates in the same role (same species, same league) compete whichever stage
they are at, that different roles in one line are all kept, and that a backup is kept only for a
near-tie. Pools were already keyed on the evolution target for capped leagues (a caught Feraligatr and a
Totodile→Feraligatr share the Great-as-Feraligatr pool), so the Totodile line in export 402 already
matched the intended behaviour; the gaps were the backup rule and the `best_overall` check.

## Test results
Full Jest suite: 64 suites, **1234 passed**, 44 skipped, 1 todo (was 1219). The new tests fail on
main (6 of them) and pass on the branch; the "different roles still kept" tests pass on both.
Playwright can't download browsers in this session; e2e runs in CI.

## Export 402 (13,466 rows, run through `analyse()` before and after)
149 rows change in decision, slot, star or nick (112 nick changes). 78 favourited rows go gold → red.
- **Backup 1-point rule — 62 rows.** 55 backups dropped (52 keep → review). In a few families the
  freed Pokémon then wins another slot (e.g. Blitzle CP 758 now Best Great Ⓖ99, Ponyta CP 1280
  Ⓖ98, Tinkatuff CP 1254 Ⓖ100), which moves the previous holder to review.
- **Master keeper target — 87 rows.** 85 lose `best_overall`: 46 go keep → review, 39 stay keep
  (Lucky or hundo, nick changes only, e.g. hundo Dratini `DragoniteⒽ` → `Dratini100mⒽ`, the same
  form other redundant hundos already have).
- **Treecko line:** Treecko CP 862 loses the cyan Great backup (`GrovyleⒼ92` → review); Grovyle
  CP 886 loses `SceptileⓇ67` → review `Grovyl97g91u`, no star.

Full list (not committed): project file `pokevault/issue-122/export402-changes-122.csv`.

### Keeper-target rows that move keep → review
| Pokémon | CP | IV | Before | After | Star after |
|---|---|---|---|---|---|
| Bagon | 493 | 97.8 | SalamenceⓇ98 | Bagon98m | gold |
| Whiscash | 863 | 82.2 | WhiscashⓇ82 | Whiscash96u | red |
| Weepinbell | 775 | 95.6 | VictreebeⓇ96 | Weepinbel96m | red |
| Clefable | 1727 | 93.3 | ClefableⓇ93 | Clefable93m | red |
| Crustle | 478 | 82.2 | CrustleⓇ82 | Crustle90u | red |
| Fidough | 558 | 95.6 | DachsbunⓇ96 | Fidough96m | gold |
| Fletchinder | 616 | 86.7 | TalonflamⓇ87 | Fletch98u87m | red |
| Frillish | 531 | 93.3 | JellicentⓇ93 | Frillish93m | gold |
| Haunter | 1490 | 82.2 | GengarⓇ82 | Haunter95u | red |
| Grubbin | 274 | 93.3 | VikavoltⓇ93 | Grubbi94g93m | gold |
| Houndoom | 115 | 95.6 | HoundoomⓇ96 | Houndoom96m | red |
| Magikarp | 156 | 97.8 | GyaradosⓇ98 | Magikarp98m | gold |
| Toxapex | 1500 | 93.3 | ToxapexⓇ93 | Toxape99u93m | red |
| Mabosstiff | 1668 | 91.1 | MabosstifⓇ91 | Mabosstif91m | red |
| Cinccino | 920 | 73.3 | CinccinoⓇ73 | Cinccino90u | red |
| Natu | 951 | 95.6 | XatuⓇ96 | Natu96m | gold |
| Nickit | 467 | 97.8 | ThievulⓇ98 | Nickit98m | gold |
| Pancham | 846 | 95.6 | PangoroⓇ96 | Pancham96m | gold |
| Pawmo | 1008 | 60 | PawmotⓇ60 | Pawmo96u | red |
| Donphan | 1460 | 22.2 | DonphanⓇ22 | Donphan94g | red |
| Pidgeotto | 500 | 93.3 | PidgeotⓇ93 | Pidgeotto93m | red |
| Pidove | 86 | 91.1 | UnfezantⓇ91 | Pidove91m | gold |
| Tranquill | 224 | 75.6 | UnfezantⓇ76 | Tranqu94g76m | red |
| Trumbeak | 271 | 75.6 | ToucannonⓇ76 | Trumbe96l94u | red |
| Forretress | 954 | 80 | ForretresⓇ80 | Forretres90u | none |
| Prinplup | 499 | 66.7 | EmpoleonⓇ67 | Prinplup95l | red |
| Octillery | 1495 | 88.9 | OctilleryⓇ89 | Octillery94u | red |
| Rhyperior | 1174 | 40 | RhyperiorⓇ40 | Rhyperior98u | red |
| Sandile | 586 | 95.6 | KrookodilⓇ96 | Sandile96m | gold |
| Scorbunny | 781 | 97.8 | CinderaceⓇ98 | Scorbunny98m | gold |
| Grafaiai | 1486 | 84.4 | GrafaiaiⓇ84 | Grafaiai96u | red |
| Sizzlipede | 741 | 95.6 | CentiskorⓇ96 | Sizzliped96m | gold |
| Frosmoth | 1500 | 75.6 | FrosmothⓇ76 | Frosmoth95g | red |
| Ariados | 728 | 77.8 | AriadosⓇ78 | Ariados94u | none |
| Wyrdeer | 1157 | 91.1 | WyrdeerⓇ91 | Wyrdeer91m | red |
| Stunky | 482 | 93.3 | SkuntankⓇ93 | Stunky93m | gold |
| Sunflora | 1673 | 84.4 | SunfloraⓇ84 | Sunflora98u | red |
| Blaziken | 1994 | 88.9 | BlazikenⓇ89 | Blaziken93u | red |
| Grovyle | 886 | 66.7 | SceptileⓇ67 | Grovyl97g91u | none |
| Turtwig | 670 | 93.3 | TorterraⓇ93 | Turtwig93m | cyan |
| Seismitoad | 1298 | 91.1 | SeismitoaⓇ91 | Seismitoa91m | red |
| Varoom | 643 | 95.6 | RevavroomⓇ96 | Varoom96m | gold |
| Revavroom | 570 | 93.3 | RevavroomⓇ93 | Revavroom93m | red |
| Cofagrigus | 465 | 42.2 | CofagriguⓇ42 | Cofagrigu91l | red |
| Yamper | 34 | 95.6 | BoltundⓇ96 | Yamper96m | gold |
| Linoone | 700 | 91.1 | LinooneⓇ91 | Linoon99u91m | red |

### Backup-rule rows

| Pokémon | CP | IV | Before | After | Decision after |
|---|---|---|---|---|---|
| Applin | 589 | 82.2 | DipplinⓊ94 (U_affordable) | Applin94u () | review |
| Beldum | 715 | 77.8 | MetangⒼ95 (G_affordable) | Beldum95g () | review |
| Bellsprout | 349 | 64.4 | VictreebeⓊ95 (U_affordable) | Bellsp95u94l () | review |
| Bellsprout | 806 | 80 | VictreebeⓊ97 (U_affordable) | Bellsp97u91g () | review |
| Bellsprout | 831 | 71.1 | WeepinbelⒼ96 (G_affordable) | Bellsp97u96g () | review |
| Blitzle | 758 | 86.7 | ZebstrikaⓊ95 (U_affordable) | BlitzlⒼ99 (G) | keep |
| Blitzle | 684 | 75.6 | BlitzlⒼ94 (G) | Blitzl94g76m () | review |
| Bulbasaur | 812 | 68.9 | IvysaurⒼ95 (G_affordable) | Bulbasaur95g () | review |
| Chespin | 710 | 53.3 | QuilladinⒼ90 (G_affordable) | Chespi92u90g () | review |
| Quilava | 1182 | 66.7 | QuilavaⒼ93 (G_affordable) | Quilav93g93u () | review |
| Doduo | 1048 | 82.2 | DodrioⓊ96 (U_affordable) | Doduo96u () | review |
| Drifloon | 1026 | 88.9 | DrifblimⓊ90 (U_affordable) | Drifloon90u () | review |
| Farfetch'd | 1236 | 64.4 | Farfetch'Ⓖ97 (G_affordable) | Farfet97g97u () | review |
| Vibrava | 409 | 51.1 | Vibrav55g51m (L,L_tentative) | Vibrava51t () | trade |
| Trapinch | 438 | 68.9 | FlygonⓊ92 (U_affordable) | Vibravaⓛ95 (L) | keep |
| Froakie | 747 | 71.1 | FrogadierⒼ97 (G_affordable) | Froaki99u97g () | review |
| Gothita | 720 | 86.7 | GothitellⓊ90 (U_affordable) | Gothita90u () | review |
| Greavard | 734 | 57.8 | HoundstonⓊ97 (U_affordable) | Greavard97u () | review |
| Heatmor | 2001 | 80 | HeatmorⓊ97 (U_affordable) | Heatmor97u () | review |
| Hitmonlee | 1112 | 66.7 | HitmonleeⓊ95 (U_affordable) | HitmonleeⒼ99 (G) | keep |
| Hitmonlee | 816 | 55.6 | HitmonleeⒼ99 (G) | Hitmon99g95u () | review |
| Hoppip | 475 | 75.6 | Hoppipⓛ93 (L_affordable) | Hoppip93l91g () | review |
| Hoppip | 473 | 73.3 | JumpluffⒼ96 (G_affordable) | Hoppipⓛ96 (L_affordable) | keep |
| Inkay | 796 | 84.4 | MalamarⓊ93 (U_affordable) | Inkay93u () | review |
| Lapras | 1972 | 48.9 | LaprasⓊ95 (U_affordable) | Lapras95u () | review |
| Lechonk | 483 | 40 | Lechonkⓛ97 (L_affordable) | Lechonk97l () | review |
| Lunatone | 366 | 77.8 | Lunatone78m (M) | Lu100u99l92g () | review |
| Lunatone | 2092 | 88.9 | LunatoneⓊ93 (U_affordable) | Lunatone89m (M) | review |
| Magnemite | 1094 | 73.3 | MagnetonⓊ96 (U_affordable) | Magnemite96u () | review |
| Meowth | 527 | 55.6 | PersianⒼ98 (G_affordable) | Meowth98g () | review |
| Mudkip | 852 | 57.8 | MarshtompⒼ94 (G_affordable) | Mudkip98u94g () | review |
| Noibat | 132 | 66.7 | NoivernⒼ94 (G) | Noibat94g93u (L,L_tentative) | review |
| Noibat | 130 | 68.9 | NoivernⓊ95 (U_affordable) | NoivernⒼ95 (G) | keep |
| Oddish | 1059 | 75.6 | GloomⒼ98 (G_affordable) | Oddish99u98g () | review |
| Onix | 895 | 73.3 | SteelixⓊ93 (U_affordable) | Onix93u () | review |
| Oricorio | 2098 | 91.1 | OricorioⓊ92 (U_affordable) | Oricor92u91m () | review |
| Oshawott | 766 | 60 | DewottⒼ98 (G_affordable) | Oshawo99u98g () | review |
| Pawmi | 470 | 73.3 | Pawmiⓛ96 (L_affordable) | Pawmi98u96l () | review |
| Petilil | 589 | 66.7 | LilligantⓊ94 (U_affordable) | Petilil94u () | review |
| Ponyta | 1280 | 75.6 | RapidashⓊ98 (U_affordable) | PonytaⒼ98 (G) | keep |
| Ponyta | 1464 | 82.2 | PonytaⒼ95 (G) | Ponyta95g94u () | review |
| Ponyta | 1435 | 64.4 | RapidashⓊ98 (U_affordable) | PonytaⒼ94 (G) | keep |
| Ponyta | 1069 | 62.2 | PonytaⒼ92 (G) | Ponyta92g () | review |
| Rhyhorn | 1258 | 68.9 | RhyhornⒼ92 (G_affordable) | Rhyhor98u92g () | review |
| Rookidee | 498 | 73.3 | CorviknigⓊ94 (U_affordable) | Rookid94u92l () | review |
| Sandygast | 977 | 73.3 | PalossandⓊ93 (U_affordable) | Sandygast93u () | review |
| Shellder | 700 | 68.9 | CloysterⓊ90 (U_affordable) | Shellder90u () | review |
| Skorupi | 785 | 71.1 | DrapionⓊ96 (U_affordable) | Skorupi96u () | review |
| Snubbull | 243 | 46.7 | GranbullⓊ94 (U_affordable) | Snubbull94u () | review |
| Sprigatito | 800 | 75.6 | FloragatoⒼ96 (G_affordable) | Spriga97u96g () | review |
| Tinkatink | 491 | 100 | TinkatuⒼ100Ⓗ (G,hundo) | Tinkati100mⒽ (hundo) | keep |
| Tinkatuff | 1254 | 91.1 | TinkatonⓊ98 (U_affordable) | TinkatⒼ100 (G) | keep |
| Tirtouga | 648 | 84.4 | CarracostⓊ93 (U_affordable) | TirtougⒼ96 (G) | keep |
| Togetic | 1343 | 66.7 | TogeticⒼ98 (G_affordable) | Togetic98g () | review |
| Treecko | 862 | 73.3 | GrovyleⒼ92 (G_affordable) | Treeck95u92g () | review |
| Trubbish | 868 | 82.2 | GarbodorⓊ90 (U_affordable) | Trubbish90u () | review |
| Tyrunt | 561 | 66.7 | TyruntⒼ91 (G_affordable) | Tyrunt95u91g () | review |
| Venipede | 547 | 60 | ScolipedeⓊ97 (U_affordable) | Venipede97u () | review |
| Venipede | 430 | 46.7 | Venipedeⓛ98 (L_affordable) | Venipede98l () | review |
| Wattrel | 609 | 77.8 | KilowattrⓊ93 (U_affordable) | Wattrel93u () | review |
| Wobbuffet | 1076 | 82.2 | WobbuffetⒼ90 (G_affordable) | Wobbuf90g90u () | review |
| Wobbuffet | 1069 | 82.2 | WobbuffetⓊ90 (U_affordable) | Wobbuf90g90u () | review |
| Zangoose | 1981 | 75.6 | ZangooseⓊ93 (U_affordable) | Zangoose93u () | review |
| Zigzagoon | 357 | 57.8 | LinooneⒼ93 (G_affordable) | Zigzagoon93g () | review |

## Deviations
- The decision comment expected Grovyle CP 886 to become `GrovyleⒼ97`. On export 402 that can't
  happen under the agreed rules: Treecko CP 68 is 98.51% (rounds to **99**) as Grovyle, so the caught
  Grovyle (97) is 2 points behind, and its Great dust (178k) is over the 150k affordable line. It goes
  to review instead of "Best in family". The tests lock the intended shape: with a 98% winner and
  affordable dust, the caught Grovyle does take the backup as `GrovyleⒼ97` over the 92% Treecko, and it
  wins outright when it outranks every Treecko heading for Grovyle.
- The keeper-target suppression is limited to candidates whose IV is not above the keeper's, to avoid
  dropping 37 higher-IV favourited pre-evolutions (e.g. Bulbasaur 97.8% `VenusaurⓇ98`) that lost
  Master only to a Lucky (+5 margin). See question 2.

## Open questions
1. Grovyle CP 886 on export 402: is review right (2 points behind a 99% Treecko, and over the dust
   line), or should a caught, already-evolved Pokémon get a wider gap or a cost exception so it shows
   as `GrovyleⒼ97`?
2. Should the 37 higher-IV non-Lucky pre-evolutions also drop to review when a Lucky is Best Master?
   That's what already happens when the Lucky keeper has been evolved (e.g. a Lucky Venusaur).
