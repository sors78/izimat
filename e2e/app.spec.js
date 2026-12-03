import { test, expect } from '@playwright/test';

test('the legacy calculator remains available in the Vite build', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#view-calc')).toBeVisible();
  await page.locator('#expression').fill('2+3*4');
  await page.locator('[data-key="="]').click();
  await expect(page.locator('#calc-result')).toContainText('14');
});

test('stereometry navigation respects the selected tool tab', async ({ page }) => {
  await page.goto('./');
  await page.locator('[data-view="stereometry"]').click();

  await expect(page.locator('#view-stereometry')).toBeVisible();
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await expect(page.locator('#stereo-metrics')).toContainText('Объём');

  // The initial tab is "Bodies"; the section controls must remain hidden there.
  await expect(page.locator('[data-stereo-panel="bodies"]')).toBeVisible();
  await expect(page.locator('[data-stereo-panel="sections"]')).toBeHidden();
  await expect(page.locator('#stereo-section')).toBeHidden();

  // The section action is available only after opening its own tool tab.
  await page.locator('[data-stereo-tab="sections"]').click();
  await expect(page.locator('[data-stereo-panel="sections"]')).toBeVisible();
  await expect(page.locator('#stereo-section')).toBeVisible();

  // The button is wired to the section engine, not merely rendered in the UI.
  await page.locator('#stereo-section').click();
  await expect(page.locator('#section-result strong')).toBeVisible();
  await expect(page.locator('#section-result strong')).toContainText('сечение');

  // Switching tool tabs and top-level views must not expose the wrong panel.
  await page.locator('[data-stereo-tab="bodies"]').click();
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await expect(page.locator('#stereo-section')).toBeHidden();

  await page.locator('[data-view="calc"]').click();
  await expect(page.locator('#view-calc')).toBeVisible();
  await expect(page.locator('#view-stereometry')).toBeHidden();

  // Lazy mounting happens once; re-entry preserves a valid tab state.
  await page.locator('[data-view="stereometry"]').click();
  await expect(page.locator('#view-stereometry')).toBeVisible();
  await expect(page.locator('[data-stereo-panel="bodies"]')).toBeVisible();
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await expect(page.locator('#stereo-section')).toBeHidden();
});

test('the solid selector and parameter edits recalculate properties', async ({ page }) => {
  await page.goto('./#stereometry');
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await page.locator('#stereo-solid').selectOption('cube');
  await page.locator('#param-a').fill('3');
  await page.locator('#stereo-build').click();
  await expect(page.locator('#stereo-metrics')).toContainText('27');
});
