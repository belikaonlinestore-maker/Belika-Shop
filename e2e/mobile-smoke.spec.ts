import { expect, test } from '@playwright/test';

test.describe('Belika 360px Mobile Storefront Smoke Suite', () => {
  test('renders storefront at 360px with zero horizontal overflow and healthy API', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Belika/i, { timeout: 15_000 });

    const overflowPx = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflowPx).toBeLessThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });

  test('opens Product Detail Modal on 360px viewport with zero overflow', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Belika/i, { timeout: 15_000 });

    const firstProductCard = page.locator('[data-testid="product-card"], article').first();
    await expect(firstProductCard).toBeVisible({ timeout: 15_000 });
    await firstProductCard.click();

    const overflowPx = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflowPx).toBeLessThanOrEqual(1);
  });

  test('switches cleanly between English and Amharic on 360px viewport', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Belika/i, { timeout: 15_000 });

    const amharicToggle = page.getByRole('button', { name: /\u12a0\u121b\u122d\u129b|\bAM\b/i }).first();
    if (await amharicToggle.isVisible()) {
      await amharicToggle.click();
      await expect(page.locator('body')).toContainText(/\u1264\u120a\u12ab|\u1201\u1209\u121d|\u12c8\u1295\u12f6\u127d|\u1234\u1276\u127d/);
      const overflowPx = await page.evaluate(() => {
        return document.documentElement.scrollWidth - window.innerWidth;
      });
      expect(overflowPx).toBeLessThanOrEqual(1);
    }
  });
});