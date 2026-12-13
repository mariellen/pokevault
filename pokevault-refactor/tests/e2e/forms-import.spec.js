// ═══════════════════════════════════════════════════════════════════════
// PokéVault — #162 Import forms file: preview → confirm (E2E)
//
// Seeds the synthetic collection (same approach as collection.spec.js: Supabase aborted, so the
// app runs offline and saves overrides to the local cache only), then imports a small forms CSV
// for the fixture's one Pikachu and checks the preview buckets, the confirm, and that a
// re-import reports nothing to do.
// ═══════════════════════════════════════════════════════════════════════
const path = require('path');
const { test, expect } = require('@playwright/test');

const FIXTURE = path.join(__dirname, 'fixtures', 'synthetic-collection.csv');

async function seedCollection(page) {
  await page.route('**/*.supabase.co/**', route => route.abort());
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('#fileInput')).toBeEnabled();
  await page.locator('#fileInput').setInputFiles(FIXTURE);
  await expect(page.locator('#hdr-stats')).toContainText('Total', { timeout: 15000 });
  await expect(page.locator('.family-card').first()).toBeAttached({ timeout: 15000 });
}

const formsFile = (text) => ({ name: 'forms.csv', mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') });

test('#162 forms import: preview buckets → confirm sets the form → re-import is a no-op', async ({ page }) => {
  await seedCollection(page);
  // allPokemon is a top-level `let` in render.js — reachable from the page's global scope.
  const pikaKey = await page.evaluate(() => allPokemon.find(p => p.name === 'Pikachu').stableKey);
  expect(pikaKey).toBeTruthy();

  const csv = [
    'stable_key,special_form,confidence',
    `${pikaKey},Astronaut,0.97`,
    'not|a|real|key,Captain,0.5',
  ].join('\r\n');
  await page.locator('#formsFileInput').setInputFiles(formsFile('﻿' + csv));

  const modal = page.locator('#forms-import-modal');
  await expect(modal).toHaveClass(/open/);
  const body = page.locator('#forms-import-body');
  await expect(body).toContainText('Will be set 1');
  await expect(body).toContainText('Not found 1');
  await expect(body).toContainText('Pikachu');
  await expect(body).toContainText('Astronaut');
  const confirm = page.locator('#formsImportConfirm');
  await expect(confirm).toHaveText('Set 1 form');
  await expect(confirm).toBeEnabled();

  await confirm.click();
  await expect(body).toContainText('Set 1 form');
  await expect(page.locator('#formsImportCancel')).toHaveText('Close');
  const after = await page.evaluate((k) => {
    const p = allPokemon.find(x => x.stableKey === k);
    return { specialForm: p.specialForm, vivillonPattern: p.vivillonPattern };
  }, pikaKey);
  expect(after).toEqual({ specialForm: 'Astronaut', vivillonPattern: 'Astronaut' });
  await page.locator('#formsImportCancel').click();
  await expect(modal).not.toHaveClass(/open/);

  // Same file again → nothing to do.
  await page.locator('#formsFileInput').setInputFiles(formsFile(csv));
  await expect(modal).toHaveClass(/open/);
  await expect(body).toContainText('Nothing to do');
  await expect(confirm).toBeDisabled();
});

test('#162 forms import: a costume not in the Pikachu list is rejected and not saved', async ({ page }) => {
  await seedCollection(page);
  const pikaKey = await page.evaluate(() => allPokemon.find(p => p.name === 'Pikachu').stableKey);
  await page.locator('#formsFileInput').setInputFiles(formsFile(`stable_key,special_form\n${pikaKey},Astronut\n`));
  const body = page.locator('#forms-import-body');
  await expect(body).toContainText('Rejected 1');
  await expect(body).toContainText('Astronut');
  await expect(page.locator('#formsImportConfirm')).toBeDisabled();
});
