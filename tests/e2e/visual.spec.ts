import { expect, test, type Page } from '@playwright/test';
import {
  VIEWPORTS,
  hasHorizontalOverflow,
  openDownloadStep,
  openEditorStep,
  openFormatStep,
  scrollThrough,
  settle,
  type ViewportName,
} from './helpers';

type Screen = {
  name: string;
  open: (page: Page) => Promise<void>;
  fullPage: boolean;
};

const SCREENS: Screen[] = [
  {
    name: 'landing',
    open: async (page) => {
      await page.goto('/');
      await scrollThrough(page);
    },
    fullPage: true,
  },
  { name: 'format', open: openFormatStep, fullPage: false },
  { name: 'editor', open: openEditorStep, fullPage: false },
  {
    name: 'download',
    open: async (page) => {
      await openDownloadStep(page);
      await scrollThrough(page);
      await expect(page.locator('main .animate-spin')).toHaveCount(0, { timeout: 25_000 });
    },
    fullPage: true,
  },
  {
    name: 'projects',
    open: (page) => page.goto('/projects/').then(() => undefined),
    fullPage: true,
  },
  { name: 'account', open: (page) => page.goto('/account/').then(() => undefined), fullPage: true },
];

const VIEWPORT_NAMES = Object.keys(VIEWPORTS) as ViewportName[];

for (const viewport of VIEWPORT_NAMES) {
  test.describe(`${viewport}`, () => {
    test.use({ viewport: VIEWPORTS[viewport] });

    for (const screen of SCREENS) {
      test(`${screen.name} looks right`, async ({ page }) => {
        await screen.open(page);
        await settle(page);
        expect(await hasHorizontalOverflow(page), 'page scrolls sideways').toBe(false);
        await expect(page).toHaveScreenshot(`${screen.name}-${viewport}.png`, {
          fullPage: screen.fullPage,
        });
      });
    }
  });
}

test.describe('dark theme', () => {
  test.use({ viewport: VIEWPORTS.desktop, colorScheme: 'dark' });

  for (const screen of SCREENS.filter((item) => ['landing', 'format'].includes(item.name))) {
    test(`${screen.name} looks right in dark`, async ({ page }) => {
      await screen.open(page);
      await settle(page);
      await expect(page).toHaveScreenshot(`${screen.name}-dark.png`, { fullPage: screen.fullPage });
    });
  }
});
