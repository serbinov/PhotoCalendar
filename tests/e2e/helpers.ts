import { expect, type Page } from '@playwright/test';

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 375, height: 812 },
} as const;

export type ViewportName = keyof typeof VIEWPORTS;

export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('main .animate-spin')).every((spinner) => {
        const box = spinner.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return !hit || !spinner.parentElement?.contains(hit);
      }),
    undefined,
    { timeout: 25_000 },
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    const images = Array.from(document.images);
    for (const image of images) image.loading = 'eager';
    await Promise.all(
      images.map((image) =>
        image.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              image.addEventListener('load', () => resolve(), { once: true });
              image.addEventListener('error', () => resolve(), { once: true });
            }),
      ),
    );
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
  });
}

export async function openFormatStep(page: Page): Promise<void> {
  await page.goto('/gallery/?format=flip-a4-portrait-wall');
  await expect(page.getByTestId('format-category-flip')).toBeVisible();
}

export async function openEditorStep(page: Page): Promise<void> {
  await openFormatStep(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await expect(page.getByTestId('to-download')).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
}

export async function openDownloadStep(page: Page): Promise<void> {
  await openEditorStep(page);
  await page.getByTestId('to-download').click();
  await expect(page.getByTestId('download-offers')).toBeVisible();
}

export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
}
