# PokéVault — Business Rules & Design Reference

> Last updated: 2026-09-05 (audited against code, see §16)
> Verified against: v3.5.84
> Source of truth: analyse.js (refactor is canonical — HTML is retired)

This is the single canonical reference for PokéVault's analysis engine. Where any
description here disagrees with `analyse.js`, **`analyse.js` wins** and this document
is the bug. Use it to orient any new Claude session (coordinator, Claude Code, or Opus
review). Constants referenced as living in `config.js` / `render.js` are authoritative
in those files; this doc summarises their effect.

---

## Table of Contents

1. [Core Constants](#1-core-constants)
2. [Keep / Trade / Review Decision Logic](#2-keep--trade--review-decision-logic)
3. [Slot Assignment](#3-slot-assignment)
4. [Special Pokémon Type Rules](#4-special-pokémon-type-rules)
5. [Nickname Generation System](#5-nickname-generation-system)
6. [Star Ranking System](#6-star-ranking-system)
7. [Purification Simulation](#7-purification-simulation)
8. [Family Grouping Rules](#8-family-grouping-rules)
9. [Conflict Resolution](#9-conflict-resolution)
10. [Merge Candidate Detection](#10-merge-candidate-detection)
11. [Stable Key Format](#11-stable-key-format)
12. [Search](#12-search)
13. [Overrides (Supabase)](#13-overrides-supabase)
14. [Pending Bugs](#14-pending-bugs)
15. [Appendix — Slot Badges & Dynamax/Gigantamax Rules](#appendix--slot-badges--dynamaxgigantamax-rules)
16. [⚑ Coordinator Review](#-coordinator-review)

---

## 1. Core Constants

Defined in `config.js`.

### Data Source
- **Input:** Pokégenie CSV export.
- **Key columns:** `Name`, `Pokemon Number`, `Form`, `Gender`, `CP`, `HP`, `Atk IV`,
  `Def IV`, `Sta IV`, `IV Avg`, `Level Min/Max`, `Rank % (L/G/U)`, `Rank # (L/G/U)`,
  `Name (L/G/U)`, `Form (L/G/U)`, `Sha/Pur (L/G/U)`, `Dust Cost (L/G/U)`, `Lucky`, `Shadow/Purified`,
  `Favorite`, `Scan Date`, `Catch Date`, `Quick Move`, `Charge Move`, `Charge Move 2`.

### League Symbols (circled letters — displayed in nicknames)
| Symbol | Unicode | Meaning |
|--------|---------|---------|
| `ⓛ` | U+24DB | Little League (≤500 CP) |
| `Ⓖ` | U+24C6 | Great League (≤1500 CP) |
| `Ⓤ` | U+24CA | Ultra League (≤2500 CP) |
| `Ⓜ` | U+24C2 | Master League (no cap) — **confirmed Master slot WINNER** (`wonMasterSlot`) OR the **best-overall Dynamax** per max-evo target (`wonDynamaxMaster`) |
| `Ⓡ` | U+24C7 | Best overall, **no confirmed league slot** — used for Lucky (no league), best Gmax/Legendary with no league slot, slot-less Dynamax raid candidates, best Shadow with no slot, and Master *non-winners* / demoted Master keepers. The `Ⓡ` holding nick (Lucky-no-league, best overall, best shadow, purified best-in-family) is named after the **evolution target** (#174): `TyruntⓇ98*` → `TyrantruⓇ98*` |

> **`Ⓜ` vs `Ⓡ` is contextual, not a global rename.** The single non-shadow Master
> *winner* per family gets `Ⓜ` (via `wonMasterSlot`); the best Dynamax per max-evo target
> also gets `Ⓜ` (via the separate `wonDynamaxMaster` flag — different mechanism, same symbol).
> Demoted Master keepers, slot-less Dynamax, and all other no-league-slot "raid/best-overall"
> candidates keep `Ⓡ`. Do **not** sweep-replace one with the other.

### Nick Special Symbols
| Symbol | Constant | Meaning |
|--------|----------|---------|
| `100` | `PERFECT` | Displayed when rank rounds to 100% (✪ fails in GO after circled letters) |
| `⓪` | `NUNDO` | 0/0/0 Pokémon |
| `Ⓗ` | `HUNDO_SFX` | 15/15/15 IVs — appended to any nick where atkIV=defIV=staIV=15 |
| `Ⓓ` | — | Dynamax indicator — always shown on Dynamax nicks regardless of keep/trade |
| `Ⓧ` | — | Gigantamax indicator — always shown on Gigantamax nicks regardless of keep/trade |
| `※` | `SHINY_SFX` | Shiny suffix |
| `*` | — | Purified marker (replaced `✦`, which doesn't render in GO) |

### Nick Suffix Order (canonical — as emitted by `buildNickname`)
```
[name][ⓛ/Ⓖ/Ⓤ/Ⓜ/Ⓡ][IV%/rank%][$ /$$/$$$][p /p✪][Ⓓ/Ⓧ][Ⓗ][☆/b][※][*]
```

Built in this exact append order:
1. **Dust dollars** (`$`/`$$`/`$$$`) — only when dust > affordable threshold for the slot's league; suppressed entirely for hundos.
2. **Shadow purify** (`p` / `p✪`) — only for shadows with a `purifyLeague` and **no confirmed own-league slot** (the purify slot itself doesn't count).
3. **Dynamax** (`Ⓓ`).
4. **Gigantamax** (`Ⓧ`).
5. **Hundo** (`Ⓗ`) — whenever atkIV=defIV=staIV=15.
6. **Move flags** (`☆` = all best moves, no TMs; `b` = two moves with at least one best).
7. **Shiny** (`※`).
8. **Purified** (`*`) — **always the genuine final character, after `※`.**

> **The purified `*` is the last character, even after shiny `※`.** Raikou is the
> canary: a correct render is `RaikouⓂ100Ⓗ*` and, when shiny+purified,
> `…※*`. If `*` ever renders before `※`, the nick is wrong. (For the shiny *slot*
> specifically, `buildNickname` re-orders so the trailing pair is `※` then `*`.)

`fitName(name, mid, suf, 12)` maximises name length before truncating to GO's 12-char limit.

### Thresholds
| Constant | Value | Meaning |
|----------|-------|---------|
| `keepThreshold` | 90% | Minimum rank% to qualify for a confirmed keep slot |
| `dustExcludeThreshold` | 300,000 | Dust over this → non-final, non-legendary excluded from a league slot (when rank < 90%) |
| `dustWarnPerfect` | 200,000 | Warn if dust > this for a 100% rank |
| `dustWarnNormal` | 100,000 | Warn if dust > this for normal rank |
| `luckyMasterMargin` | 5 (pp) | Lucky's IV bonus (+5pp) in the Master-winner precedence comparison (§3) |

### Dust Affordability & Dollar-Suffix Thresholds (per league)
| League | Affordable | `$` | `$$` | `$$$` |
|--------|-----------|-----|------|-------|
| Little | 100k | 100k | 200k | 300k |
| Great | 150k | 150k | 250k | 350k |
| Ultra | 300k | 300k | 400k | 500k |
| Master | ∞ | — | — | — |

Dollar signs appear in nicks **only when dust exceeds the affordable threshold** for that
league, and are **suppressed entirely for hundos**.

---

## 2. Keep / Trade / Review Decision Logic

Decisions are assigned in priority order. **The first matching rule wins.** (Order as
implemented in the decision/nick block of `analyse.js`.)

| # | Condition | Decision | Reason string |
|---|-----------|----------|---------------|
| 1 | `nundo` slot (0/0/0) | `keep` | `Nundo — 0/0/0` |
| 2 | `wonDynamaxMaster` (best Dmax per max-evo target) | `keep` | `Best Dynamax — power up to Master` (nick `NameⓂ{IV%}Ⓓ`; sits **above** league slot so a capped-slot Dmax still renders `Ⓜ`) |
| 3 | League slot, confirmed (rank ≥ 90% **or** affordable-only backup) | `keep` | `Best <leagues>` / `Affordable backup for <league>` |
| 4 | League slot, best available but **below 90%** | `review` | `Best available for <leagues> (below 90% threshold)` |
| 5 | `lucky` slot | `keep` | `Lucky — always keep` |
| 6 | `shiny` / `shiny_lower` slot | `keep` | `Shiny — always favourite` |
| 7 | `dynamax` slot (slot-less Dmax raid candidate) | `keep` | `Best Dynamax — keep` (nick `NameⓇ{IV%}Ⓓ`) |
| 8 | `gigantamax` slot | `keep` | `Best Gigantamax — keep` |
| 9 | `best_overall` slot | `keep` | `Best Legendary — keep` (legendary) / `Best in family — keep` (non-legendary) |
| 10 | `shadow` slot | `keep` | `Best shadow — keep for raids/Master League` |
| 11 | `purified` slot | `keep` | `Best purified` |
| 12 | Qualifies in any league (≥90%) but not best in family | `review` | `≥90% but not best in family — review` |
| 13 | `collection` slot | `keep` | `Collection — best <form> kept for full set` |
| 14 | `isLucky` fallthrough (no slot above) | `keep` | `Lucky — always keep (Master/Raid candidate)` |
| 15 | Hundo (15/15/15) fallthrough | `keep` | `Hundo (15/15/15) — always keep` (sets `suggestStar=true`) |
| 16 | Everything else | `trade` | `IV X% — not best in any slot` |

**Collection edge case:** at rule 15, if the species is in `COLLECTION_SETS` and has no
`specialForm`/`vivillonPattern` set, the decision is upgraded to `review` with
`Collection species — set pattern in override panel` (prompts the user to set the form).

> **Implementation note — single dispatch point for rules 5–11 (v3.5.84, #126).** Rules 5–11
> above (`lucky`/`shiny`/`dynamax`/`gigantamax`/`best_overall`/`shadow`/`purified`) are **not**
> seven independent `if`/`else if` checks in the code — they're all resolved by ONE call,
> `resolveNickSlot(p)`, dispatched through `applyFallbackSlotDecision(p, isLegendary)`. This
> exists because the naive "seven independent `p.slots.includes(...)` checks in their own
> order" shape is exactly what caused two real regressions: issue #91 (an independent copy in
> `app.js` diverged from the engine), and issue #118 (a *third* independent copy inside
> `setOverride()`'s nick-preview code re-broke it after #91's fix). If you need to change the
> priority among these seven, change it **only** in `resolveNickSlot()` — every other call site
> (the decision block, `getNickSlot()` in `app.js`, the override-toggle preview) reads its
> answer rather than re-deriving it. `resolveNickSlot` legitimately collapses `lucky`/
> `best_overall`/`shadow` to the same `'lucky'` nick slot (all three render identical
> `buildNickname(p,'lucky')` output) — the decision block's `applyFallbackSlotDecision` picks
> the *reason string* among those three via a `p.slots.includes()` check that does **not**
> affect which nick is shown.

### Force-Keep Overrides (applied after the decision block)
- Manual decision override from Supabase → replaces the computed decision.
- `is_shiny` / `is_dynamax` / `is_gigantamax` overrides applied here (see §13 known-bug note about shiny set *after* nick build).

### Shiny Duplicate Reconciliation
When a family has multiple shinies, the highest `ivAvg` is kept (prefer `isFavorite` on
tie). All others → `decision='trade'`, reason `Shiny duplicate — <keeper> X% IV is keeper`.

---

## 3. Slot Assignment

Slots are internal tags marking what a Pokémon is being kept **for**.

### League slot priority order: **M → U → G → L** (higher leagues pick first)

### ⚠️ One Slot Per Pokémon (core rule — 2026-05-28)
Each *physical* Pokémon can win only **one** league slot. Once it wins any league slot it
is excluded from all other league competitions. This is what lets a CP:494 Marowak win
Great while the Little slot opens for the next-best candidate (e.g. Cubone → MarowakⓁ96).
Shadow / Lucky / gender variants are separate Pokémon objects and each win one slot
independently.

### Eligible candidates per evolution-stage group
- Must be ≤ league CP cap × 1.05 (5% rounding buffer).
- Non-final, non-legendary: excluded if dust > 300k **and** rank < 90%.
- Pre-evos for Ultra excluded if they have no valid evo path (`evolvedNameU` empty) and aren't final/legendary.
- **Committed-to-lower-league exclusion is evo-target-scoped:** a Pokémon committed to a
  lower league is excluded from Great/Ultra/Master **only when the evo target for that
  league is the SAME physical form** as the lower league's. Different evo targets (e.g.
  Skwovet-as-itself for Little vs Skwovet→Greedent for Ultra) are independent — both valid.
- **Master:** only final evolutions, with three exceptions:
  1. Hundo pre-evos always allowed.
  2. Pre-evo allowed when no evolved form exists in the group.
  3. Pre-evo allowed when it strictly outranks **all** final evos in the group.

### Master League single-keeper precedence (June 2026)
The per-evo-stage Master pass can confirm several non-shadow winners (it groups by variant
and evo stage), but Master allows **only ONE non-shadow keeper per family**. Reconcile to a
single winner by this precedence (`masterCmp`):

```
Hundo  >  Lucky-adjusted IV (Lucky +5pp)  >  shiny-lucky  >  purified  >  normal
         (raw ivAvg is the final deterministic tiebreak)
```

- **Lucky margin direction:** the comparison adds `luckyMasterMargin` (5pp) to a Lucky's
  IV. So a **non-Lucky wins only if its raw IV exceeds the Lucky's by MORE THAN 5pp.**
- **Category tiebreak** (`catRank`, used when adjusted IVs tie within 0.01): shiny-lucky (3)
  > lucky (2) > purified (1) > normal (0).
- Losers are **demoted**, not deleted: `masterDemoted=true`, M slot stripped,
  `hasBattleSlot`/`slotConfirmed` cleared so they can be reconsidered for capped leagues.
- A `masterDemoted` Pokémon **bypasses** the `speciesWithConfirmedKeeper` same-species dedup
  so it can still reach a `best_overall` slot and surface as `NameⓇ{IV%}` — it must not be
  stranded (this fixes the `…98m` bug).
- Shadows are untouched — they hold Master independently via the purify-push
  (`isPurifySlot` on the `M` league).

### Sorting within each group (best candidate wins)
Priority: **highest rounded rank% → prefer already-evolved → type-priority → cheapest
effective dust → higher raw rank → `isFavorite` → higher CP → `stableKey`**.
The last three (v3.5.58, Issue #22) are deterministic terminal tiebreaks so the slot winner
never flickers between sessions/data sources — the CSV scan index is **not** stable across
re-exports or a cloud reload, whereas `stableKey` (pokeNum|form|gender|IVs) is intrinsic.
`isFavorite` sits above CP (an already-starred Pokémon wins → saves unstar/restar in GO) but
**both are below the dust tiebreak**.

#### Rank comparison and dust tiebreak (regression-critical)
- **Rounded integer ranks.** All league rank percentages are rounded to the nearest whole
  number before slot competition. 99.6% and 99.9% both round to 100 and are **tied**.
- **Already-evolved wins the tie.** At equal rounded rank, an already-evolved Pokémon beats
  a pre-evolution that still needs evolving (evolution cost is implicit). Checked *before* dust.
- **Type-priority tiebreak (v3.5.54).** At equal rounded rank, after the already-evolved
  check and *before* dust, the comparator applies a type ladder — higher wins:
  **Shiny Gmax (6) > Gmax (5) > Shiny Dmax (4) > Dmax (3) > Shiny Normal (2) > Normal (1)**.
  Dmax/Gmax battle in normal form in PvP, so they share the capped pool with normals; this
  ladder only fires on an *exact rounded-rank tie*. **Lucky is not in the ladder** — it stays
  in its own `|lucky` sub-group and wins ties via the half-dust tiebreak below.
- **Dust tiebreak when rounded ranks are equal.** Lower effective dust wins (affordable-first).
- **Missing/null dust = 0.** A Pokémon already at/above the cap may export null dust; treat
  as `dust = 0` (already there, no investment) — the most affordable outcome, always wins
  the dust tiebreak against a same-ranked Pokémon with non-zero dust.
- **Lucky half-dust applies in the tiebreak** (`Math.round(dust/2)`), consistent with the
  affordable-alternative surfacing logic below.
- Comprehensive coverage lives in `analyse.dust_tiebreak.test.js` — must stay green.

**Rank tiers:** Tier 0 ≥99.99% (exact 100) · Tier 1 ≥99.0% · Tier 2 ≥90.0% ·
Tier 3 below 90% (tentative — review, no circled-letter nick).

**No hard floor for capped leagues (LL/GL/UL):** best-in-family always surfaces as review
regardless of rank. Master retains a 70% floor (ivAvg-based) in the next-best pass.
`slotConfirmed` requires rank ≥ `keepThreshold` — slot membership alone is not enough.

### Affordable winner vs expensive winner (#134 fix, 2026-09-10)
The **best-ranked candidate always wins the slot, regardless of cost** — `best = eligible[0]`,
where `eligible` is already sorted best-rank-first (§ tiebreak above). Cost never removes a
candidate from contention; it only decides which *additional* alternative gets surfaced
alongside the winner.

**Prior bug (#134/#95/#36):** an earlier "two-pass affordable-first" implementation replaced
the whole eligible pool with the affordable subset whenever ≥1 affordable candidate qualified
at ≥90%, discarding higher-ranked but expensive candidates *before any comparison happened*.
On the real collection this dropped 333 rank-≥90% members from their rightful slot (189
favourited → red star, 170 unfavourited → **no star at all**, silently deletable). Fixed by
letting the winner be chosen purely by rank, then layering the affordable-alternative logic
below on top of the true winner instead of a pre-filtered pool.

If the best candidate's effective dust exceeds the league's affordable threshold:
- The best candidate gets `isExpensiveWinner` → **blue star** (`suggestStarExpensive`), unless
  already favourited → **gold** (§ star colour reference above). **Fires at any evo stage**
  (no `isFinalEvoStage` guard on this path).
- The best affordable alternative (effective dust ≤ threshold, rank ≥ 90%) gets an
  `X_affordable` slot and `suggestStarCheaper` → **cyan**, unless already favourited → **gold**.
- **Near-tie only (#122, v3.5.109).** The alternative is kept only when its **rounded** league
  rank is within `RULES.affordableBackupMaxRankGap` (= **1**) point of the winner's rounded rank
  (99 vs 98 → backup; 99 vs 97 → none; 97 vs 92 → none). A clear winner gets no backup. A winner
  that is already powered up has ~0 dust left, so it never takes this expensive-winner path and
  never generates a backup. Legendaries and Master are unchanged (Master has no affordable
  threshold).

If the best candidate is itself affordable, it gets `isAffordableWinner` — **but only when
it is the final evo stage and confirmed** (the `isFinalEvoStage` guard remains on *this*
self-flag path only, not on the blue/expensive path). It does not pair with a cyan
alternative — a plain green/gold win, no partner.

### Special slots
| Slot | Rule |
|------|------|
| `shiny` | Best-IV shiny per family (highest `ivAvg`; prefer `isFavorite` on tie) |
| `shiny_lower` | All other shinies in family |
| `shadow` | Best-IV shadow per family |
| `purified` | Best-IV purified per family |
| `lucky` | Every Lucky gets one |
| `nundo` | Every 0/0/0 |
| `dynamax` | Assigned to **every** Dynamax without a capped league slot, kept as a raid candidate (`NameⓇ{IV%}Ⓓ`, IV-based — **no star**). The best-IV Dynamax per max-evo target additionally gets `wonDynamaxMaster` → `NameⓂ{IV%}Ⓓ` (Master power-up candidate, starred), even if it also holds a capped slot. Dynamax **compete with normals in the same capped pool** (best rounded rank wins; type-priority breaks exact ties — see §3 tiebreak) and are excluded from the regular Master pass. |
| `gigantamax` | Full parity with `dynamax` (v3.5.54). Assigned to **every** Gigantamax without a capped league slot (`NameⓇ{IV%}Ⓧ`, IV-based — **no star**). The best-IV Gigantamax per max-evo target gets `wonGigantamaxMaster` → `NameⓂ{IV%}Ⓧ` (Master power-up candidate, starred), even if it also holds a capped slot. Gmax compete with normals in the capped pool and are excluded from the regular Master pass. |
| `best_overall` | Best-IV per species with no confirmed league slot — **all species** (legendary and non-legendary; non-legendaries must qualify ≥90% in some league and have no confirmed family keeper unless `masterDemoted`). Also suppressed for a genuine **pre-evolution of the family's confirmed Master keeper** (#46) — checked via `VALID_EVOLUTIONS` evolves-into, by ANY keeper mechanism (ordinary pool winner, Dmax, Gmax), not a flag whitelist; does NOT suppress a `masterDemoted` sibling final evolution (branching families, e.g. Glaceon losing Master to Vaporeon — neither is the other's ancestor, both still surface). **#122 (v3.5.109):** the Master keeper's role is its **Master evolution target**, not its current name — a hundo Treecko holding Best Master is a Sceptile keeper. So a member is also suppressed when it is a pre-evolution of the keeper's target, or the same species as the target (and not `masterDemoted`), **provided its IV is not above the keeper's** (a higher-IV non-Lucky that lost Master only to the Lucky margin keeps its `best_overall`). Fixes a caught Grovyle CP 886 (67% IV) being kept as "Best in family" `SceptileⓇ67`. Nick: `NameⓇ{IV%}` |
| `collection` / `collection_keep` | Best IV per tagged form — `COLLECTION_SETS` species (#64) + `COSTUME_KEEPER_SPECIES` Pikachu family (#83) and Venusaur/Charizard/Blastoise (#172). Per evolution family (any stage) for Scatterbug/Spewpa/Vivillon, Flabébé/Floette/Florges and Deerling/Sawsbuck (#197); per species for the rest |

Shadow / purified / lucky are **separate slot groups** — a shadow Great winner and a regular
Great winner coexist in the same family. **Gender-dimorphic** species get separate slot
groups per gender (see §8).

### Sub-group keepThreshold & cross-variant Lucky suppression (v3.5.82, #91/#118/#119)

Because Shiny and Lucky each battle in their own private `|lucky` sub-group (§3 "Special
slots" above — a Shiny that is *also* Lucky lands in `|lucky`; a Shiny that is not Lucky
competes in the plain `''` pool with a type-priority tiebreak boost, see §3 sorting), a
sub-group with only one member can win its own tiny "competition" at any rank above 0% (the
v3.5.28 "no hard floor" rule, §3). Two guards prevent that trivial win from producing a real
league nick or from duplicating a slot the main pool already needs:

- **keepThreshold gate on the nick (issues #91, #118).** A Shiny or Lucky may render a real
  league/Master nick (`Ⓖ`/`Ⓤ`/`Ⓛ`/`Ⓜ`) **only** when it holds a slot at `rank ≥ keepThreshold`
  (or, for Master, `ivAvg ≥ keepThreshold`) — a purify-push slot counts too. Below that, it
  falls through to the shiny/lucky special-slot nick (`NameⓇ{IV%}※` / `NameⓇ{IV%}`), even
  though `p.slots` still contains the tentative league tag. Enforced by
  `hasConfirmedCappedSlot` / `hasLeagueSlot`'s trailing clause in the decision block:
  `!((p.isLucky||p.isShiny) && !hasConfirmedCappedSlot)`, and mirrored inside
  `resolveNickSlot()`'s own `leagueAllowed` check — see the single-dispatch note under §2.
  Confirmed example: a shiny-lucky Chesnaught winning its own 1-member `|lucky` Great
  sub-group at 21% must render `ChesnaugⓇ93※` (ivAvg-based), not `ChesnaugⒼ21※`.
  **Within this fallback, Shiny is checked before Lucky** — a Shiny+Lucky combo with no
  confirmed slot uses the ivAvg-based shiny fallback, not the Master-rank-based lucky
  fallback (they can disagree numerically; only the ivAvg-based one is correct here).
- **A Lucky's CONFIRMED slot blocks a same-SPECIES non-lucky win of the same league
  (issue #119).** The `|lucky` pool and the main (`''`) pool are independent competitions
  within the same evo-stage group — nothing stops both from separately winning, say, Ultra
  for the same species. Once a Lucky confirms (`≥90%`) a league, a post-pass strips that
  league from any **non-lucky, non-shadow, non-purified** member of the **literal same
  current species** (matched on `p.name`, not the eventual evo target) — the Lucky is both
  equal-or-better ranked (it won its own contention) and half dust, so a second
  recommendation for the identical role is redundant. Confirmed example: Lucky Dedenne at
  99% Ultra blocks a separate non-lucky Dedenne at 96% Ultra from also getting an Ultra
  recommendation.
  - **Deliberately scoped to species name, not evo target.** Flaaffy (Lucky) and Mareep
    (non-lucky) both battle toward `Ampharos` in Great, but they are **different current
    species** (different evolution investment) — this rule does **not** suppress Mareep's
    independent Great win. Only a literal same-species pair (e.g. Dedenne, which never
    evolves) triggers the suppression. Do not "fix" this to key on evo target — it was tried
    and breaks the Flaaffy/Mareep independence the Master-precedence section (§3, C2) and
    Group 5/36 fixture tests both rely on.
- Shadow and purified sub-groups are **untouched** by either guard — only Shiny/Lucky are in
  scope for the keepThreshold gate, and only the plain main pool is suppressible by Lucky.

### Standalone-species exclusion
If a Pokémon's `Name (G/U/L)` points to a `STANDALONE_SPECIES` (`Kleavor`, `Weezing|Galar`),
that league's `rankPct` is ignored and no slot is assigned for that league.

---

## 4. Special Pokémon Type Rules

### Shiny
- **Always keep** (forced, regardless of rank/slot). `isShiny` is set via Supabase override
  (Pokégenie doesn't export it).
- Best shiny → `shiny`; others → `shiny_lower`.
- Nick uses league symbol + rank% if a qualifying slot exists, else `NameⓇ{IV%}※`.
- **The name is the evolved target** for the displayed league (#47, v3.5.59) — e.g. a shiny
  Frigibax shown as Great renders `ArctibaxⒼ95※`, not `FrigibaxⒼ95※`. The no-league fallback
  uses the Ultra/Great evo target. Regional/battle-form targets get the same `|`-strip +
  short-form prefix as the L/G/U slots.
- `※` trails everything except a purified `*`. Duplicate shinies: highest IV keeps, others trade.

### Lucky
- **Always keep**, regardless of rank. Pays half effective dust in all cost calculations.
- With a qualifying league slot (≥90%): circled-letter nick for that league.
- Without: `NameⓇ{IV%}` (Master/Raid candidate), `Name` = evolution target (#174, see below),
  including the `terminalEvoFor` fallback when Pokégenie gives no target (Lucky Magmar →
  `MagmortarⓇ89`; decided by Mariellen 22 Dec 2026: evolved name unless there's another reason to
  keep its own, such as being best in a league — and a Lucky that is best in a league already gets
  that league's nick on its own species, e.g. `MagmarⒼ95`).
  analyse() builds it with the `lucky` nick slot (not `M`), so it matches the recompute paths.
- Separate slot sub-group — won't displace a regular same-species/league winner.
- In Master precedence, Lucky gets +5pp adjusted IV (see §3).

### Hundo (15/15/15)
- **Always keep**, `suggestStar=true` always. `Ⓗ` appended to any nick.
- Wins the Master precedence outright (highest tier). Nick `NameⓇ100Ⓗ` (no league) or
  `NameⒼ100Ⓗ` etc. with a league slot. A hundo kept with no league slot (best in family /
  "Hundo — always keep") is `NameⒽ`, named after the evolution target (#174, decided by
  Mariellen 22 Dec 2026): `DratiniⒽ` → `DragoniteⒽ`, `PiloswineⒽ` → `MamoswineⒽ`. Dust dollar-suffixes suppressed for hundos.
- **Spare hundo (#191, v3.5.110, decided by Mariellen 23 Dec 2026):** a hundo that is not Lucky and
  holds no league slot (L/G/U/M) and no `best_overall` — another hundo already holds the family's
  Master slot — keeps its review holding format but is named after the evolution target too:
  `Flittle100mⒽ` → `Espathr100mⒽ`, `Numel100mⒽ` → `Camerup100mⒽ`, `Tinkati100mⒽ` → `Tinkato100mⒽ`.
  So it reads differently from the family's best-overall hundo (`EspathraⒽ`). Same target rule as
  #174 (Pokégenie `Name (U)`, else `Name (G)`, else `terminalEvoFor(p)`), 12-character limit via
  `fitName` (the circled `Ⓗ` counts as one). Purified `…Ⓗ*`; a shiny spare hundo with no shiny slot
  keeps the shiny `Ⓡ` format on the evolved name (`EspathⓇ100Ⓗ※`). Unchanged: already-final species
  (`Tinkato100mⒽ`), Eevee with no target, Clone Pikachu, Lucky hundos, user nick overrides. Nick
  only: still kept, never traded.

### Nundo (0/0/0)
- **Always keep** — collector's item. Nick `Name⓪`, `nundo` slot, `decision='keep'`.

### Shadow (`Shadow/Purified = '1'`)
- Best shadow per family → `shadow` slot → keep. No-league nick: `NameⓇ{IV%}` (via the
  `lucky` slot handler), `Name` = evolution target (#174): shadow Tyrunt → `TyrantrumⓇ84`.
- Purify suffix `p` (or `p✪` if purified IVs would be 15/15/15) appended **only when the
  shadow holds no confirmed own-league slot** (purify slot excluded).
- If Pokégenie recommends purifying (`Sha/Pur(lg)=2`) and the purified `Rank %(lg) ≥ 90`
  (see §7), the shadow gets a purify league slot and league-style nick with `p` on the
  evolved target name.
- Frustration as fast move always generates a TM note.

### Purified (`Shadow/Purified = '2'`)
- Best purified per family → `purified` slot → keep.
- Nick suffix `*` (the genuine final character). Pays half dust to power up (effective-dust
  not yet applied in slot sorting for this path).

### Dynamax (June 2026 — refined v3.5.54 `dmax-gmax-league-rules-refinement`)
- Set via Supabase override (`is_dynamax`); not from CSV. Mutually exclusive with Gigantamax in-game.
- **All Dynamax are kept** (none traded). Game mechanic: Dmax battle in **normal form** in
  PvP (Max moves unavailable), and have their **own** Max Battle pool — so:
  - **Best Dynamax by IV per max-evo target** → `wonDynamaxMaster` → `NameⓂ{IV%}Ⓓ` — the one
    to power up to Master level (starred). Fires **even if** it also wins a capped league slot.
  - **Other Dynamax that win a capped league slot** → `NameⒼ/Ⓤ/ⓛ{rank}Ⓓ`.
  - **Other Dynamax with no slot** → `NameⓇ{IV%}Ⓓ` (IV-based) — kept as a raid candidate,
    **no star**.
  - **Nick `Name` = the final evolution** even when Pokégenie recommends staying unevolved for
    PvP (#60, v3.5.63). A Dmax/Gmax is a raid power-up, so a Dmax Electabuzz whose `Name (G/U)`
    is just `Electabuzz` still nicks `ElectiviⓂ96Ⓓ`. Resolved by `terminalEvo()` from
    `VALID_EVOLUTIONS`, form-aware (Galar Meowth→Perrserker, Hisui Growlithe→Arcanine, Kanto
    Meowth→Persian via regional-target exclusion). Applies **only** to the `dynamax`/`gigantamax`
    slots; branching families with no Pokégenie evo (Eevee) keep the base name; and a Dmax that
    *wins a capped PvP slot* routes through the L/G/U handler and keeps its Pokégenie name.
- **Dynamax COMPETE with regular Pokémon for capped league slots** (v3.5.54 — reverses the
  PR #27 `|dynamax` sub-group). Best rounded rank wins; an exact rounded-rank tie is broken
  by the type-priority ladder (Dmax (3) > Normal (1) — see §3). A Dmax that loses on rank
  gets no capped slot and falls to `NameⓇ{IV%}Ⓓ`.
- **Dynamax are excluded from the regular Master pass** — they never set `wonMasterSlot`
  (kept orthogonal). `wonDynamaxMaster` does not enter the non-shadow Master reconciliation
  or `best_overall`; it *does* count as a Master keeper for the ML-placeholder guard.
- Branching families (Eevee) key by final evo target, so Dmax →Vaporeon and →Flareon each
  surface their own `Ⓜ`.
- Suffix `Ⓓ` always shown. Decision routing: the `wonDynamaxMaster` branch sits **above**
  `hasLeagueSlot` so the best Dmax always renders `Ⓜ`, never the capped-league symbol.

### Gigantamax (full parity with Dynamax — v3.5.54)
- Set via Supabase override (`is_gigantamax`); not from CSV.
- Gmax is a **universal soldier**: it battles in normal form in PvP **and** has its own Max
  Battle pool (distinct from Dmax). Behaviour now mirrors Dynamax exactly:
  - **Best Gigantamax by IV per max-evo target** → `wonGigantamaxMaster` → `NameⓂ{IV%}Ⓧ`
    (Master power-up candidate, starred), even if it also wins a capped slot.
  - **Other Gmax that win a capped league slot** → `NameⒼ/Ⓤ/ⓛ{rank}Ⓧ`.
  - **Other Gmax with no slot** → `NameⓇ{IV%}Ⓧ` (IV-based) — kept as a raid candidate,
    **no star**. (Gmax are never traded — replaces the old trade + visibility-star behaviour.)
- Gmax **compete with normals** in the capped pool (type-priority: Gmax (5) > Dmax (3) >
  Normal (1)) and are **excluded from the regular Master pass**. `wonGigantamaxMaster` counts
  as a Master keeper for the ML-placeholder guard.
- Suffix `Ⓧ` always shown.

### Master League — three independent slots & Gmax suppression (v3.5.54)
Gmax, Dmax, and Normal serve non-substitutable Master roles (different Max Battle pools):
- **Best Gmax** (`wonGigantamaxMaster`) → `NameⓂ{IV%}Ⓧ` — PvP + Gmax Max Battles.
- **Best Dmax** (`wonDynamaxMaster`) → `NameⓂ{IV%}Ⓓ` — PvP + Dmax Max Battles.
- **Best Normal** (existing single-keeper logic) → `NameⓂ{IV%}` — **only if no Gmax in the family.**
- **Normal Master suppression (categorical, not IV-based):** if **any** Gmax exists in the
  family, the Normal Master winner is suppressed (`gmaxSuppressedNormal`) — Gmax owns the
  family's Master PvP slot:
  - **hundo** Normal → never traded; loses `Ⓜ` + `suggestStar` → `NameⓇ{IV%}Ⓗ`, **grey star**
    (`gmaxSuppressedHundo`).
  - **non-hundo** Normal → loses `Ⓜ` + star; routes through existing cull/review rules
    (kept out of `best_overall`, so a same-species capped winner's presence sends it to cull).

### Lucky non-winner (v3.5.54)
- A Lucky stays in its own `|lucky` capped sub-group. If multiple Luckies contend for one
  league slot, only the best wins; a **losing** Lucky (had a ≥`keepThreshold` capped claim but
  no slot) → `luckyNonWinner` → `NameⓇ{IV%}`, **no star**, **decision stays `keep`** (Lucky is
  never traded). Winners, pure raid/master Luckies (no capped claim), and Max/Master-flagged
  Luckies keep the `lucky` slot unchanged.
- **Lucky can never be recommended for trade**, full stop — every path through the decision
  block that reaches an `isLucky` member ends in `keep` (winner, non-winner, or the plain
  `isLucky` fallthrough).
- This is about **Lucky-vs-Lucky** contention. For **Lucky-vs-non-lucky** (a confirmed Lucky
  suppressing a same-species non-lucky win of the same league) see §3 "Sub-group keepThreshold
  & cross-variant Lucky suppression" (v3.5.82, #119) — a related but separate mechanism added
  much later.

### Legendary / Mythical / Ultra Beast
- Skip Master in regular league evaluation (handled by `best_overall`).
- Best-IV per species (not Dmax/Gmax, no league slot) → `best_overall` → keep, nick
  `NameⓇ{IV%}`. Dust exclusion threshold does **not** apply to these types.
- Duplicate with no slot → `trade`, visibility star.

### Urshifu (Single Strike / Rapid Strike)
- The two battle forms are split into **separate families** via `FORM_SPLIT_FORMS` (see §8),
  so each form keeps its own slot independently — added June 2026 (F5).

### Costumed
- `isCostumed=true` (override) → `suggestStar=true` always.

### Collection species — per-form keepers (#64, v3.5.64; extended #83, v3.5.73)
Eligibility is `isCollectionKeeperSpecies(name)` = a tracked `COLLECTION_SETS` species **or** a
`COSTUME_KEEPER_SPECIES` (Pikachu / Pichu / Raichu, #83; Venusaur / Charizard / Blastoise, #172). The latter get the same best-IV-per-form
keeper **without** a completeness set — Pikachu has 100+ costumes, so no "missing" badge.
- **Keep the BEST IV of EACH tagged form**, bucketed by `specialForm||vivillonPattern` (was
  top-N by IV across the whole species, which left rare forms unrepresented).
- **#197 (v3.5.113) — per evolution FAMILY for lines whose form carries through evolution.**
  `FAMILY_FORM_KEEPER_LINES` (data.js): Scatterbug / Spewpa / Vivillon (pattern), Flabébé /
  Floette / Florges (colour), Deerling / Sawsbuck (season). For these the bucket is **family +
  form**: one keeper per form across the whole line, whichever stage — she evolves the keeper
  herself when she wants the evolved form, and the Dex ✗ Evolvable view already counts "I can
  evolve it" as owning it. The family is the analysed family (the grouping the Cull modal shows),
  limited to that line. Every other keeper species (Furfrou, Squawkabilly, Unown, Genesect, and the
  `COSTUME_KEEPER_SPECIES` costumes) still buckets by **species + form**. A tagged Spewpa competes in
  the Vivillon line (Spewpa has no `COLLECTION_SETS` entry, so an untagged one is ordinary); an
  unscanned middle stage needs no handling.
  - **Winner:** highest `ivAvg`, then the **more evolved stage**, then favourite, then higher CP
    (#200, v3.5.114: stage now ranks before favourite; #197 had favourite first). Pokégenie keeps
    the old pre-evolution row after an evolve, same IVs, and that stale row can still carry a
    favourite flag — Flabébé Red 603 (favourite), Floette Red 870 and Florges Red 1840 at the same
    IVs are one Pokémon and collapse to Florges. Favourite only breaks ties within one stage.
    Single-stage sets (Furfrou, Squawkabilly, Unown, Genesect) are unaffected.
  - **Non-winners** get no `collection` slot and go through the normal pipeline (trade, or review
    if ≥90%), so they show in the Cull modal. E.g. a Scatterbug CP 210 Monsoon (98%) is the
    Monsoon keeper `VivillonⓇ98`; a Vivillon Monsoon CP 768 (82%) trades.
- **#83 — a tagged form means a real costume.** `'Unknown'` (not yet identified) and `'None'`
  (confirmed plain) are NOT costumes: those members get no keeper and compete normally. For
  `COSTUME_KEEPER_SPECIES` the Master-strip below applies **only to tagged** members, so an
  untagged / `'None'` Pikachu can still be an IV-based Master/best-overall keeper. (For
  `COLLECTION_SETS` species the strip stays unconditional — unchanged v3.5.64 behaviour — except a
  set with `keepMaster: true`, which is never stripped: Genesect, #194.) A set that lists `'None'`
  in its forms (Genesect's no-drive slot) treats `'None'` as a real form (`collectionCountsNone`).
- **Cosmetic collection-form species are NOT IV-based Master mons.** Master rank = IV%, so every
  species "qualifies"; the per-form keeper strips any `M`/`M_tentative` slot + affordability
  winner flags and is excluded from the ML grey-placeholder pass, so they render `NameⓇ{IV%}`
  collection keepers — never `Ⓜ`/cyan/blue. **Real Great/Ultra rank wins are untouched**
  (form-blind PvP — a Green Plumage that wins GL still gets its `Ⓖ` slot).
- **Star (#197, v3.5.113):** every `COLLECTION_SETS` keeper (Genesect included) and a Spewpa keeper
  is **green, gold if favourited, whatever its IV%** — it's the one of its form she keeps. The shiny
  exclusion is unchanged (a shiny keeper with no real PvP slot shows the shiny star). **Costume
  keepers** (`COSTUME_KEEPER_SPECIES`) keep the old rule: favourited → gold; `ivAvg ≥ keepThreshold
  (90)` → green; else → grey. (Before #197 every collection keeper used that IV rule.)
- No `specialForm`/`vivillonPattern` set → `review` to prompt the user ("set pattern").
- Nick: `NameⓇ{IV%}` — no colour/form prefix (decorative forms, #55), so a Blue Florges at 84% is
  `FlorgesⓇ84` (green since #197), not `BlueⓇ84`. **#83:** the name is the **final evolution** via
  `terminalEvoFor(p)` (= `terminalEvo(name, form)` unless the form never evolves, #172), so a
  Pikachu costume keeper is `RaichuⓇ98` but a Clone Pikachu keeper is `PikachuⓇ98`. This is a no-op for
  single-/final-stage collection species (Squawkabilly/Furfrou/Florges). For the #197 family lines it
  names the final stage whatever stage the keeper is: `VivillonⓇ98` (a Scatterbug or Spewpa),
  `FlorgesⓇ96` (a Flabébé or Floette), `SawsbuckⓇ91` (a Deerling) — no code change was needed. A form keeper that also
  wins a real league slot keeps the **league** nick (`RaichuⒼ99`) — that branch runs first.
  The generic `Ⓡ` holding nick now names the evolution target too (#174), with Pokégenie's target
  first — see "Holding nick names the evolution target" below.
- **Lucky/shiny** of a form keep via their own always-keep rules (per form) — orthogonal to the
  collection keeper.
- **Form strings** are canonical across `FORM_DROPDOWNS`/`COLLECTION_SETS`/`FORM_NICK_PREFIXES`
  (the four-way `Poké Ball` split was fixed in v3.5.64); legacy stored values are normalised on
  the override read path via `normalizeFormString`.
- **Missing-form badge** (`app.js`): the family header shows `N/M patterns · missing: …` (inline
  list capped at 3; full list in the tooltip), keyed by the same form bucket as the keeper.

### Unown letters (#170, v3.5.99)
- Unown is a `COLLECTION_SETS` species: 28 forms — the letters `A`–`Z`, `!` and `?`
  (`FORM_DROPDOWNS.Unown` = `'Unknown'` + those 28). Canonical strings are the bare letter / `!` /
  `?`, no "Unown " prefix. Pokégenie leaves `Form` blank for every Unown, so the letter is
  self-tagged (🎨 Set Forms or 📥 Import Forms).
- No new logic: the per-form collection keeper above applies. Best IV% of each tagged letter is kept
  (ties → favourite → higher CP) as `UnownⓇ{IV%}` (Unown is single-stage, no prefix); the Master slot
  is stripped; a real Great/Ultra/Little win keeps its league nick; lucky/shiny keep via their own
  rules per letter. The family badge reads `N/28 patterns` and the tooltip lists the missing letters.
- **Transition note:** until the letters are imported, untagged Unown that would have been `trade`
  become `review` ("Collection species — set pattern in override panel"), and none count as deletable
  in the Cull modal. Untagged Unown also lose any IV-based Master slot (the strip is unconditional for
  `COLLECTION_SETS`). This is the documented collection-species behaviour, not a regression. Unown
  that hold a real league slot, or are lucky/shiny/hundo, keep as before.
- `!` and `?` are stored literally. They never go into a GO search string (`FORM_SEARCH` has no Unown
  entries — in GO search `!` means NOT), the nick, or inline JS; HTML attributes go through `esc()`.

### Genesect drives (#194, v3.5.111)
- Genesect is a `COLLECTION_SETS` species: 5 forms — `None` (no drive), `Burn`, `Chill`, `Douse`,
  `Shock` (`FORM_DROPDOWNS.Genesect` = `'Unknown'`, `'None'`, then the drives alphabetically).
  Here `'None'` **is** a form: it fills the fifth slot of the set and the Dex Missing view
  (`collectionCountsNone(species)`; everywhere else `'None'` means "confirmed plain, no form").
- In game the drive is the colour of the block on top of its head: Chill lavender, Burn crimson,
  Douse blue, Shock gold, no drive orange. GO search can't find a drive, so there's no `FORM_SEARCH`
  entry, and drives are decorative: no nick prefix (#55).
- **One family.** `Burn`/`Chill`/`Douse`/`Shock` were taken out of `FORM_SPLIT_FORMS`, so the few
  Genesect that Pokégenie exports with a drive join the Normal ones in family `649`. Their
  Pokégenie `Form` counts as the tag when no manual tag is set (`POKEGENIE_FORM_TAGS` +
  `applyPokegenieFormTag`, run after the overrides; a manual tag, `'Unknown'` included, wins). The
  same values are cleared from `Form (G/U/L)` so they compete in the same league pools as the
  Normal ones (a drive doesn't change stats). Stable keys still include the Pokégenie form, so
  existing overrides keep working.
- **Keepers:** the best IV% of each tagged drive is kept (the per-form collection keeper above).
  **`keepMaster`:** Genesect is a real Master League/raid Pokémon, so its IV-based Master slot is
  not stripped — the overall best keeps `GenesectⓂ{IV%}` (and also fills its drive slot); the best
  of each other drive is `GenesectⓇ{IV%}` (green star whatever its IV% since #197; was grey under 90%). Non-best duplicates of a drive
  trade. Untagged Genesect go to `review` ("set pattern") instead of trade, so the mythical is never
  culled before its drive is set.
- **Shiny:** same as Furfrou/Vivillon — a shiny is in its drive's bucket. A shiny that is the best
  of its drive fills that slot (and keeps via the shiny rule); a lower-IV non-shiny of that drive
  trades.

### Holding nick names the evolution target (#174, v3.5.102)
- The shared `lucky` nick slot — Lucky with no league, `best_overall`, best `shadow`, purified
  best-in-family — and the hundo-no-league `NameⒽ` nick name the Pokémon after **what it will
  become**, not what it is now: purified Tyrunt `TyrantruⓇ98*`, shadow Tyrunt `TyrantrumⓇ84`,
  Squirtle `BlastoiseⓇ98`, Dratini `DragoniteⒽ`.
- Target = Pokégenie's `Name (U)`, else `Name (G)` (same as the Master slot), form qualifier
  stripped (`Ninetales|Alola` → `Ninetales`). Only when both are empty: `terminalEvoFor(p)`.
  Pokégenie comes first because it picks the evolution for this Pokémon's IVs; `terminalEvo`
  returns the species itself for a branching line. (Before #176 it also did so for incomplete
  chains such as Cyndaquil and Larvitar; the table is now complete — §8.)
- Unchanged: already-final species (`RaichuⓇ98`), branching families with no Pokégenie target
  (Eevee — `terminalEvo` is ambiguous), #172 final-stage forms (Clone Pikachu stays `PikachuⓇ…`),
  G/U/L/M/Dmax/Gmax nicks, per-form collection keepers, shiny nicks, `luckyNonWinner` /
  `gmaxSuppressedHundo` (kept-in-place, own name), and user nick overrides (✏ — only the suggestion
  changes). Nicks only: no decision, star, slot or reason changes.
- The 12-character limit truncates long targets as before (`fitName`): `TyrantruⓇ98*`,
  `TyphlosioⓇ93`, `ChesnaughⓇ98`. The limit is not changed.
- Mid-stage/newer species (Gabite, Pupitar, Quilava, …) used to lose Pokégenie's target in
  `validateEvo` for lack of a `VALID_EVOLUTIONS` entry and keep their own name. Fixed in #176
  (v3.5.108): they now get the evolved name (`GarchompⓊ…`).
- Rollout: the export has no record of the nick set in GO, so a changed suggestion on an
  already-favourited (gold) Pokémon is not highlighted; old in-game nicks like `TyruntⓇ98*` stay
  until renamed by hand.

### Clone forms + final-stage forms (#172, v3.5.100)
- **Clone Pokémon** (Clone Raid Day, 19 Dec 2026: Clone Pikachu, Venusaur, Charizard, Blastoise) are
  a cosmetic form Pokégenie can't see — it exports every one as `Form = Normal`. Tag them by hand
  (🎨 Set Forms or 📥 Import Forms). Shiny Clones don't exist; moves are ignored as for any CSV.
- `FORM_DROPDOWNS.Venusaur/Charizard/Blastoise` = `'Unknown'`, `'None'`, `'Clone'`, `'Pikachu Visor'`
  (Visor from #77 kept). The three are `COSTUME_KEEPER_SPECIES`, **not** `COLLECTION_SETS`: untagged
  and `'None'` members compete exactly as before (no "set pattern" review, no "missing" badge, Master
  not stripped); a tagged member gets the per-form keeper above (`CharizardⓇ{IV%}`, Master stripped,
  real Great/Ultra/Little wins untouched). There is no Mega logic in the engine, so nothing assumes
  a tagged member can Mega Evolve.
- **Final-stage forms.** `NON_EVOLVING_FORMS` (`data.js`, by species) lists tagged forms that can
  never evolve — seeded with Clone Pikachu only (no Evolve button in game). The engine asks one
  helper, `isFinalStageForm(p)`; a member it matches is final-stage:
  - **no evolution target** — `applyFinalStageForm` clears `evolvedName/FormG/U/L` right after the
    overrides are read, and `terminalEvoFor(p)` returns its own name. So no `G→Raichu` hint, no
    Raichu alt nick, and it sits in no Raichu evo-target slot group (it never counts as "committed"
    to Little or any league for the Pikachu→Raichu line);
  - **no league slot** (G/U/L/M, tentative, affordable, refill, best-overall) — Pokégenie's
    `Rank %`/dust for it describe Raichu, which it can't become, so those are zeroed (shown as `—`)
    and the Master passes skip it. A high-rank Clone therefore never displaces a real candidate;
  - **collection-only keeper** — best IV% per tagged form, nick `PikachuⓇ{IV%}`, star as for any
    collection keeper. It stays in the Pikachu family card (grouping unchanged).
  - Untagging re-reads the raw CSV values (every run re-parses the rows), so nothing is lost.
- **To add another non-evolving costume:** add its exact string to `NON_EVOLVING_FORMS.Pikachu`
  once it's confirmed in game (no Evolve button). No logic change. Don't guess.

### Family form filter options (#185, v3.5.107)
- The per-family form filter (`formFilterSelect`, `render.js`, added in #65) offers the **union of
  `FORM_DROPDOWNS` for every species present in the family** (members' names), worked out by
  `familyFormFilterOptions(primaryName, speciesNames)`. The primary species' own forms come first in
  their list order, then the other stages' forms alphabetically. `'Unknown'` is never an option and
  there are no duplicates.
- So a Bulbasaur/Charmander/Squirtle family with a Venusaur/Charizard/Blastoise in it offers
  `Pikachu Visor`, `Clone`, `None`. The Pikachu family is unchanged (the Pikachu list already holds
  every Pichu and Raichu form).
- The filter shows when any species in the family has a list, even if the primary has none. It
  shows nothing when no species has one. Filtering itself (`filterFamilyByForm`, `data-form`) is
  unchanged.

### Pikachu costume list (#77; extended #163, v3.5.95)
- The costume labels live in **one place only**: `FORM_DROPDOWNS.Pikachu` (`data.js`), `'Unknown'`
  then `'None'` pinned first, the rest alphabetical. Pichu and Raichu have their own shorter lists.
  Never copy the list anywhere else; the per-costume keeper keys off the species
  (`COSTUME_KEEPER_SPECIES`), not off costume names, so a newly added costume is a keeper as soon
  as it is set.
- To add a costume: insert the exact string alphabetically in the Pikachu list (and in Pichu/Raichu
  only if a Pokémon of that stage actually wears it). The #162 forms import rejects any string not
  in the species' own list.
- #163 added: `Astronaut`, `Captain`, `Cosmog Spacesuit`, `Egg Crown` (not `Sun Crown`),
  `Ethan Hat`, `Halloween 2026`, `Marathon Visor`, `Pikachu Belle`, `Pyrite Crown`,
  `Winter Carnival Outfit`, all Pikachu-only.

### Import forms file (#162, v3.5.96)
**📥 Import Forms** (toolbar, next to 🎨 Set Forms) bulk-applies costumes/forms from a CSV — the
same data the Set Forms modal sets one Pokémon at a time. First use: Pikachu-line costumes from the
offline screen-recording scanner (Pokégenie doesn't export costumes); works for any
`FORM_DROPDOWNS` species.
- **File format:** CSV with a header row; required columns `stable_key`, `special_form` (any order,
  case-insensitive); other columns ignored. UTF-8, BOM and CRLF tolerated.
- **Matching:** on the in-memory `p.stableKey` (§11, post-processing — so `_2` de-dup suffixes
  match). A key that changed (power-up without Pokégenie merge) simply shows as "not found".
- **Validation:** per Pokémon, against its own `FORM_DROPDOWNS[p.name]`. Anything not in that list
  (typo, a Pikachu costume on a Squawkabilly, a species with no list, blank, `Unknown`) is
  **rejected and listed, never added**.
- **Preview before saving:** counts + lists for will be set / already has a form (skipped) /
  already this form (no change) / rejected / key not found / duplicate keys (last one wins).
- **No-overwrite default:** "Overwrite forms I've already set" is OFF each time a file is chosen.
  "Already set" = a non-blank form other than `Unknown` (same as the Set Forms modal); `None`
  counts as set.
- **Write path:** identical to `setOverride` — both `special_form` and `vivillon_pattern` (#48 Q2
  lock-step), nick via the shared `rebuildOverrideNick` (`resolveNickSlot` → `buildNickname` →
  `applyNickOverride`, so a custom nick survives).
- **Bulk save:** `saveOverridesBulk` upserts `pokemon_overrides` in chunks of 150 (one request per
  chunk, never one per row). A failed chunk is rolled back (cache and on-screen form/nick) and
  listed as "not saved"; partial success is reported. Offline → cache only, like `saveOverride`.
  One re-render at the end.
- **Idempotent:** re-importing the same file puts every row in "already this form" → "Nothing to do".
- Pure planner: `planFormsImport(records, pokemon, {overwrite})` in `data.js`; tests in
  `tests/forms-import.test.js` and `tests/e2e/forms-import.spec.js`.

### Keepers refresh after a form change (#167, v3.5.97)
Per-form collection keepers (#64/#83: grey/green star, `RaichuⓇ{IV%}`, Master slot stripped,
other members demoted) are only computed inside `analyse()`'s family pass. A form change now
re-runs it, so keepers, stars, decisions and nicks match a reload without one.
- **How:** the rows `analyse()` last ran on (CSV upload or cloud load) are kept in
  `lastAnalysedRows`; `reanalyseCollection()` (`app.js`) re-runs `analyse()` on them (it reads the
  form from `overridesCache`), then the same steps as a load: nick convention,
  `applyOverridesToPokemon()`, summary and list re-render. It is a whole-collection run, not a
  per-family one (stable-key de-dup and shiny reconcile cross families); ~0.2–0.4 s for 6,000 rows.
- **When:** after a 📥 Import Forms confirm that saved at least one form (immediately), and after a
  single `setOverride` of `special_form`/`vivillon_pattern` (Set Forms modal, override panel),
  debounced 300 ms so quick picks run it once. Other override fields don't trigger it. Skipped
  while a collection load is in progress. If there are no rows to re-run on, the import falls back
  to a plain re-render plus a "reload to refresh keepers" toast.
- **View kept:** open families, open override panels, the page and the scroll position are restored
  after the re-render.
- **Keeper nick survives overrides:** `applyOverridesToPokemon()` no longer recomputes the nick of a
  Pokémon with the `collection_keep` slot from a form override. `resolveNickSlot()` has no collection
  branch, so the recompute replaced `RaichuⓇ89` with the holding nick (`Pikachu89m`). A user nick
  override on the keeper still wins.

### Forms in the dex (#155, v3.5.93)

Two kinds of forms, two lists — never merge them:
- **Real forms** (`SPECIES_FORMS`, `data.js`): Pokégenie exports these in the CSV `Form` column
  itself (Giratina, Dialga/Palkia, the Therian trio, Enamorus, Deoxys). Never add these species to
  `FORM_DROPDOWNS` — that list drives the Set Forms modal and would wrongly ask Mariellen to
  hand-tag a form Pokégenie already told us.
- **Self-tagged forms** (`FORM_DROPDOWNS` / `COLLECTION_SETS`): Pokégenie leaves `Form` blank;
  Mariellen records them herself via the Set Forms modal (`p.specialForm`/`p.vivillonPattern`).
  (Genesect, #194: Pokégenie exports a drive only now and then; when it does, that counts as the
  tag until she sets one.)

**Single-helper rule:** `getFormKey(p, speciesName)` (data.js) is the one answer to "which form is
this Pokémon?" — self-tagged wins, else Pokégenie's own `Form`. `getMissingForms(speciesName,
members, predicate)` (data.js) is the one answer to "which tracked forms (`COLLECTION_SETS` ∪
`SPECIES_FORMS`) does nobody hold?" — both the family-header badge (app.js) and the Dex Missing
view's `Missing forms: …` sub-line call this same helper; neither re-implements the form-bucket
logic itself. Drift guards live in `tests/dex_forms.test.js`.

**Dex Missing view:** a species row shows if EITHER the existing species-level "missing" test
fires OR it's owned but `getMissingForms` still returns forms under the active qualifiers (shiny/
lucky/Dmax/Gmax/hundo/league-rank-100) — e.g. owning shiny Giratina Altered but not shiny Origin.
Only the latter case gets a `Missing forms: …` sub-line (since #182, owned species-level rows under
a qualifier get one too, see below); a wholly-missing species renders exactly as before.

**Filter order (#181, v3.5.103):** the forms rows are worked out first, then the species-level
filters run once on the combined list, so a species they remove can't come back as a forms row:
1. Species-level "missing" test (qualifiers, hundo, league-rank-100).
2. Forms rows: species NOT in step 1's list (taken before any filter), owned, and still missing a
   tracked form under the qualifiers. A species that step 1 found missing but a later filter
   removes (e.g. owned Squawkabilly with no shiny, under ✨ Available only) is never re-added.
3. ✗ Evolvable: species-level rows are dropped when any earlier stage is owned (as before). Forms
   rows are narrowed per form instead (rule below).
4. Excl. Family, Dmax, Gmax and ✨ Available only run on the combined list. Dmax/Gmax keep their
   release gate (in GO and not Legendary/Mythical/UB; `GIGANTAMAX_SPECIES`) for forms rows too; the
   "already own one" part only applies to species-level rows, because a forms row owns one by
   definition. Under Excl. Family a forms row is always hidden, since the species itself holds the
   family's shiny/lucky.

**✗ Evolvable on form lines (#181):** a missing form `F` of species `S` is dropped when any earlier
stage of `S` (whole `evolves_from` chain, like `findOwnedAncestor`) is owned in form `F`. Ownership
ignores the qualifiers (shiny/lucky/hundo…), matching species-level ✗ Evolvable. Example: owning a
Red Flabébé hides Red on Floette and Florges; a Blue Floette also hides Blue on Florges. Applies to
Flabébé → Floette → Florges, Deerling → Sawsbuck and Scatterbug → (Spewpa) → Vivillon. Species with
no ancestor or whose form changes on evolution are unaffected. A species with no forms left is not
listed. Helpers: `ancestorOwnsForm()` / `buildOwnedFormsByNum()` in `app.js`.

**Sub-line on species-level rows (#182, v3.5.104):** when any qualifier is active (shiny, lucky,
hundo, Dmax, Gmax, league 100%) and a species-level missing row is owned (has at least one member)
and has a tracked form list, it also gets the `Missing forms: …` sub-line, worked out with the same
predicate and the same ✗ Evolvable rule. An owned Deerling with no shiny lists all four seasons
under Missing + Shiny. Wholly unowned species, species with no form list, and rows with no qualifier
active get no sub-line. It's worked out after every filter, so a hidden row stays hidden. Forms that
can't be obtained in GO (e.g. shiny Fancy / Poké Ball Vivillon) still show unless ✨ Available only
is on (#186).

**✨ Available only and forms (#186, v3.5.106):** the button now shows in every Missing view. Besides
the existing species rule (Shiny on: hide "No shiny in GO ✨" species), it drops forms that can't be
obtained from every `Missing forms: …` list (forms rows and #182 species-level sub-lines). The data
is `UNAVAILABLE_FORMS` in `data.js`, keyed by species and form, with a kind:
- `'form'`: the form can't be obtained at all, hidden in any Missing view. Seeded with Vivillon and
  Scatterbug `Fancy` and `Poké Ball`.
- `'shiny'`: the form exists but has no shiny, hidden only when Shiny is on. None listed yet.
A species whose only missing forms are unavailable is not listed. The narrowing runs in the same
helper as ✗ Evolvable's form rule, so a dropped form can't come back through the forms block. It's a
display filter only: Have counts and `COLLECTION_SETS` targets (Vivillon 20) are unchanged. URL param
`shinyavail` is reused. Update the table when Niantic releases a form or its shiny; list only what's
confirmed. Drift guard in `tests/dex_forms.test.js`.

**Dex Have view by form (#199, v3.5.115):** a Dex-only display change; keepers and stars are not
touched. A species with tracked forms (`COLLECTION_SETS` ∪ `SPECIES_FORMS`, the list
`getMissingForms` uses) gets a `▸ forms N/T` badge that opens one line per form (`getFormKey`
bucket), each with its count, 🍀, ⭐ and its own `Trade: N`. Species with no tracked forms render
exactly as before.
- **Badge:** N = tracked forms this species itself holds (under the active qualifiers), T = the
  size of the list (Vivillon 20; unobtainable forms still count, as in #186).
- **Trade per form:** a member is a spare when it is not lucky, not starred (gold/green/cyan), not
  the species' shiny keeper (`shinyKeeperOf`, as before), and not the form's collection keeper
  (`collection` slot, grey-star keepers included). The species row's Trade is the sum of its lines.
- **Form not set:** members with no form (or `Unknown`) share one `Form not set` line. They are
  never spares (`Trade: –`): until the form is set nobody can tell whether one is the only one.
  This lowers the species Trade for untagged Vivillon/Furfrou/etc. compared with before.
- **Held as an earlier stage** (lines in `FAMILY_FORM_KEEPER_LINES`): when a form's keeper is another
  stage of the line, the line says `held as Scatterbug` (gold when that stage is earlier). The
  Vivillons of that form are then all spares. A form this species doesn't hold at all still gets a
  `×0 held as Scatterbug` line when the earlier-stage keeper passes the active qualifiers; it isn't
  counted in the badge. A Scatterbug line whose keeper is a Vivillon says `held as Vivillon`.
- **Qualifiers per line:** shiny/lucky/Dmax/Gmax/hundo narrow the members first, so each line counts
  only qualifying members. Solo / Spares / Excl. Lucky / Excl. Keeps judge each form line (Polar ×1
  is a solo even inside Vivillon ×18); the species shows when any line is left, and its lines open
  by default while one of these is on. `×0` lines show only with none of them on.

**Copy lists (#199):** one `📋 Copy …` button beside Have/Missing copies plain text, one entry per
line, no GO search words, in the app's own form names:
- **Have → Copy trade list:** every visible form line with spares as `Vivillon – Polar ×2`; a
  species with no tracked forms as `Bulbasaur ×3`. Same rows and order as the view.
- **Missing → Copy missing list:** from `computeDexMissing()`, the same function the view renders
  (all filters, ✗ Evolvable): a species with a `Missing forms` list gives one
  `Squawkabilly – Blue Plumage` line per form, any other listed row its name alone. The list is for
  trading friends, so it always behaves as if ✨ Available only were on, without changing the view:
  species not in GO, forms in `UNAVAILABLE_FORMS` (Fancy, Poké Ball; with Shiny also `'shiny'`
  forms) and, with Shiny on, species with no shiny in GO are left out. A species left with no forms
  is not listed. So the copy can be shorter than the view.
- When a form is missing at more than one stage, each stage is listed (`Scatterbug – Polar` and
  `Vivillon – Polar`), as in the view; ✗ Evolvable trims the later stages.
- Genesect's no-drive slot (`None`) copies as `No drive` in both lists; the view keeps `None`.

---

## 5. Nickname Generation System

Built by `buildNickname(p, slot)` in `analyse.js`. Max length 12 (GO cap), enforced by
`fitName()` which truncates `name` from the right so `name + mid + suf` fits.

### Nick conventions
| Convention | Format | Example |
|------------|--------|---------|
| `pvpvault` (default) | League symbol + rank% | `GlaceonⒼ100` |
| `ivpct` | ShortName + rounded IV% | `Glaceon56` |
| `rawiv` | ShortName + AtkDefSta digits | `Glaceon2914` |
| `moves` | ShortName + QCode/CCode | `SwamperMS/HC` (falls back to ivpct) |

### Nick by slot
| Slot | Mid | Notes |
|------|-----|-------|
| `nundo` | `⓪` | Early return before suffix building |
| `L` / `G` / `U` | `ⓛ`/`Ⓖ`/`Ⓤ` + rank% (or `100`) | `base` = evo target name when it differs from current form |
| `M` | **`Ⓜ`** + rank% **if winner**, else **`Ⓡ`** + rank% | `holdsMaster = wonMasterSlot \|\| (isPurifySlot && purifyLeague==='M')`; `base` = highest evo target |
| `shiny` / `shiny_lower` | Best qualifying league symbol + rank%, else `Ⓡ` + IV% | suffix forced to end `…※[*]` |
| `dynamax` | **`Ⓜ` + IV%** when `wonDynamaxMaster` (best Dmax → Master power-up); otherwise best qualifying league symbol + rank%, else `Ⓡ` + IV% | `Ⓓ` in suffix |
| `gigantamax` | Best qualifying league symbol + rank%, else `Ⓡ` + IV% | `Ⓧ` in suffix |
| `lucky` | `Ⓡ` + Master/IV% | also used for Lucky no-league, `best_overall`, shadow no-slot, and pure-hundo no-slot (`NameⒽ`); `base` = Pokégenie evo target (U, then G), else `terminalEvoFor(p)` (#174) |
| `trade` | IV% + `t` | e.g. `Glaceon56t` |
| `review` | Holding name: qualifying leagues as lowercase letters + rank%, e.g. `95g93u` | Shadow-purify uses purify league symbol + purifyRankPct; excludes dust >300k leagues for non-final non-legendary; falls back to best+master, never bare IV%; a spare hundo (not Lucky, no L/G/U/M/`best_overall` slot) uses the evo target name, same rule as `lucky` (#191) |

### Form prefix system
When `p.specialForm`/`p.form` matches a key in `FORM_NICK_PREFIXES` (`config.js`), the short
prefix replaces the species name as `base` (e.g. `SnowyⒼ97`, `DandⓊ100`). Examples:
Castform Snowy→`Snow`, Lycanroc Midnight→`Night`/Midday→`Day`/Dusk→`Dusk`, Deoxys
Attack→`Atk`/Defense→`Def`/Speed→`Spd`, Origin→`Orig`, Therian→`Ther`, Primal→`Prml`,
Furfrou trims, Vivillon patterns. Full table in `config.js`.

> **Decorative vs decision forms (#55, v3.5.61):** the own-form prefix only belongs in the nick
> when the form is not auto-determined at catch. **Flabébé/Floette/Florges colours,
> Deerling/Sawsbuck seasons, and Squawkabilly plumage are DECORATIVE** (fixed at catch,
> evolution automatic) → **no prefix** — a Blue Florges nicks `FlorgesⓊ100`, not `BlueⓊ100`.
> They're still selectable in the Set Forms dropdown and counted via `COLLECTION_SETS`.
> **Decision forms** (Lycanroc battle forms, Burmy/Wormadam cloaks — the form changes how/what
> you evolve) keep their prefix. Implemented for now by omitting the decorative colours from
> `FORM_NICK_PREFIXES` (Furfrou/Vivillon/Castform/Deoxys retained as useful rare-form tags); a
> general decision-vs-decorative `FORM_IN_NICK_SPECIES` whitelist is deferred to a later issue.

### Evo-target form prefix (per-league form from CSV)
Apply the recommended-form prefix **only when the form differs across leagues** for the same
Pokémon (`evolvedFormG ≠ evolvedFormU` or `evolvedFormG ≠ evolvedFormL`):
- **Rockruff (apply):** GL→Midnight `NightⒼ97`, UL→Midday `DayⓊ97` — forms differ ✓
- **Alolan Vulpix (don't apply):** all leagues → Ninetales|Alola — only one evolution → `NinetaⒼ99`
- **Hisuian Growlithe (don't apply):** all leagues → Arcanine|Hisui → `ArcaⒼ98`

Regional form evo names (`Ninetales|Alola`, `Arcanine|Hisui`) use the species name before
the pipe as the nick base — family grouping already separates regional from normal lines.

### Form-aware evo-target identity (v3.5.56, #39)
Slot grouping and cross-league conflict checks resolve the evo TARGET via `slotEvoTarget(p, lg)`
in `analyse.js` — **form-aware**, so a multi-FORM evolution behaves exactly like a multi-SPECIES
one. The target identity is `name + '|' + form` (e.g. `Lycanroc|Midnight`):
- **Battle forms (Rockruff → Lycanroc).** The form lives in `evolvedFormG/U/L`, not the name.
  `Lycanroc|Midnight` ≠ `Lycanroc|Midday` ≠ `Lycanroc|Dusk`, so each form wins an **independent
  keeper slot on a different physical Rockruff** (Midnight→`NightⒼ97`, Midday→`DayⓊ97`,
  Dusk→`DuskⒼ95`). One Rockruff can no longer hold Great-as-Midnight **and** Ultra-as-Midday at
  once. Every post-assignment dedup/deconflict pass uses `slotEvoTarget` too (not name-only).
- **Regional forms (already pipe-qualified).** `evolvedNameG` already carries the pipe
  (`Arcanine|Hisui`). A double-pipe guard returns it untouched — never `Arcanine|Hisui|Hisui`.
- **Mixed name + regional + gender (Hisui Basculin).** Great stays `Basculin|Hisui` (Name(G)=self),
  Ultra targets `Basculegion|Male` — keyed distinctly, correct split.
- **Master pass.** Grouping is form-aware, but the "no final evo present" pre-evo race compares IV
  across all SAME-VARIANT family pre-evos (every form) so only the family's single best pre-evo
  takes Master — a strong capped-league pre-evo (99% Great-as-Rockruff) is never pulled into Master
  for merely topping its own small evolved-form subgroup.

### Burmy → Wormadam cloak carve-out (v3.5.56, #39)
The OPPOSITE of Rockruff: a female Burmy's Wormadam cloak (Plant/Sandy/Trash) is catch-locked and
**unknowable** pre-evolution, and Pokégenie DEFAULTS the export to `Plant` (a confidently-wrong
value). `FORM_SET_REQUIRED_EVOS` (`config.js`, currently `{Wormadam}`) gates this:
- `slotEvoTarget` returns plain `Wormadam` (never `Wormadam|<cloak>`) until the user records the
  real cloak via the override panel (`specialForm`); once set it emits `Wormadam|<specialForm>`.
- `buildNickname` suppresses the evo-target form prefix, so an unset female Burmy never nicks `Plnt`.
  (`Plant`→`Plnt` IS in `FORM_NICK_PREFIXES` so a USER-SET Plant cloak nicks correctly.)
- Male Burmy → Mothim is excluded automatically — the gate is on the evolved TARGET (`Wormadam`),
  never on the base name `Burmy`.
- A keep-worthy unset female Burmy (max league rank ≥ 90, no `specialForm`) sets `p.formUnset=true`
  → decision `review`, reason "Wormadam cloak not set — record in override panel before evolving",
  and a distinct **FORMSET 📝** star (`star-formset`, amber). Already-evolved Wormadam (real fixed
  form in the base Form column) is unaffected.

### Rockruff form-choice formUnset (v3.5.65, #68)
Rockruff's Lycanroc form (Midday/Midnight/Dusk) is a **user choice** GO decides at evolution time.
`FORM_CHOICE_PREVOS` (`config.js`, `{Rockruff}`) is keyed on the **pre-evo** and used **only** for
the `formUnset` indicator — it does NOT touch `slotEvoTarget`/nicks, so #39's `DayⒼ`/`NightⒼ`
form-aware slotting on Rockruffs that WIN a capped slot is preserved. `formUnset` fires when a
Rockruff has **no league slot at all** (`L/G/U/M`) — i.e. its nick would fall back to the formless
`RockruffⓇ96`/review holding name — AND no `specialForm` AND `maxRank ≥ 90` (which already covers
high-IV Master candidates via `rankPctM = ivAvg`). A Rockruff that wins any league slot keeps its
Pokégenie-form keeper nick (`DayⓂ91`, `RockrⒼ100`); the no-league-slot gate also avoids a
decision(`keep`)-vs-star(`📝`) split since the `hasLeagueSlot` branch runs before `formUnset`.

### Alt nicks
When a Pokémon qualifies (≥90%) for both Great **and** Ultra with different evo targets, an
alternate nick for the non-primary league is computed and shown in smaller UI text
(click-to-copy). The main nick uses the highest-ranked capped league.

---

## 6. Star Ranking System

Star type is set by `p.starType` in `analyse.js` and rendered by `render.js`.

### Decision tree (first match wins)
```
0a. GREY  ★  gmaxSuppressedHundo — a hundo Normal kept while the family Gmax owns the PvP
             slot (v3.5.54). Beats GOLD, so a favourited suppressed hundo is grey not gold.
             → "Master covered by Gmax — hundo kept, no power-up"
0b. NONE  ·  luckyNonWinner — a Lucky that lost its capped contention (v3.5.54). Explicit,
             so a favourited losing Lucky earns NO gold star.
0c. FORMSET 📝 formUnset — Burmy→Wormadam cloak not recorded (v3.5.56, #39). Placed high so it
             overrides GOLD/RED for a favourited keep-worthy Burmy. See the carve-out above.
             → "Form not set — record the Wormadam cloak in the override panel before evolving"
0d. GREY  ★  Sub-threshold per-form COSTUME keeper (v3.5.64, #64; narrowed #197, v3.5.113) —
             holds `collection` but none of `suggestStar`/`suggestStarCheaper`/`isShiny` fired.
             Since #197 only `COSTUME_KEEPER_SPECIES` keepers can land here: every
             `COLLECTION_SETS` keeper sets `suggestStar` whatever its IV% (green/gold).
0e. GREY  ★  Sub-threshold wonDynamaxMaster/wonGigantamaxMaster (v3.5.80, #108/#109) — the
             family's best (possibly only) Dmax/Gmax, but `ivAvg < keepThreshold` so it isn't
             worth powering up yet. The nick still shows `NameⓂ{IV%}Ⓓ`/`Ⓧ` (a useful raid-power
             label) even though the star says "not now" — `wonDynamaxMaster`/
             `wonGigantamaxMaster` stay true for nick routing regardless of this star gate.
1. GOLD   ★  suggestStar && isFavorite && (!isShiny || hasRealSlot)
             OR suggestStarExpensive && isFavorite
             → "Starred correctly ✓"
             (Favourited expensive winners render GOLD — the keep action is already done
              in GO; the $ dust suffix is stripped from the display nick when gold.)
2. GREEN  ★  suggestStar && !isFavorite && !suggestStarCheaper && (!isShiny || hasRealSlot)
             → "Should be starred — action needed"
3. BLUE   ★  suggestStarExpensive && !isFavorite
             → "Recommended but costly — over affordable threshold"
4. CYAN   ★  suggestStarCheaper && !isFavorite
             → "Equivalent to your starred pick — check before acting"
5. SHINY  ✨ isShiny && no real PvP/lucky/nundo slot
             → "Shiny — always keep"
6. RED    ★  !suggestStar && !suggestStarExpensive && !suggestStarCheaper && isFavorite
             → "Currently starred — may not be needed"
7. SWIRL  🌀 evolutionUnknown (Wurmple/Clamperl) && max league rank ≥ 90%
             → "Unknown evo path — high PvP rank, consider evolving"
8. GREY   ★  ML placeholder — highest-IV slot-less family member when no confirmed ML keeper
             exists (isMlPlaceholder, decision='review', nick via M_placeholder)
             → "Master League candidate — star before culling"
             #24/#37 (v3.5.58): a slot-less member only earns this when its IV STRICTLY
             exceeds every member already surfaced via a tentative capped/Master slot
             (slotConfirmed=false). Otherwise those tentative-slot holders already represent
             the family's best Master candidate, so no grey star is added and they keep their
             slot — prevents a weak member (e.g. 40% Ultra) being grey-starred over a stronger
             tentative-slot holder (77% Ultra / higher IV).
9. VISIBILITY ★ decision='trade' && (isDynamax || isGigantamax || isLegendary)
             → "Notable — tradeable but worth reviewing"
10. NONE  ·  Everything else
```

### Sort ladder (★ column)
Two sort functions, both in `app.js`:

**Row-level — `pokemonStarRank(p)`** (orders Pokémon within a family):
```
Gold(0) → Green(1) → Cyan(2) → Blue(3) → Grey(3.5) → Red(4) → Visibility(5) → None(6)
```
The Grey rank is a **half-integer (3.5)**, distinct from Blue (3, action needed), and **Cyan
sorts ahead of Blue** — the reverse of the assignment order above. **All grey stars sort at 3.5
(v3.5.65, #69)** — `pokemonStarRank` matches `p.starType === 'grey'` (collection sub-90 keepers,
gmax-suppressed hundos) as well as the ML placeholder; before the fix, flag-less greys fell
through to None(6). A shiny with no other star reason falls through to None(6) here. (Red requires
`!isShiny` and now `starType !== 'grey'`.)

**Family-level — `familyStarPriority(fam)`** (orders families in the list by their best
member): `Gold(0) → Green(1) → Cyan(2) → Blue(3) → Shiny(4) → Red(5) → None(6)`. Note shiny
sits between blue and red at the family level (it has no grey/visibility tiers).

The `starType` strings, the grey ML-placeholder, and the visibility star
(`star-visibility` class) are all confirmed in `render.js`; the engine names it the
**visibility** star, not "purple".

### Star colour reference (#105)

| Star | Code | Meaning |
|------|------|---------|
| 🟡 Gold | `gold` | Already starred in GO — correct, no action needed |
| 🟢 Green | `green` | Should be starred, action needed, affordable |
| 🔵 Blue | `blue` | Should be starred but expensive ($$$) — correct recommendation, unlikely to power up soon |
| 🩵 Cyan | `cyan` | A cheaper alternative exists for the same slot — check before assuming, may not be worth switching |
| ⭐ Grey | `grey` | Collection keeper, ML placeholder, or sub-threshold Dmax/Gmax — keep but not a power-up priority |
| 🔴 Red | `red` | Starred in GO but superseded by a better recommendation |
| · None | `none` | Not starred, not recommended |

**Gold wins when already favourited (#134 Fix 2/3).** Blue, cyan, and grey are *action*
signals for members NOT yet starred in GO — the point is to inform starring/powering-up
decisions before dust is spent. Once a member IS favourited, showing blue/cyan/grey again
would be a stale reminder for a decision already made, so the ladder renders **gold** instead:
a blue-eligible (expensive) winner that's favourited → gold; a cyan-eligible (cheaper
alternative) member that's favourited → gold; any grey-eligible member that's favourited →
gold. The one deliberate exception is `luckyNonWinner`, which stays `none` even if
favourited — a losing Lucky was never a recommendation to act on.

**Blue vs Cyan distinction:**
- **Blue** = the best-ranked recommendation but expensive. Correct pick, just costly.
- **Cyan** = a cheaper alternative for the *same slot*, not the pick itself. Two triggers:
  1. **Affordable alternative to an expensive winner (#134 Fix 1).** When the best-ranked
     candidate wins a slot but is unaffordable (`isExpensiveWinner`/blue), the best
     *affordable* qualifier for that same slot (rank ≥ `keepThreshold`, effective dust ≤ the
     league's affordable threshold) gets an `X_affordable` slot instead of stealing the real
     one, and `suggestStarCheaper` → cyan. This is the "blue + cyan pair, same slot, two
     options, choose on dust" case described in §"Affordable winner vs expensive winner"
     below.
  2. **Cheaper option at the same rank as something already starred.** A cheaper Pokémon is
     the winner of `eligible.sort` AND there is an already-favourited Pokémon in the same
     family at the same rounded rank with higher effective dust. The cheaper one gets
     `cheaperAlternativeLeagues` pushed; that resolves to `isCheaperAlternative=true` →
     `suggestStarCheaper` → cyan. Does not fire when the cheaper option has strictly better
     stats — that case gets green instead.

### Key flags
- **`suggestStar`** (green/gold): `suggestStarExpensive=false` AND any of — `decision='keep'`
  with a league/affordable/lucky/best-shiny/nundo/shadow/purified/dynamax/gigantamax/
  best_overall slot; `isProtectedBest` (best-IV Legendary in family); `isLucky`; `isCostumed`.
- **`suggestStarExpensive`** (blue): `isExpensiveWinner=true` — best candidate but effective
  dust over the league affordable threshold. Fires at any evo stage.
- **`suggestStarCheaper`** (cyan): `isCheaperAlternative=true` — cheaper than a currently-
  starred Pokémon at the same rounded rank, not itself the expensive winner.
- **`hasRealSlot`**: has a league slot (L/G/U/M) OR `lucky` OR `nundo` — distinguishes
  "keep because shiny" from "keep because PvP + shiny".

---

## 7. Purification Simulation

Run by `simulatePurify(p)` for all shadows before slot assignment.

### IV improvement
```js
pAtk = min(15, atkIV + 2); pDef = min(15, defIV + 2); pSta = min(15, staIV + 2);
purifyHundo  = (pAtk===15 && pDef===15 && pSta===15);
purifyIvAvg  = ((pAtk + pDef + pSta) / 45) * 100;
purifiedMinLevel = max(currentLevel, 25);   // purified boosted to ≥ L25
```

### CP cap check (exact)
Uses `GO_BASE_STATS_BY_NAME` + `CP_MULTIPLIERS`:
```
cp = floor((baseAtk + pAtk) * sqrt(baseDef + pDef) * sqrt(baseSta + pSta) * cpm² / 10)
exceedsCap = cp > leagueCap
```
Falls back to heuristic `round(cp * 1.07) > cap` when base stats unavailable.

### Qualifying threshold (Sha/Pur-driven, v3.5.59)
Pokégenie already battle-simulates the shadow-vs-purify decision per league and exports it,
so we no longer estimate the purified rank:
- **`Sha/Pur (L/G/U)`** = `1` (keep shadow), `2` (purify recommended), or blank.
- When `Sha/Pur(lg) = 2` the league's **`Rank %` IS the purified rank** (verified: Duskull
  `Sha/Pur(U)=2`, CSV `Rank % (U)=99.17%` matches in-app purified Dusknoir 99.1%).

For **L/G/U**, a shadow is a purify candidate only when `Sha/Pur(lg) === 2` **and**
`Rank %(lg) ≥ keepThreshold (90)`; `purifyRankPct` is taken **verbatim** from the CSV — no
estimation. Shadows Pokégenie keeps as-is (`Sha/Pur = 1`/blank) are never candidates. This
replaced the old `rank + improvement*0.4` heuristic, which mis-fired on attack-weighted
shadows (e.g. Annihilape) whose purified rank actually *drops* below the shadow's.
**Master** has no `Sha/Pur` column and is uncapped → still uses `purifyIvAvg` directly, only
when the shadow isn't already a Master keeper on its own IVs. The exact CP-cap check above is
retained as a defensive guard for the capped leagues.

### Result
`p.purifyLeague` = best qualifying league after purification; `p.purifyRankPct` = the purified
rank (CSV `Rank %` for L/G/U, `purifyIvAvg` for M); `p.purifyEvo` = that league's evolved
target. If `purifyRankPct ≥ 90%`, the purify league is added to `p.slots` (`isPurifySlot`,
`slotConfirmed`) and the shadow gets a league-style nick with `p`. The `p`/`p✪` suffix appears
**only if** the shadow holds no confirmed own-league slot at ≥90% (excluding the purify slot).
The league-style purify nick renders the **evolved target name** (`purifyEvo`), not the base
species.

### Dedup — one `p` per evolution target (#73, v3.5.67)
`simulatePurify()` runs independently per member, so a family with several qualifying shadows
would show `p` on all of them. `dedupePurifyCandidates(parsed)` runs right after simulation (and
before the purify slot-push) and keeps at most **one** purify candidate per **final evolution
target** (`terminalEvo(evolvedNameU||G||L||name)`):
- Pre-evos collapse into the evolved keeper — three shadow Amaura + one Aurorus → only the
  evolved **Aurorus** keeps `p`; the Amaura lose `purifyLeague`/`isPurifySlot`.
- Branching families keep one per **distinct** target — a shadow Eevee bound for Vaporeon **and**
  one bound for Umbreon each keep their `p`.
- Within a target, the keeper is chosen: already-evolved form first, then higher `purifyRankPct`,
  then higher IV.

Because the purify modal and the `p` suffix both gate on `purifyLeague`/`isPurifySlot`, clearing
them on the losers fixes the modal and the nick together.

---

## 8. Family Grouping Rules

### Species-name normalisation (#175, v3.5.101)
Pokégenie is inconsistent about apostrophes: `Name` has `Farfetch'd` (straight `'`) but `Name (G/U/L)`
has `Sirfetch’d` (curly `’`), so `validateEvo` used to drop every Galarian Farfetch'd → Sirfetch'd
target. `normSpeciesName()` (data.js) is the one helper that turns curly/look-alike apostrophes into a
straight `'`. `analyse()` (and `buildFamilyMap()`) run every row through `normaliseRowSpeciesNames()`
first, on `Name`, `Name (G)`, `Name (U)`, `Name (L)` (a copy — the caller's CSV rows are untouched), so
`VALID_EVOLUTIONS`, family keys, `BEST_MOVES`/`SHADOW_MOVES`, base stats (`normSpeciesId` also strips `’`),
`EVO_OVERRIDES` targets and `getFullFamily()` all see one spelling. Data tables use the straight
spelling (`'Farfetch\'d'` and `'Farfetch\'d|Galar'` both → `'Sirfetch\'d'`).
- Consequence: a `Sirfetch’d` row is displayed and nicked as `Sirfetch'd` (straight), matching the
  Galarian Farfetch'd keepers that now nick as `Sirfetch'Ⓖ…`/`Sirfetch'Ⓤ…` (12-char limit).
- Only Galarian Farfetch'd evolves in GO; Kanto Farfetch'd with no Pokégenie target is unchanged.
- Misspellings (#176): `SPECIES_NAME_ALIASES` in data.js maps a Pokégenie misspelling to the real
  species name inside the same helper. Seeded with `Bramleghast` → `Brambleghast` (Pokégenie's name
  for Bramblin's evolution in every export-402 Bramblin row), so the target validates and the nick and
  GO search word use the game's spelling.

### Evolution table = the allow-list for Pokégenie's targets (#176, v3.5.108)
`VALID_EVOLUTIONS` (data.js) decides which `Name (G/U/L)` targets `validateEvo` accepts. A target
not in the species' entry is dropped (scan error, or a target from a different species). A species
with **no entry at all** has **every** target dropped, so it behaves as a final stage: own name in
every nick, wrong evo-target slot pool (pools are keyed by target — `slotEvoTarget`), `terminalEvo`
returns itself, and it is not a pre-evolution for the `best_overall` suppression (§3). Before #176
46 species had no entry (Gabite, Pupitar, Graveler, Machoke, Metang, Poliwhirl, Budew, Cosmog…);
export 402 had 321 dropped targets.
- **Format:** a pre-evolution lists **every** later stage, all branches:
  `'Gible':['Gabite','Garchomp']`, `'Poliwag':['Poliwhirl','Poliwrath','Politoed']`. Every middle
  stage has its own entry (`'Gabite':['Garchomp']`). Regional lines use `'Name|Form'` keys with
  form-qualified targets (`'Geodude|Alola':['Graveler|Alola','Golem|Alola']`).
- **Empty entry** (`'Genesect':[]`, `'Basculin':[]`) = never evolves in GO, but Pokégenie sometimes
  names a target anyway (export 402: Genesect → Shelgon/Salamence, Normal Basculin → Golisopod). The
  target is still dropped, logged as "not in it" rather than as a missing entry. White-Striped
  Basculin evolves via `'Basculin|Hisui':['Basculegion']`.
- **GO exceptions** to PokéAPI's chains: `'Mime Jr.'` lists only Mr. Mime (Mime Jr. becomes Kanto
  Mr. Mime; only a Galarian Mr. Mime becomes Mr. Rime).
- **Completeness test** (`tests/valid-evolutions-completeness.test.js`): every species in
  `tests/pokeapi-evolutions.json` must have an entry (base or regional) listing every later stage,
  with a final stage last; no entry may list a target outside the real line. The JSON is PokéAPI's
  `evolves_from_species_id`, limited to species in `GO_BASE_STATS_BY_DEX`.
- **Adding a species:** when pvpoke's gamemaster gains species (`scripts/fetch-go-base-stats.js`),
  re-run `node scripts/build-evolution-reference.js` and add every family the completeness test lists
  as missing, in the format above. A non-evolver that Pokégenie gives a bogus target gets an empty
  entry; a GO-only difference goes in the test's `GO_EXCEPTIONS` with the reason.
- **A missing entry is loud:** `analyse()` logs **one** `[validateEvo] no VALID_EVOLUTIONS entry`
  console warning per species (not per row) and returns
  `result.diagnostics.missingEvolutionEntries` = `[{species, dropped}]`. The app has no diagnostics
  panel or footer, so nothing is shown in the UI yet. The drop itself is unchanged.

Implemented in `buildFamilyMap()`. Union-find on Pokémon Numbers with majority-vote evo-link
detection (>40% threshold) so noisy data can't create spurious merges.

### Family key format
- **Normal species:** `PokemonNumber` (e.g. `133` Eevee).
- **Regional / form-split:** `PokemonNumber|Form` (e.g. `52|Galar`).
- **Gender-split dimorphic:** `PokemonNumber|Gender` (e.g. `592|♂`).

### Forms that get their own family key (`FORM_SPLIT_FORMS`)
Alola, Galar, Hisui, Paldea, Male, Female, Origin, Altered, Therian, Incarnate, Attack,
Defense, Speed, Primal, Mega, Unbound, Rainy, Sunny, Snowy, Baile, Pa'u, Pom-Pom, Sensu,
Small, Average, Large, Super, Combat, Blaze, Aqua, Plant, Sandy, Trash, Midnight, Dusk,
Burn, Chill, Douse, Shock, Roaming, Hero, Aria, Pirouette, Land, Sky, 10%, 50%, Complete,
**Single Strike, Rapid Strike** (Urshifu).

> **`Normal` is NOT in this list** — it is normalised to `''` so species with and without an
> explicit Normal form group together correctly.

> **Single Strike / Rapid Strike** (Urshifu) added June 2026 (F5): the two battle forms
> (Fighting/Dark vs Fighting/Water) play differently, so each gets its own family key
> (`892|Single Strike`, `892|Rapid Strike`) and keeps its own slot independently.

### Standalone species (`STANDALONE_SPECIES`)
`Kleavor` and `Weezing|Galar` — never merged into another family even when Pokégenie lists
them as evo targets; their pre-evolution `rankPct` is ignored for slot assignment.

### Gender-split families (`GENDER_SPLIT_SPECIES`)
`Frillish`, `Jellicent`, `Pyroar` — split by gender into separate families (appearance
differs by gender). Genderless rows fall into an ungrouped bucket flagged for rescanning.

### Gender-dimorphic (separate league slots, same family — `GENDER_DIMORPHIC`)
Each gender competes independently for the league slot within the family. Members
(`config.js`): Meowstic, Indeedee, Frillish, Jellicent, Hippopotas, Hippowdon, Unfezant,
Pyroar, Lechonk, Oinkologne, Combee, Wooper.

### Gender-locked evolution (`GENDER_LOCKED_EVO`)
Members (`config.js`): **Combee, Kirlia, Snorunt, Burmy.** For these, gender determines
evolution eligibility, so if the row's gender is **unknown** the engine clears
`evolvedNameG/U/L` and sets `genderUnknownLocked=true` — the Pokémon is **not assigned to a
slot for an undetermined evolution**. The set itself is just these four names (no targets
stored); the in-game directions are: Combee → Vespiquen (female only), Kirlia → Gallade
(male only), Snorunt → Froslass (female only), and Burmy → Wormadam (female) / Mothim (male)
— the only **dual-path** entry, where both genders evolve but to different targets, which is
why the "non-evolvable when unknown" rule still applies (the target is undetermined).

### Unknown evolution path (`FAMILY_OVERRIDES.unknownEvo`)
Wurmple and Clamperl — random evo. `evolutionUnknown=true` → swirl star (🌀) if rank ≥ 90%.

### Evo override (`EVO_OVERRIDES`)
Species where Pokégenie omits evo data. Currently `Gothita|♂` →
`{G:'Gothorita', U:'Gothitelle', L:'Gothorita'}`.

### Tyrogue IV-based correction
ATK > DEF → Hitmonlee; DEF > ATK → Hitmonchan; ATK = DEF → Hitmontop (corrects Pokégenie's
equality-case misreport against `VALID_EVOLUTIONS['Tyrogue']`).

### Eevee family
Manually united in `buildFamilyMap` — all 9 Eeveelutions share one family key regardless of
evo-vote data.

---

## 9. Conflict Resolution

### Evo-stage conflict
A Pokémon can't be two evo stages at once. When it holds slots needing different stages, keep
the **highest-priority** league slot (M > U > G > L) and release lower slots with conflicting
evo targets.

### Same-evo conflict (one slot per Pokémon — 2026-05-28)
Each Pokémon keeps only its highest-priority slot and releases the rest. Released slots are
filled by `nextBest`. No Pokémon holds G+U, U+M, G+L etc. simultaneously — those require two
different physical Pokémon.

### After conflict resolution (per released slot)
1. Decrement the winner count for that evo+league.
2. If no winner remains, find `nextBest`: must not already hold that league, must have the
   correct evo target, rank ≥ 70%, dust ≤ 300k (or final evo / legendary); sorted by rank
   tier → actual rank → effective dust.
3. If found, assign the slot and promote to `keep` on the re-pass.

### Duplicate slot deduplication
If two Pokémon still hold the same league + evo target, the lower-ranked one loses (sort by
rounded rank → prefer already-evolved → effective dust).

---

## 10. Merge Candidate Detection

`findMergeCandidates()`. A merge group = same family, identical IVs, different CP, and at
least one member missing a catch date OR two members sharing a catch date — likely the same
Pokémon scanned before and after a power-up (Pokégenie creates a new row instead of updating).

**Display:** `row-merge-candidate` CSS (opacity 0.7) and a 🔀 icon; clicking opens the Merge
modal at that group.

### Cull modal ordering (#160, v3.5.94)

`openCullModal()` lists only settled families (≥1 gold-starred keeper, no unresolved green/blue/
cyan). One helper in `app.js`, `cullDeletableCount(fam)`, drives the row sort, the 🗑 number on
each row and the "N potential deletes/trades" subtitle total, so they always agree.

**Deletable** (rule changed 13 Dec 2026 on #160) = "shows no star", matching the real workflow of
deleting everything unstarred after a scan and reviewing collections separately. A member counts
when ALL of these hold:
1. Its **displayed star is none** — the same effective value `starCell()` uses
   (`isMlPlaceholder ? 'grey' : (starType || 'none')`). So gold, green, blue, cyan, red, grey
   (ML placeholder / collection keeper), purple visibility, shiny, swirl and formset members never
   count.
2. It is **not a collection member**: not in the `collection` slot, and not an untagged
   `COLLECTION_SETS` species (`isUntaggedCollectionSpecies()` in `analyse.js`, the same check that
   gives "Collection species — set pattern in override panel").
3. It is **not a forced keep**: `decision` is not `keep` (lucky, hundo, shiny with a slot; a
   lucky non-winner shows no star but is still a keep) and not `protected`.

Trade vs review no longer matters: an unstarred review member counts. **Red-starred members**
still don't count (they show a star). That is deliberate for now; the star rules will be revisited
later.

**Order:** most deletable first (`sortCullFamilies()`), ties alphabetical by `primaryName`.
Practical Mode and the search box filter after sorting, which doesn't change the order.

---

## 11. Stable Key Format

```
{PokemonNumber}|{Form}|{Gender}|{AtkIV}|{DefIV}|{StaIV}|{date}
```
where `date = catchDate || originalScanDate || ('_idx' + idx)`.

- **Catch date format:** `D/M/YYYY` (Australian).
- **Original Scan Date** fallback: ~100% coverage vs ~33% catch date; set on first scan,
  stable if Pokégenie merge is used.
- **CP is excluded** — it changes on power-up and would lose overrides.
- Genuine duplicates (all fields equal) get `_2`, `_3` suffixes.

**User responsibility:** always use Pokégenie **merge** after powering up — without it a new
scan date is generated, the stable key changes, and overrides are lost.

**Known cloud-reload mismatch (diagnostic in progress):** Dmax/Gmax overrides may not match
after reload because `processCloudRows()` (a) hardcodes `Gender: ''` (CSV keys carry `♀`/`♂`),
and (b) never saves `original_scan_date` (not in `COLLECTION_DB_FIELDS`), so fallback keys
become `_idx0` etc. Diagnostic logging added in `applyOverridesToPokemon()`; full fix pending.

---

## 12. Search

- Family search matches `primaryName`, `evolvedNameG/U/L`.
- An evo-target match (e.g. "umbreon" finds Eevees) shows a banner and filters rows to those
  targeting that evo; each row shows a reason tag (e.g. `G→Umbreon`) when below 90%.
- **🔍 Me** copies the GO search string for this form only (with `!variant` exclusions).
- **🔍 + Fam** copies all family species names comma-joined for Pokégenie, as `goSpeciesToken`
  tokens (e.g. `geodude,graveler,golem`; `farfetchd,sirfetchd&galar`) — built by
  `buildFamilyNamesSearchStr()` (app.js), shared with the Cull modal's 🔍 Fam. Form-keyed families add
  their form term (`indeedee&female`, `tauros&water`; #193, see below).
- **🔍⭐** (June 2026, F1) copies a GO-compatible `species&cpNNN,...` bulk search for ALL
  recommended keepers in the family (gold + green stars = `decision==='keep' && suggestStar`).
  Paste into GO → select all → bulk-star in Pokégenie. Hidden when the family has no keepers.
- **🔍🔀** (June 2026, F2) same bulk `species&cpNNN,...` format for ALL merge-scan candidates
  (`mergeCandidateKeys`, the 🔀 icon rows). Hidden when none.
  - **Token rule** (`goSpeciesToken`, `render.js`): lowercase, keep hyphens (`Ho-Oh`→`ho-oh`),
    strip spaces/dots/colons/apostrophes (`Tapu Koko`→`tapukoko`, `Mr. Mime`→`mrmime`,
    `Farfetch'd`→`farfetchd`), fold `é`→`e` (`Flabébé`→`flabebe`). Identical name+cp pairs de-duped.
    Curly apostrophes (`Sirfetch’d`→`sirfetchd`) are stripped too, and a `Name|Form` evo target keeps
    only the species (`Arcanine|Hisui`→`arcanine`). `Nidoran♂`/`Nidoran♀` keep the symbol.

### Form tags and form-keyed family searches (#193, v3.5.112)
**Form tag.** `familyFormLabel(fam, allFams)` (app.js) gives the small cyan tag beside a family name,
in the main list header and on every Cull modal row (`Geodude · Alola`). One helper, so the two can't
disagree; `familyFormTagHTML` escapes it.
- A family with exactly one non-Normal form shows that form, in Pokégenie's spelling (`Alola`,
  `Pa'u`), as the main list always has.
- When the same `primaryName` heads more than one of the user's families (Geodude Normal + Alola,
  Tauros Normal + Aqua/Blaze/Combat, Frillish ♂ + ♀), every one is tagged, the Normal one included:
  `Normal`, or `Male`/`Female` for a gender-split family. Counted over the whole collection, so a pair
  reads as a pair in the Cull modal even when only one row is listed.
- Otherwise (one Normal family, or several forms mixed in one family) no tag.

**One form→term map.** `FORM_TO_GO_SEARCH` (app.js) is the single form→GO-term map for 🔍 Me
(`buildGoSearchStr`), `buildFamilySearchStr` and the family strings. Type words stand in for forms of a
different type (as Wormadam Plant→`grass` always did). Checked in GO by Mariellen on 24 Dec 2026:
- Tauros: Aqua→`water`, Blaze→`fire`, Combat→`fighting&!fire&!water` (Combat is pure Fighting).
  The Normal Tauros gets `&!paldea` (`FORM_REGION` files the three breeds under Paldea).
- Oricorio: Baile→`fire`, Pom-Pom→`electric`, Pa'u→`psychic`, Sensu→`ghost`.
- Not in the map (label only, not confirmed in GO): Castform Sunny/Rainy/Snowy, Primal Groudon,
  Genesect drives (a Genesect's own type never changes; see #194).

**🔍 + Fam / Cull 🔍 Fam** (`buildFamilyNamesSearchStr(allNames, famForm, famGender)`, called through
`familyNamesSearchStr(fam)` by both the main list and the Cull modal; `familyAllNames(fam)` gives the
names, so the two strings are always identical):
1. Regional family → `&<region>` (unchanged).
2. Family keyed by a form with a term → `&<term>`: `indeedee&female`, `oinkologne&male`,
   `espurr,meowstic&female`, `tauros&fighting&!fire&!water`, `oricorio&psychic`. Gender terms always;
   any other term only when the family string has one species, because GO's `,` binds before `&`
   (`burmy,wormadam&grass` would drop every Burmy, which is pure Bug).
3. Gender-split family (`GENDER_SPLIT_SPECIES`, key ends `|♂`/`|♀`) → `&male` / `&female`.
4. Otherwise `&!<region>` for each regional form or breed the user owns of these species (unchanged,
   plus `!paldea` for Paldean Tauros).
A form with no GO term (Therian/Incarnate, Origin, Midday, Castform…) changes nothing in the string.
When the string still matches another of the user's families of the same species in a different form,
`familySearchAlsoMatchesOtherForms` adds "(also matches other forms)" to the button's tooltip.

### All GO search strings go through `goSpeciesToken` (#175, v3.5.101)
Every string a 🔍 copies is built from `goSpeciesToken(name)`, never the raw species name: the main-list
row 🔍, 🔍 Me (`buildGoSearchStr`), `buildFamilySearchStr`, 🔍 + Fam and the Cull modal's 🔍 Fam
(`buildFamilyNamesSearchStr`), 🔍⭐/🔍🔀/red bulk strings (`buildBulkCpSearch`), the Purify modal 🔍
(`token&cpNNN&shadow`), the Shiny modal 🔍 Me, the Merge modal per-member 🔍, the modal row helper
(`renderSearchCopyButton`) and the Collection Tracker copy/selection string. Before #175 four of these
emitted `farfetch'd&cp…`, `mr. mime&cp…`, `tapu koko&cp…`, which GO can't parse. If GO turns out
to want a different token for a species, change `goSpeciesToken` only — it is the single place.
`tests/issue-175-apostrophes-go-search.test.js` drives every builder with Farfetch'd, Mr. Mime and
Tapu Koko rows and locks the source against `name.toLowerCase()+'&…` / `p.name+'&cp'` patterns.

---

## 13. Overrides (Supabase)

Table `pokemon_overrides`, keyed by `stableKey`.

| Field | Purpose |
|-------|---------|
| `is_shiny` | Manual shiny |
| `is_dynamax` | Dynamax |
| `is_gigantamax` | Gigantamax |
| `is_costumed` | Costumed |
| `vivillon_pattern` | Form value — drives the list form-tag + search (`p.vivillonPattern`) |
| `special_form` | Form value — drives the nick prefix (`p.specialForm`) |
| `manual_decision` | Force keep/trade/review |
| `notes` | Free text |

> **Forms write both columns (#48 Q2, v3.5.61):** historically the Set Forms modal wrote only
> `special_form` (nick) while the main-list box wrote only `vivillon_pattern` (tag/search), so a
> form set in one place didn't fully show in the other. `setOverride` now mirrors them — a form
> set anywhere persists to **both** columns and updates both `p.specialForm` and
> `p.vivillonPattern`. Both setters are dropdowns for known-form species (`FORM_DROPDOWNS`) and
> free-text otherwise.

A nick override (user-authored) is re-applied as the final post-derivation step so it
survives every earlier nick reassignment.

> **Known bug (both engines):** `is_shiny` set via override is applied *after* the nickname
> is built, so the shiny `※` can be missing from the derived nick until re-derivation.

### Startup / load sequence (#166, v3.5.98)

On page open the app shows one **"Loading your collection from cloud…"** state (progress bar,
page count) in place of the import drop zone. This is set as soon as app.js runs, before
`window.load`, so the drop zone is never shown live-but-dead.

1. `initAuth()` → `setLoggedIn()` starts `loadOverrides()` (signed-in users).
2. `autoLoadFromCloud()` → `loadFromCloud()` loads the collection. If no overrides load is
   running yet (signed-out visitor), it starts one here, in parallel.
3. Once the rows are in, it waits for the in-flight overrides load (`waitForOverrides`, capped
   at 10 s) and only then runs `processCloudRows()` → `analyse()`, so the flags, forms, nicks
   **and the per-family keeper pass** all see the overrides.
4. If overrides arrive *after* that collection was analysed without any (slow or failed
   request), `loadOverrides()` calls `reanalyseWithLateOverrides()`, which re-runs `analyse()` on
   the same rows. A later refresh (overrides already loaded once) still patches in place with
   `applyOverridesToPokemon()`.
5. Outcome:
   - rows → dashboard;
   - cloud empty → the import screen (drop zone), no cloud button;
   - load failed (any page request failed; `loadCollectionFromCloud` returns `null`) → the
     import screen with **"☁ Retry loading from cloud"** and a status line saying so.

`loadOverrides()` never writes `#cloudLoadBtn` or `#cloud-load-status`; the button is only a
Retry after a failed load. `handleCloudLoad()` and `handleFile()` do nothing while a load is
running (`loadInProgress`). While loading, the import controls (header 📂, "Import your own
CSV", Retry, file inputs, drop zone) are disabled with a "Loading your collection — please
wait" tooltip. A CSV import also waits (capped) for any in-flight overrides load before
`analyse()`.

**Incomplete-save banner:** `checkForIncompleteSave()` looks only at the **latest**
`sync_sessions` row; it warns only if that row is `in_progress` or `failed` and the collection
just loaded from the cloud is under 90% of its `total_records`. After a healthy cloud load,
`clearIncompleteWarningIfHealthy()` marks the latest `in_progress` **or `failed`** session
`complete` (previously only `in_progress`, so a failed session warned on every load).

---

## 14. Pending Bugs

### Active / unresolved
| Bug | Priority | Detail |
|-----|----------|--------|
| **A2 — `'G'` vs `'G_tentative'` ambiguity** | LOW | Downstream code can't distinguish confirmed from tentative via `slots.includes('G')`. Deliberate refactor needed — touches many call sites. **Intentionally retained debt.** |
| **Cetitan (1/15/15) red-starred despite 99.9% Ultra** | LOW | Cetoddle/Cetitan pre-evo issue |
| **Deerling "All forms already set"** | LOW | Unknown counts as set incorrectly |
| **Budew/Roselia family split** | LOW | Evolution chain-walk issue |
| **B4 — shiny+league suffix order in tests** | LOW | Harness has no override injection to set `isShiny=true`; needs harness extension |

---

## Appendix — Slot Badges & Dynamax/Gigantamax Rules

### Slot badges
| Slot | CSS | Label |
|------|-----|-------|
| `L` / `G` / `U` / `M` | `sl-L`/`sl-G`/`sl-U`/`sl-M` | Little / Great / Ultra / Master |
| `L_affordable` / `G_affordable` / `U_affordable` | `sl-L`/`sl-G`/`sl-U` | …(affordable) |
| `shiny` / `shiny_lower` | `sl-shiny` | Best Shiny / Shiny |
| `shadow` | `sl-shadow` | Best Shadow |
| `purified` | `sl-purified` | Best Purified |
| `lucky` | `sl-lucky` | Lucky |
| `nundo` | `sl-nundo` | Nundo |
| `collection_keep` | `sl-lucky` | Collection |

Decision badge classes: `dec-keep`, `dec-trade`, `dec-review`, `dec-protected`.

### Dynamax keep rules (June 2026 — `dynamax-master-flag`)
- **Best Dynamax by IV** per max-evo target → keep, `NameⓂ{IV%}Ⓓ` (Master power-up
  candidate, `wonDynamaxMaster`), green/gold star — even if it also holds a capped slot.
- **Dynamax that wins a capped slot** (among other Dmax) → keep, `NameⒼ/Ⓤ/ⓛ{rank}Ⓓ`.
- **Slot-less Dynamax** → keep with `NameⓇ{IV%}Ⓓ` (raid candidate), green/gold star.
- **All Dynamax are kept** — none trade, so no Dmax visibility star.
- Dynamax compete only among themselves for capped slots and are excluded from the regular
  Master pass (`wonMasterSlot` is never set on a Dmax).

### Gigantamax keep rules (unchanged)
- Best league slot → keep with league nick + `Ⓧ`.
- Best overall IV% (no league slot) → keep with `NameⓇ{IV%}Ⓧ`, green star.
- Duplicate (not best, no slot) → trade, **visibility star** (rank 5) — surfaces
  above red but below none; does not affect keep counts or Pokédex counters.
- `Ⓓ`/`Ⓧ` always appears in the nick regardless of keep/trade.

---

## ⚑ Coordinator Review

**Verification status:** `analyse.js`, `config.js`, `render.js`, and `app.js` have all been
checked. Every June-2026 rule claim is now confirmed against source. No open verification
items remain.

### Confirmed against source
- **`luckyMasterMargin: 5`** — `config.js`
  (`// Lucky Pokémon get +5pp bonus in Master non-shadow winner comparison`); additive
  direction verified in `analyse.js`.
- **`GENDER_LOCKED_EVO`** — `config.js`: `new Set(['Combee', 'Kirlia', 'Snorunt', 'Burmy'])`.
  Stores **names only**, no evolution targets — the engine just clears evo when gender is
  unknown. The per-gender directions in §8 are correct in-game facts, not encoded in config.
- **`GENDER_DIMORPHIC`** — `config.js`: the 12 species listed in §8.
- **Star-type machinery** — `starType` strings, grey ML-placeholder, and the visibility star
  confirmed in `render.js` (the engine names it **visibility**, not "purple").
- **Star sort ladders** — both confirmed in `app.js`: `pokemonStarRank` (row level, with
  **Grey 3.5** and Cyan ahead of Blue) and `familyStarPriority` (family level, shiny between
  blue and red). See §6.

### Doc-vs-engine note (resolved toward engine, flagged for awareness)
1. The prior `PokéVault_Business_Rules.md` §5 listed the purified `*` at suffix position 3
   (after the shadow `p`, before `Ⓓ`). `analyse.js` emits `*` as the **final** character,
   after `※` (lines 282-295, with the shiny-slot re-order at 374-375). This doc follows the
   engine. No engine change is implied; flagged only because it reverses the older doc's order.

### Resolved stale items removed during consolidation
No longer pending — now correct in the engine: `FORM_SPLIT_FORMS`, `STANDALONE_SPECIES`, and
`COLLECTION_SETS` ported to the refactor; the `isFinalEvoStage` guard removed from the
blue/expensive-winner path (it remains only on the affordable-winner self-flag); CP removed
from the stable key; the shared-`Ⓡ` Master rule superseded by `Ⓜ` winner / `Ⓡ` non-winner;
and the retired single-file HTML reference.

### Audit — 2026-09-05 (Claude Code, brief `rules-md-audit-update`, verified against v3.5.84)

Requested audit covered 9 items (star colours, Dmax/Gmax, forms, purify indicator, nick
formats, ML placeholder, sub-group keepThreshold, Dmax/Gmax star threshold, Lucky
non-winner). **Finding: 7 of the 9 were already accurate and current** — this document's
header timestamp (previously "2026-06-23 / v3.5.56") was stale relative to its own body,
which had in fact been incrementally kept current through at least v3.5.73 in most sections.
The brief's premise ("not systematically updated since ~v3.5.53") held only for the header
stamp, not the content. Re-verified line-by-line against `analyse.js` anyway rather than
trusting the existing prose.

**Genuinely added (previously undocumented):**
1. §3 "Sub-group keepThreshold & cross-variant Lucky suppression" (v3.5.82, #91/#118/#119) —
   entirely new section. This was live implementation work in the *same* multi-session thread
   as this audit (PR #123 fixed the bug, PR #128/#126 removed the duplicate-logic root cause
   afterward) — see the git log for `fix/issue-118-119-subgroup-keepthreshold-complete` and
   `refactor/issue-126-resolvenickslot-refactor` for the full diagnostic trail if this summary
   is insufficient.
2. §6 decision-tree items 0d/0e (collection sub-threshold grey, Dmax/Gmax sub-threshold grey,
   v3.5.64/v3.5.80) — these conditions existed in code long before this audit but were never
   entered into the tree; only the ML-placeholder grey (item 8) had been.
3. §2 implementation note on `applyFallbackSlotDecision`/`resolveNickSlot` single-dispatch
   (v3.5.84, #126) — documents *why* rules 5–11 must never be re-implemented independently,
   given two prior regressions (#91, #118) from exactly that mistake.
4. §4 Lucky non-winner section — added a one-line cross-reference to the new §3 material so a
   reader doesn't miss the Lucky-vs-non-lucky mechanism while reading the older Lucky-vs-Lucky
   one.

**Verified unchanged, no edit needed:** star colour table (§6, already had Gold/Green/Blue/
Cyan/Grey/Red/None with matching definitions), all of §4's Dynamax/Gigantamax rules
(type-priority ladder, three independent Master slots, categorical Gmax-suppression-of-Normal),
the form system (§5, decorative-vs-decision, Rockruff/Burmy carve-outs), the purify indicator
(§7, Sha/Pur-driven threshold + #73 dedup), and the ML-placeholder refinement (§6 item 8,
#24/#37 strict-IV guard).

**Not otherwise touched:** §14 Pending Bugs (out of this brief's scope — a separate audit
would be needed to confirm which are still live against v3.5.84), and the duplicate, older
`pokevault-refactor/RULES.md` file (a stale fork of an earlier version of this document —
worth a decision on whether to delete it, since having two files both named `RULES.md` with
diverging content is its own source of the "which one is current" confusion this audit was
partly meant to fix; not deleted here since it wasn't in this brief's stated file list).

---

*End of PokéVault Business Rules & Design Reference — v3.5.84, 2026-09-05.*
