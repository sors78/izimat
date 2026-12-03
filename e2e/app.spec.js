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


test('all primary navigation destinations resolve to an accessible view', async ({ page }) => {
  await page.goto('./');
  const tabs = page.locator('.nav-tab');
  const count = await tabs.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const tab = tabs.nth(i);
    const view = await tab.getAttribute('data-view');
    await tab.click();
    await expect(page.locator(`#view-${view}`)).toBeVisible();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(tab).toHaveAttribute('aria-controls', `view-${view}`);
  }
});

test('unknown deep links safely fall back to the calculator', async ({ page }) => {
  await page.goto('./#missing-view');
  await expect(page.locator('#view-calc')).toBeVisible();
  await expect(page.locator('[data-view="calc"]')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/#calc$/);
});

test('stereometry workspace stays within a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('./#stereometry');
  await expect(page.locator('#stereo-canvas')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
  await expect(page.locator('[data-stereo-tab="bodies"]')).toHaveAttribute('aria-selected', 'true');
});
