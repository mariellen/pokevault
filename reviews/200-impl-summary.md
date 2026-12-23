# #200 — Collection keeper ties rank evolved stage before favourite — impl summary (v3.5.114)

## What changed
- `pokevault-refactor/js/analyse.js` — the per-form collection keeper winner sort
  (`best = sameForm.sort(…)`) is now: `ivAvg` desc → more evolved stage → favourite → CP desc.
  #197 had favourite before stage. The comment above the sort states the new order and why.
- `pokevault-refactor/tests/family-form-keepers.test.js`
  - The #197 test "at the same IV a favourite beats the more evolved stage" is inverted: the
    Sawsbuck now beats a favourited Deerling at the same IV.
  - New `#200` block, 7 tests: the issue's three groups (Red Flabébé line with a favourited
    Flabébé, Blue Flabébé 100% favourite vs Florges 100%, Savanna Scatterbug favourite vs Vivillon),
    same stage + same IV → favourite wins, same stage + same IV + no favourite → higher CP wins,
    higher-IV lower stage still beats lower-IV higher stage, single-stage sets (Furfrou,
    Squawkabilly, Unown) still let favourite then CP break a tie.
  - 4 of these fail on main; all pass with the fix.
- `RULES.md` — the #197 winner line now states the new order.
- `pokevault-refactor/index.html` — 3.5.114.

## Why
Pokégenie keeps the old pre-evolution row after an evolve, with the same IVs, and that row can still
carry a stale favourite flag. With favourite ahead of stage, the stale Flabébé row was the keeper
(`FlorgesⓇ96` on a Pokémon that no longer exists) and the real Florges wasn't. Mariellen agreed the
tie order should be IV, then stage, then CP; favourite now only breaks ties within one stage.

## Test results
`npx jest`: 68 suites, 1330 passed, 47 skipped, 1 todo. Playwright e2e runs in CI only (browser
download is blocked in this environment).

Export 402 (`scripts/compare-analyse.js`, main vs branch): 0 rows change. Export 402 has no form
tags for these lines, so the per-form keeper never runs for them; export 410 with tags isn't
available here, so the issue's three groups are covered by the unit tests instead.

## PR URL
https://github.com/mariellen/pokevault/pull/201

## Deviations
None.

## Open questions
None.
