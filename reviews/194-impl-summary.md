# #194 — Genesect drives as a tracked collection set — impl summary (v3.5.111)

## What changed
- `pokevault-refactor/js/data.js`
  - `FORM_DROPDOWNS.Genesect` = `['Unknown','None','Burn','Chill','Douse','Shock']`.
  - `COLLECTION_SETS.Genesect` = `{ forms: ['None','Burn','Chill','Douse','Shock'], target: 5, label: 'Genesect drives', keepMaster: true }`.
  - `collectionCountsNone(species)`: true when the set lists `'None'` as a form. `getFormKey` returns
    `'None'` for such a set, and `getMissingForms` counts it, so the no-drive slot fills.
  - `POKEGENIE_FORM_TAGS` + `applyPokegenieFormTag(p)`: Pokégenie's `Burn`/`Chill`/`Douse`/`Shock`
    become the tag when no manual tag is set, and are cleared from `Form (G/U/L)`.
- `pokevault-refactor/js/analyse.js`
  - `Burn`/`Chill`/`Douse`/`Shock` removed from `FORM_SPLIT_FORMS` (only Genesect used them), so all
    Genesect are one family (`649`). Stable keys are unchanged (they use the Pokédex number + form).
  - `applyPokegenieFormTag` runs right after the overrides are applied (manual tag wins).
  - Collection keeper pass: `'None'` is a real form for a set that lists it; a set with
    `keepMaster` keeps its Master slot (`stripMaster = collSet ? !collSet.keepMaster : isRealForm`,
    same result as before for every other species).
- `pokevault-refactor/tests/genesect-drives.test.js` — 24 tests (1 skips without the personal export).
- `RULES.md` — new "Genesect drives" section; per-form keeper and self-tagged forms notes.
- `pokevault-refactor/index.html` — 3.5.111.

## Choices made
- **Master slot kept (`keepMaster`).** The issue asks for the same keeper pass as Vivillon/Furfrou,
  which also strips the IV-based Master slot. For Genesect that would turn the best one
  (CP 2380, 96%) from `GenesectⓂ96` into `GenesectⓇ96`. Genesect is a real Master/raid Pokémon and
  the issue says drives shouldn't change the nick, so the default keeps Ⓜ. Flipping it is one word
  (`keepMaster: false`).
- **Mythical protection.** The mythical list doesn't bypass the collection pass: on export 402 every
  Genesect except the Master and Ultra keepers was already `trade`. Now untagged ones are `review`
  until tagged; tagged non-best duplicates `trade`, as asked.
- **Drive-exported rows' league pools.** Pokégenie also puts the drive in `Form (U)`, which made a
  Burn Genesect compete in a `Genesect|Burn` Master pool of its own (it took `M_tentative` +
  `best_overall` there). The drive values are cleared from `Form (G/U/L)` so all Genesect compete together.
- **Shiny:** same as Furfrou/Vivillon — shinies are in the drive bucket. The shiny Shock (86.7%) is
  the best Shock, so it fills the Shock slot (kept as shiny); the non-shiny Shock 1880 (84.4%) trades.
- **Dropdown hint skipped**: neither the Set Forms modal nor the row panel has a hint for any species,
  so per the issue none was added. The colour guide is in the `FORM_DROPDOWNS` comment and RULES.md.
- 'Unknown' stays a placeholder, never a drive.

## Export 402 (export 410 isn't in the project files)
- Without tags (code change only): 14 rows change, all Genesect. 12 untagged go `trade` → `review`;
  Burn 1887 and Chill 1871 (Pokégenie-tagged) become their drive keepers `GenesectⓇ87` / `GenesectⓇ80`.
- With the issue's drive tags applied (Chill ×6, Burn ×4, Shock ×5 incl. the shiny, Douse ×1,
  None ×1; CP 1840 untagged): 8 rows change, all Genesect. Kept: Chill 2380 `GenesectⓂ96`,
  Burn 1890 `GenesectⓇ89`, Douse 1891 `GenesectⓇ89`, Shock 2347 shiny `GenesectⓇ87※`,
  None 1852 `GenesectⓊ94` (Ultra keeper). CP 1900 Chill (93%) stays review ("≥90% but not best in
  family", unchanged). The other 10 tagged trade; CP 1840 is review until tagged.
- No other species changes in either run.

## Test results
- `npx jest`: 66 suites, 1273 passed, 47 skipped, 1 todo (without the personal export, as in CI).
  With `tests/export402.csv` present: 1281 passed, 39 skipped.
- e2e (Playwright) runs only in CI.
