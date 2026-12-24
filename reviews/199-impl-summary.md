# #199 — Dex Have view by form and copy-as-text lists — impl summary (v3.5.115)

## What changed
- `pokevault-refactor/js/app.js`
  - `renderDexHaveView` split into `computeDexHave()` (which rows, counts and form lines) and the
    renderer, so the trade list uses exactly the view's rows. Species with no tracked forms take the
    old code path unchanged.
  - New helpers: `dexTrackedForms()` (`COLLECTION_SETS` ∪ `SPECIES_FORMS`, same list as
    `getMissingForms`), `buildDexFormLines()` (one line per `getFormKey` bucket with count, lucky,
    starred, Trade and `heldAs`), `isDexFormSpare()`, `dexLineFormKeeper()`, `dexHaveQualifies()`,
    `dexFormLineVisible()` / `dexFormLineFilterActive()`, `toggleDexFormLines()` and the
    `dexFormsOpen` open/closed state.
  - `renderDexMissingView` split into `computeDexMissing()` and the renderer (no logic change), so
    the missing list uses exactly the view's entries.
  - `buildDexTradeText()`, `buildDexMissingText()` and `copyDexList()`; `updateDexFilterButtons()`
    labels and shows the button per view.
- `pokevault-refactor/index.html` — `📋 Copy trade list` button beside Have/Missing; 3.5.115.
- `pokevault-refactor/css/styles.css` — badge and form-line styles.
- `pokevault-refactor/tests/dex-have-forms.test.js` — 36 new tests; `tests/dex-forms-loader.js`
  exposes the new functions and the Solo/Spares/Excl./view setters.
- `RULES.md` — "Dex Have view by form" and "Copy lists" sections; `HANDOFF.md`.

## Why
Mariellen shares her Dex lists with trading friends, and forms matter both ways. The Have view
counted species only, so a single Polar Vivillon looked like a spare, and neither list could carry
forms out of the app.

## Decisions (Mariellen agreed these two defaults before the build)
1. When the best of a form is held as an earlier stage (best Polar is a Scatterbug), the Vivillon
   row's Polar line counts only Vivillons, says `held as Scatterbug`, and counts those Vivillons as
   spares. A form only the earlier stage holds still shows on the Vivillon row as `×0 held as
   Scatterbug` (not counted in the badge).
2. Lists use the app's own form names: `Furfrou – Heart`, `Squawkabilly – Blue Plumage`.

Other choices made while building (no question needed, easy to change):
- Untagged / `Unknown` members share a `Form not set` line and are never spares (`Trade: –`). This
  lowers the species Trade for untagged collection species compared with before.
- Spares exclude luckies, starred, the species' shiny keeper (as before) and the form's collection
  keeper (also a grey-star one).
- Solo / Spares / Excl. Lucky / Excl. Keeps judge each form line; while one is on, form lines open
  by default. The species row's ×N stays the species total.
- The badge counts forms this species holds; unobtainable forms (Fancy, Poké Ball) stay in the
  total, as #186 left Have counts unchanged.
- The copy text has no header line, as the issue asked for one entry per line.

## Review changes (PR comment, 24 Dec 2026)
- **Copy missing list** now leaves out what a trading friend can't give: species not in GO, forms
  that can't be obtained (`UNAVAILABLE_FORMS`: Vivillon/Scatterbug Fancy and Poké Ball) and, with
  Shiny on, species with no shiny in GO. It behaves as if ✨ Available only were on; the view is
  unchanged, so the copy can now be shorter than the view. A species left with no forms isn't listed.
- Genesect's `None` slot copies as `No drive` in both lists (view unchanged).
- RULES.md notes that a form missing at more than one stage is listed per stage, and that ✗ Evolvable
  trims it.
- 5 new tests (32–36); the view-vs-copy test now compares against the view with ✨ Available only
  on and not-in-GO rows removed.

## Reuse
The clipboard + toast pattern of `copyDexSelection` (#121) is reused. The selection itself isn't:
it holds GO search tokens, and these lists are plain names with forms.

## Test results
`npx jest`: 69 suites, 1366 passed, 47 skipped, 1 todo (was 1330). Playwright e2e runs in CI only
(browser download is blocked in this environment).

Export 402 not used: the Dex needs the Supabase species list, and 402 has no form tags, so every
collection species would show only a `Form not set` line. Keepers and analysis are untouched.

## PR URL
https://github.com/mariellen/pokevault/pull/202

## Deviations
None from the issue.

## Open questions
None blocking.
