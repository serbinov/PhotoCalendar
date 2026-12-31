import { expect, test } from '@playwright/test';
import { VIEWPORTS, hasHorizontalOverflow, openEditorStep } from './helpers';

for (const viewport of ['tablet', 'mobile'] as const) {
  test.describe(viewport, () => {
    test.use({ viewport: VIEWPORTS[viewport] });

    test('editor page strip is not covered by the bottom bar', async ({ page }) => {
      await openEditorStep(page);
      const strip = await page
        .getByRole('navigation', { name: 'Страницы календаря' })
        .boundingBox();
      const bar = await page.getByTestId('mobile-tabbar').boundingBox();
      expect(strip).not.toBeNull();
      expect(bar).not.toBeNull();
      expect(strip!.y + strip!.height).toBeLessThanOrEqual(bar!.y);
      expect(strip!.y + strip!.height).toBeLessThanOrEqual(VIEWPORTS[viewport].height);
      expect(bar!.y + bar!.height).toBeLessThanOrEqual(VIEWPORTS[viewport].height + 1);
      await expect(page.getByRole('button', { name: 'Далее: скачать' })).toBeInViewport();
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });
}
