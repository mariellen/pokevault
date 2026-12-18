# Impl summary — issue-166-startup-sequencing

## What changed

- **`pokevault-refactor/js/supabase.js`**
  - `loadCollectionFromCloud(onPage)` now returns `null` when any page request fails (was: a
    silent partial/empty result), `false` when the cloud is empty, rows otherwise. Optional
    `onPage(count)` progress callback.
  - `loadOverrides()` is a thin wrapper that records the in-flight promise
    (`overridesLoadPromise`); `overridesLoadedOnce` flips true on the first successful load.
    New `waitForOverrides(maxMs)` and `resetOverridesState()` (used on sign-out).
  - `loadOverrides()` no longer touches `#cloudLoadBtn` / `#cloud-load-status` and no longer
    makes the extra "has cloud data?" request.
  - When overrides arrive with a collection on screen: if that collection was analysed before
    any overrides had loaded, `reanalyseWithLateOverrides()` re-runs `analyse()`; otherwise the
    old in-place patch (`applyOverridesToPokemon`) runs as before.
- **`pokevault-refactor/js/app.js`**
  - `loadFromCloud()` (behind `autoLoadFromCloud()` and the Retry button `handleCloudLoad()`):
    shows the "LOADING YOUR COLLECTION FROM CLOUD…" state with a page count, starts the
    overrides load if none is running, waits (capped at 10 s) for overrides once the rows are in,
    then `processCloudRows()`. Empty cloud → import screen; failed load → import screen +
    "☁ Retry loading from cloud".
  - `handleCloudLoad()` early-returns while `loadInProgress` (`handleFile` already did).
  - `setLoadInProgress()` also disables the header 📂, "Import your own CSV" and Retry buttons,
    with a "Loading your collection — please wait" tooltip and dimmed look.
  - The loading state is shown as soon as app.js runs (before `window.load`); the load handler
    is wrapped so it always ends on the dashboard, the import screen or an error.
  - `handleFile()` waits (capped) for an in-flight overrides load before `analyse()`.
  - `recordAnalyse()` notes whether overrides had loaded when `analyse()` ran;
    `reanalyseWithLateOverrides()` re-runs it through #167's `reanalyseCollection()` (same rows,
    keeps open families, page and scroll) when they arrive late.
  - Banner: `checkForIncompleteSave()` reads the latest session of any status and skips it
    unless it is `in_progress`/`failed`, and skips when the collection just loaded is ≥90% of
    `total_records`. `clearIncompleteWarningIfHealthy()` now also clears `failed` sessions.
- **`pokevault-refactor/js/auth.js`** — sign-out calls `resetOverridesState()`.
- **`pokevault-refactor/index.html`** — `#cloudLoadBtn` relabelled "☁ Retry loading from cloud"
  and no longer a `.cloud-btn` (signed-out visitors can read the cloud collection, so their Retry
  must not be disabled by `disableCloudButtons`). "Import your own CSV" button gets
  `id="tryOwnBtn"`. v3.5.96 → v3.5.97, then v3.5.98 after #167 took v3.5.97.
- **Tests**
  - `tests/startup-sequencing.test.js` (new, 15 tests) + `tests/startup-sequencing-loader.js`
    (loads supabase.js + app.js together; mocked network and engine; timers scaled ÷1000):
    `handleCloudLoad`/`handleFile` no-op while loading; disabled-with-reason controls; UI during
    load (drop zone + button hidden); failed load → Retry; empty → no button; `loadOverrides`
    never writes the button/status; slow overrides are awaited before `analyse()`; overrides past
    the cap re-run `analyse()`; a later refresh patches instead; banner: failed session cleared,
    short load not cleared, old failed session ignored when latest is complete, healthy load
    skips the banner, real failure still warns.
  - `tests/e2e/startup-load.spec.js` (new, Playwright): holds then aborts Supabase requests;
    checks the loading state with no drop zone / button, then the Retry state.
- **`RULES.md`** — new "Startup / load sequence" subsection in §13.

## Why

Issue #166: on open, the import box looked live but was dead, a "Cloud collection available"
message and button appeared while the app was already auto-loading (and tapping it started a
second concurrent load), `analyse()` could run before overrides arrived (stale keepers), and a
`failed` sync session showed the incomplete-save banner on every load.

## PR URL

https://github.com/mariellen/pokevault/pull/169

## Test results

Full Jest suite (after merging main with #167): **57 suites passed; 1047 passed, 39 skipped
(personal-fixture skips), 1 todo, 0 failed.** The Playwright spec couldn't run in this session (browser download blocked); it runs
in the E2E check on the PR.

## Deviations / notes

- A failure part-way through the collection pages is now treated as a failed load (Retry)
  rather than showing a partial collection.
- The Supabase row behind the 1,000-of-16,902 banner wasn't inspected; both fixes (latest
  session only, and clearing `failed` after a healthy load) cover either status.
- Retry shows only after a failure; an empty cloud shows the plain import screen.
