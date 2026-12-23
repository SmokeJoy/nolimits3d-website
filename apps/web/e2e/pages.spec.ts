import { expect, test } from '@playwright/test';
import axe from 'axe-core';

import { allPublicRoutes } from './support/routes';

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 360, height: 740 },
]) {
  test.describe(`${String(viewport.width)}px`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } });

    for (const route of allPublicRoutes()) {
      test(`${route} fits the screen and passes axe, contrast included`, async ({ page }) => {
        await page.goto(route, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);

        await page.evaluate(axe.source);
        const violations = await page.evaluate(async () => {
          const results = await (window as unknown as { axe: typeof axe }).axe.run();
          return results.violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map((node) => node.target.join(' ')),
          }));
        });
        expect(violations).toEqual([]);
      });
    }
  });
}

test('pages are readable without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/blog/materiali-stampa-3d');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/materiale/u);
  await expect(page.getByRole('article')).toContainText('PETG');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://nolimits3d.store/blog/materiali-stampa-3d',
  );
  await context.close();
});

test('an old address reaches its new page', async ({ page }) => {
  await page.goto('/galleria');
  await expect(page).toHaveURL(/\/realizzazioni$/u);
});

test('the phone menu opens, navigates and closes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const menu = page.getByRole('navigation', { name: 'Navigazione principale' });
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('link', { name: 'Servizi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Da dove partiamo?');
  await expect(menu).toBeHidden();
});
