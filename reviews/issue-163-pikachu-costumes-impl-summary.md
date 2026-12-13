# Impl summary — issue-163-pikachu-costumes

## What changed

- **`pokevault-refactor/js/data.js`**: added 10 costumes to `FORM_DROPDOWNS.Pikachu`, each inserted
  at its alphabetical position (the existing `'Unknown','None'`-first, case-insensitive,
  numeric-aware order): `Astronaut`, `Captain`, `Cosmog Spacesuit`, `Egg Crown`, `Ethan Hat`,
  `Halloween 2026`, `Marathon Visor`, `Pikachu Belle`, `Pyrite Crown`, `Winter Carnival Outfit`.
  No existing string changed. The source comment above the list now mentions #163.
- **`pokevault-refactor/tests/pikachu-costume-dropdown.test.js`**: new test asserting all ten are
  present, `Sun Crown` still exists alongside `Egg Crown`, and none of the ten leaked into the
  Pichu/Raichu lists. The existing `>= 80`, no-duplicates, alphabetical and `Unknown`/`None`-first
  tests still pass.
- **`pokevault-refactor/tests/analyse.pikachu-costume-keeper.test.js`**: one new test — a Pikachu
  set to `Marathon Visor` is a per-costume keeper (`RaichuⓇ96`), same as any other costume.
- **`RULES.md`**: new short "Pikachu costume list" subsection in §4 (one list only, how to add a
  costume, what #163 added, Pikachu-only decision).
- **`pokevault-refactor/index.html`**: v3.5.94 → v3.5.95 (title, logo, `?v=` strings).

## Why

#162 (Import forms file) rejects any form string not in the species' own `FORM_DROPDOWNS` list.
These ten are worn by Pokémon in the collection and are in the prepared 268-row import file, so
they have to exist before #162 lands.

## Requirement checks

1. Alphabetical insertion — done; verified with the same comparator the test uses.
2. **Pichu/Raichu are NOT shared by reference** — they have their own short lists. Decision: the
   ten are added to **Pikachu only**. The prepared import file is for Pikachu-stage Pokémon, and
   there's no evidence any of these are on a Pichu or Raichu in the collection. If the scanner
   finds one (e.g. a `Marathon Visor` Raichu), #162 will report it as rejected and the string can
   be added to that list then.
3. Tests updated — see above.
4. **No second list exists.** Searched `js/` for costume strings: they appear only in
   `FORM_DROPDOWNS`. The keeper logic (`analyse.js` line ~211, `COSTUME_KEEPER_SPECIES`) keys off
   the species, not the costume name, so the new costumes are keepers as soon as they're set
   (covered by the new keeper test). Nothing copied.
5. RULES.md didn't enumerate the costumes; added a short subsection so the "one list, Pikachu-only
   unless seen" rule is written down.
6. Branch + PR, version bump, this summary, HANDOFF.md.

## Test results

Full Jest suite: **54 suites passed; 998 passed, 39 skipped (personal-fixture `it.skip`s), 1 todo,
0 failed.**

## PR URL

See HANDOFF.md (PR opened from `feature/issue-163-pikachu-costumes`).

## Deviations

None.

## Open questions

- #129 (Spinda pattern forms) is still open with no PR; it touches a different array entry
  (Spinda), so no conflict with this change.
