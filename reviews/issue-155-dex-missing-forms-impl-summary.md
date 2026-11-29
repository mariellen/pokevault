# Impl summary — issue-155-dex-missing-forms

## What changed

- **`js/data.js`**: new `SPECIES_FORMS` list (real, Pokégenie-exported forms: Giratina, Dialga,
  Palkia, Tornadus, Thundurus, Landorus, Enamorus, Deoxys — Mewtwo Armored omitted, see Open
  questions), new `getFormKey(p, speciesName)` and `getMissingForms(speciesName, members,
  predicate)` helpers (placed next to `normalizeFormString`), and one-line pointer comments above
  `SPECIES_FORMS`, `FORM_DROPDOWNS`, and `COLLECTION_SETS` cross-referencing each other and the
  drift-guard tests.
- **`js/analyse.js`**: hoisted `FORM_SPLIT_FORMS` out of `buildFamilyMap` to module scope (only
  edit to this file) with a pointer comment to the drift guard. No content change — the three
  `buildFamilyMap` call sites now resolve it via closure; `buildFamilyMap` behaviour is
  byte-identical (confirmed by the untouched existing suite staying green).
- **`js/app.js`**:
  - Family-header badge (`renderFamilyFiltered`, ~line 763): `missing` now comes from
    `getMissingForms(primaryName, members)` instead of the inline `collSet.forms.filter(...)`.
    `havePatterns` (used for the count/colour) is unchanged. Badge output confirmed
    byte-identical via snapshot tests (Vivillon/Furfrou/Squawkabilly/Florges).
  - `renderDexMissingView`: added one predicate (`dexFormPredicate`) built from the active
    qualifiers (shiny, lucky, Dmax, Gmax, hundo, #145 league-rank-100 — same-individual AND when
    more than one is active) and used it with `getMissingForms` to find species that are owned
    (not species-level "missing") but still missing a tracked form. Those get pushed onto
    `missing` with an entry in a new `missingFormsByNum` map; rendering adds a `Missing forms: …`
    sub-line only for those — species that are wholly missing render exactly as before (no
    sub-line). The existing species-level `missing` computation (the long if/else qualifier
    chain) was left untouched, per the brief.
- **`css/styles.css`**: `.dex-missing-forms` (small muted sub-line, indented under the row).
- **`RULES.md`**: new "Forms in the dex" subsection under §4 (Special Pokémon Type Rules).
- **`tests/loader.js`**: added `FORM_SPLIT_FORMS`, `SPECIES_FORMS`, `FORM_DROPDOWNS`,
  `COLLECTION_SETS`, `getFormKey`, `getMissingForms` to the returned scope (additive).
- **`tests/dex-forms-loader.js`** (new): loads config→data→pokemon_go_base_stats→analyse→
  render→app into one scope (same technique as `dex-league-rank-filter-loader.js`), exposing
  `renderDexMissingView`, `renderFamilyFiltered`, `applyDexFilters`, the form helpers/lists, and
  setters for `allPokemon`/`allSpecies`/the `dexQual*`/`dexLeagueRank100` state.
- **`tests/dex_forms.test.js`** (new): 19 tests — 3 drift guards, 5 helper tests, 4 badge-
  regression snapshots, 7 Dex Missing view tests (brief's tests 1–16, consolidated where a single
  `it` covers two numbered cases).
- **`tests/trading-tracker-loader.js`** and **`tests/dex-league-rank-filter-loader.js`**: added
  `data.js` to their concatenated source — both load `app.js`'s `renderDexMissingView`, which now
  calls `getMissingForms` (data.js). Without this they threw `getMissingForms is not defined`.
- **`index.html`**: version bump v3.5.92 → v3.5.93 (title, logo, all `?v=` cache-busting strings).

## Why

Implements issue #155 per `briefs/issue-155-dex-missing-forms.md`: the Dex Missing view was
species-level only, so owning shiny Giratina Altered hid the whole species from "Legendary +
Shiny + Missing" even though shiny Origin was still missing, and self-tagged forms (Furfrou,
Squawkabilly, etc.) had no way to show up as missing anywhere in the dex. Single source of truth
for "which forms exist / which are missing" (`SPECIES_FORMS`/`getFormKey`/`getMissingForms`),
reused by both the family-header badge and the new Dex sub-line, per the brief's "ADD NO
DUPLICATE LISTS OR LOGIC" design principle.

## Test results

Full suite: **1027 passed**, 2 skipped, 1 todo (unchanged pre-existing counts) — only failures are
the 4 pre-existing `csp.test.js` failures (untracked file, unrelated to this PR; confirmed by
running the suite on main before this branch's changes — same 4 failures).

## Deviations from the brief

- **Mewtwo Armored omitted from `SPECIES_FORMS`.** The brief's starter code block includes it but
  flags it inline ("confirm with Mariellen before shipping") and separately lists "Mewtwo
  Armored: include as a collectable form?" under Open questions. Including it would also require
  adding `'Armored'` to `FORM_SPLIT_FORMS` (analyse.js) to pass drift guard #2 — which changes
  main-list family grouping (an Armored Mewtwo would split into its own family card), a
  user-visible behaviour change beyond the dex feature. Shipped without it rather than guess;
  see Open questions below.
- **Per-individual qualifier predicate, not species-level OR for league-rank-100.** The Have
  view's league-rank-100 narrowing (#145) is species-level — a hundo and a Great-100 individual
  of the same species can be two different individuals and the species still qualifies. For the
  per-FORM ownership check here, I kept it per-individual (one member must satisfy every active
  qualifier itself) rather than mixing in that species-level OR, since a form is tied to one
  specific individual and the brief gave no worked example for this cross-individual case. Test
  15 (hundo + league-100) covers the per-individual behaviour this produces.
- Section 5's "grep the whole repo for `specialForm||`" follow-up: full result is `analyse.js:1706`
  and `analyse.js:1744` (collection-keeper logic, not touched) and `render.js:242` (row dropdown
  selected-state, not touched) — `app.js:765` (the badge) is the one this PR changed.

## Open questions (relay to Mariellen, per brief — did not block on these)

- Confirm exact `Form` strings for Shaymin, Hoopa, Kyurem, Necrozma, Zacian/Zamazenta, Zygarde,
  Meloetta before adding them to `SPECIES_FORMS`.
- Mewtwo Armored: include as a tracked form? If yes, also needs `'Armored'` added to
  `FORM_SPLIT_FORMS` (analyse.js) — confirm that family-card-splitting side effect is wanted too.

## Known limitations (unchanged from brief)

- Self-tagged results are only as good as her tagging — untagged Furfrou/Squawkabilly ('Unknown')
  show every trim/plumage as missing until tagged.
- "Available only" shiny filter stays species-level.
- Have view stays species-level (not touched by this PR).
- Dmax/Gmax qualifiers combined with a `SPECIES_FORMS` species (all currently Legendary, so never
  Dmax/Gmax-eligible) bypass the species-level category gating that the existing Dmax/Gmax
  species-level checks apply — an edge combo with no practical effect today since no
  `SPECIES_FORMS` species is Dmax/Gmax-eligible, but noted for future `SPECIES_FORMS` additions.
