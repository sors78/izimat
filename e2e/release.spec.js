import { test, expect } from '@playwright/test';

test('spatial vector and plane tools return computed results', async ({ page }) => {
  await page.goto('./#spatial');
  await expect(page.locator('#spatial-vectors')).toBeVisible();
  await page.locator('#spatial-vectors button[type="submit"]').click();
  await expect(page.locator('#spatial-result-vectors strong')).toContainText('|a|');
  await page.locator('#spatial-plane-mode').selectOption('directions');
  await page.locator('#spatial-plane-build button[type="submit"]').click();
  await expect(page.locator('#spatial-result-plane-build strong')).toContainText('Уравнение');
  await page.locator('#spatial-three-planes button[type="submit"]').click();
  await expect(page.locator('#spatial-result-three-planes strong')).toContainText('Единственное решение');
});

test('construction history, project persistence and PNG/PDF exports work from the UI', async ({ page }) => {
  await page.goto('./#stereometry');
  await expect(page.locator('#stereo-solid')).toBeVisible();

  await page.locator('[data-stereo-tab="construction"]').click();
  await page.locator('#construction-point').click();
  await page.locator('#construction-x').fill('2');
  await page.locator('#construction-point').click();
  await page.locator('#construction-b').selectOption('2');
  await page.locator('#construction-segment').click();
  await expect(page.locator('#construction-list')).toContainText('segment');
  await page.locator('#construction-undo').click();
  await expect(page.locator('#construction-list')).not.toContainText('segment');
  await page.locator('#construction-redo').click();
  await expect(page.locator('#construction-list')).toContainText('segment');

  page.once('dialog', dialog => dialog.accept('IZIMAT QA project'));
  await page.locator('#stereo-save').click();
  await expect(page.locator('#stereo-status')).toContainText('Проект сохранён');
  const savedProject = page.getByRole('button', { name: 'Открыть проект IZIMAT QA project' });
  await expect(savedProject).toBeVisible();
  await savedProject.click();
  await expect(page.locator('#stereo-status')).toContainText('Проект открыт');

  const pngDownload = page.waitForEvent('download');
  await page.locator('#stereo-export-png').click();
  expect((await pngDownload).suggestedFilename()).toMatch(/\.png$/);
  await expect(page.locator('#stereo-status')).toContainText('PNG сцены экспортирован');

  const pdfDownload = page.waitForEvent('download');
  await page.locator('#stereo-export-pdf').click();
  expect((await pdfDownload).suggestedFilename()).toMatch(/\.pdf$/);
  await expect(page.locator('#stereo-status')).toContainText('PDF-отчёт сформирован');
});

test('installed PWA shell opens again while the browser is offline', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are unavailable');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Service worker did not control the page')), 15000);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timeout);
          resolve();
        }, { once: true });
      });
    }
  });
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#view-calc')).toBeVisible();
    await expect(page.locator('#expression')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
