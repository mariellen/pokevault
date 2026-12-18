// ═══════════════════════════════════════════════════════════════════════
// PokéVault — #166 Startup sequencing (E2E)
//
// While the startup cloud load runs, the page shows one "Loading your collection from
// cloud…" state: no live-looking drop zone and no "Load last collection" button. If the
// load fails, the import screen comes back with the cloud button as a Retry.
//
// Every Supabase request is held for a moment and then aborted, so the load is visibly
// in progress first and then fails deterministically (no real data, no auth).
// ═══════════════════════════════════════════════════════════════════════
const { test, expect } = require('@playwright/test');

test('#166 during auto-load the drop zone and cloud button are hidden; a failed load offers Retry', async ({ page }) => {
  await page.route('**/*.supabase.co/**', async route => {
    await new Promise(r => setTimeout(r, 2500));
    await route.abort();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  // Loading state, not the drop zone.
  await expect(page.locator('#loading-section')).toBeVisible();
  await expect(page.locator('#loading-msg')).toContainText('LOADING YOUR COLLECTION FROM CLOUD');
  await expect(page.locator('#dropZone')).toBeHidden();
  await expect(page.locator('#cloudLoadBtn')).toBeHidden();

  // After the forced failure: import screen + Retry.
  const retry = page.locator('#cloudLoadBtn');
  await expect(retry).toBeVisible({ timeout: 15000 });
  await expect(retry).toContainText('Retry');
  await expect(retry).toBeEnabled();
  await expect(page.locator('#dropZone')).toBeVisible();
  await expect(page.locator('#loading-section')).toBeHidden();
  await expect(page.locator('#cloud-load-status')).toContainText(/retry/i);
  await expect(page.locator('#fileInput')).toBeEnabled();
});
