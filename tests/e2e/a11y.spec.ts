import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDownloadStep, openEditorStep, openFormatStep, settle } from './helpers';

const SCREENS: Array<{ name: string; open: (page: Page) => Promise<void> }> = [
  { name: 'landing', open: (page) => page.goto('/').then(() => undefined) },
  { name: 'format step', open: openFormatStep },
  { name: 'editor', open: openEditorStep },
  { name: 'download', open: openDownloadStep },
  { name: 'projects', open: (page) => page.goto('/projects/').then(() => undefined) },
  { name: 'account', open: (page) => page.goto('/account/').then(() => undefined) },
];

const BLOCKING = new Set(['serious', 'critical']);

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const screen of SCREENS) {
      test(`${screen.name} has no serious accessibility issues`, async ({ page }) => {
        await screen.open(page);
        await settle(page);
        const result = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .exclude('canvas')
          .exclude('[aria-hidden="true"]')
          .analyze();
        const blocking = result.violations
          .filter((violation) => BLOCKING.has(violation.impact ?? ''))
          .map((violation) => ({
            rule: violation.id,
            impact: violation.impact,
            help: violation.help,
            targets: violation.nodes.slice(0, 5).map((node) => node.target.join(' ')),
          }));
        expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
      });
    }
  });
}
