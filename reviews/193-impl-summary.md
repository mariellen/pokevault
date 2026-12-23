# #193 — Cull modal form tags and form-keyed 🔍 Fam strings — impl summary (v3.5.112)

## What changed
- `pokevault-refactor/js/app.js`
  - `FORM_TO_GO_SEARCH`: one module-level form→GO-term map, used by `buildGoSearchStr`,
    `buildFamilySearchStr` and the family strings (the two copies of the old local map are gone).
    New type words, checked in GO by Mariellen on 24 Dec 2026: Tauros Aqua→`water`, Blaze→`fire`,
    Combat→`fighting&!fire&!water`; Oricorio Baile→`fire`, Pom-Pom→`electric`, Pa'u→`psychic`,
    Sensu→`ghost`. Castform, Primal Groudon and Genesect are left out (not confirmed; label only).
  - `FORM_REGION` / `formRegion()`: the Paldean Tauros breeds count as Paldea, so the Normal Tauros
    gets `&!paldea` in both 🔍 Me and 🔍 + Fam.
  - `buildFamilyNamesSearchStr(allNames, famForm, famGender)`: a form-keyed family adds its term
    (gender terms always; other terms only for one-species strings); a gender-split family adds
    `male`/`female`; regional handling unchanged.
  - `familySplitGender`, `familyAllNames`, `familyNamesSearchStr`: shared by the main list
    (`renderFamily`, `renderFamilyFiltered`) and `openCullModal`, so the 🔍 + Fam and Cull 🔍 Fam
    strings are always identical. (Before, the Cull modal skipped `VALID_EVOLUTIONS` names when the
    evolution-chain DB wasn't loaded; it now uses the main list's names.)
  - `familySearchAlsoMatchesOtherForms`: adds "(also matches other forms)" to the 🔍 + Fam / 🔍 Fam
    tooltip when the string can't separate a same-species family in another form.
  - `familyFormLabel` / `familyFormTagHTML`: the form tag, used by the main list header and every
    Cull row.
- `pokevault-refactor/tests/cull-form-label.test.js` — 32 tests.
- `pokevault-refactor/tests/go-search-loader.js` — exposes the new helpers.
- `RULES.md` — new "Form tags and form-keyed family searches" section under §12 Search.
- `pokevault-refactor/index.html` — 3.5.112.

## Choices made
- **Label spelling is Pokégenie's (`Alola`, not "Alolan").** The issue says to reuse the main list's
  string and not invent one; the main list has always shown `Alola`.
- **The main list header tags the Normal family of a pair too** (`Geodude Normal`). The issue asks for
  one helper so the header and the modal can't disagree; on export 402 this adds a tag to 41 headers
  and changes nothing else there.
- **Gender-split families (Frillish/Jellicent, Pyroar) are handled like Indeedee:** tag `Male`/`Female`
  and `&male`/`&female` in the family string. Without that, a pair would read `Normal`/`Normal`.
- **Type words only for one-species strings.** GO reads `,` before `&`, so `burmy,wormadam&grass`
  would rule out every Burmy. Gender terms carry through evolution, so `espurr,meowstic&female` is fine.
- Terms already in the map (attack/defense/speed, hero, midnight…) now also reach the family string
  for one-species form families (e.g. `deoxys&speed`, `zamazenta&hero`), as the issue asks.

## Export 402 check
- Cull modal: 473 rows, same order, same 🗑 counts, same subtitle (3738). Only the 🔍 Fam strings
  (36 rows) and the tags change.
- 48 names head more than one family (the issue counts 49 on export 410).
- Main list: 41 headers gain a tag, 2 🔍 + Fam strings change (Frillish ♂/♀), 8 🔍 Me strings
  change (the four Tauros families and four Oricorio families).
- Analysis output (decision, slot, star, nickname): unchanged; no analyse.js change.
- Diff: `export402-family-labels-and-search-193.csv` in the project files (not committed).

## Tests
`cd pokevault-refactor && npm ci && npx jest` → 67 suites, 1305 passed, 47 skipped.
