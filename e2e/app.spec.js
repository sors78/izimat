import { test, expect } from '@playwright/test';
test('the legacy calculator remains available in the Vite build', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#view-calc')).toBeVisible();
  await page.locator('#expression').fill('2+3*4');
  await page.locator('[data-key="="]').click();
  await expect(page.locator('#calc-result')).toContainText('14');
});
test('stereometry navigation lazily mounts the 3D workspace', async ({ page }) => {
  await page.goto('./');
  await page.locator('[data-view="stereometry"]').click();
  await expect(page.locator('#view-stereometry')).toBeVisible();
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await expect(page.locator('#stereo-section')).toBeVisible();
  await expect(page.locator('#stereo-metrics')).toContainText('Объём');
});
test('the solid selector and parameter edits recalculate properties', async ({ page }) => {
  await page.goto('./#stereometry');
  await expect(page.locator('#stereo-solid')).toBeVisible();
  await page.locator('#stereo-solid').selectOption('cube');
  await page.locator('#param-a').fill('3');
  await page.locator('#stereo-build').click();
  await expect(page.locator('#stereo-metrics')).toContainText('27');
});
