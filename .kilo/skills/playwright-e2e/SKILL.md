---
name: playwright-e2e
description: Playwright end-to-end testing for PhotoCalendar Studio — critical user flows (landing, year picker, photo import, calendar grid, events, export), semantic selectors, auto-waiting, local-first isolation without network, dev server on :3100. Use when writing or fixing tests/e2e/*.spec.ts.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/playwright-e2e-testing-cursorrules-prompt-file.mdc)
---

# Playwright E2E — PhotoCalendar Studio

Adapted from awesome-cursorrules Playwright rule. Config: `config/playwright.config.ts` (`testDir: ./tests/e2e`, baseURL `http://localhost:3100`, Chromium, `webServer: next dev -p 3100`).

## Focus: critical user flows

1. Landing → new project → editor opens with a 42-cell month grid.
2. Year/month navigation keeps grid invariants (cell count, weekday headers) and changes month title.
3. Photo import from a fixture file (via `filechooser`/`setInputFiles`) appears in the photo panel and on canvas.
4. Event quick-add and CSV/ICS bulk import render labels on the correct day.
5. Export: prepress/PDF button produces a download without console errors.

## Best Practices

- Descriptive test names stating behaviour; group with `test.describe`.
- Setup in `test.beforeEach`; start from a clean state (`page.goto('/')` then reset IndexedDB via `page.evaluate` when a test adds projects/photos).
- Prefer `getByRole`, `getByLabel`, `getByText` and stable `data-testid`; avoid CSS/XPath and positional nth selectors.
- No explicit sleeps — rely on Playwright auto-waiting and web-first assertions (`toBeVisible`, `toHaveText`, `toHaveCount`).
- App is local-first: there are **no** API calls to mock. Instead block/observe unexpected network requests and assert none to external hosts; stub `page.route` only if a third-party asset is unavoidable.
- Validate both happy and empty/error paths (empty project, unsupported file, zero photos before export).
- Keep files at 3–5 focused tests; split by flow.
- Do not assert on visual styling; assert structure and text. Screenshot baselines are out of scope.
- Locale: default `ru`; use stable ids/testids rather than translated strings, or assert the localized text explicitly per locale.
- Canvas (Konva): assert via accessible DOM (layers list, property panel) and canvas snapshot only when unavoidable.

## Commands

```bash
npm run e2e            # Playwright (starts dev server on :3100)
npm run verify         # lint + typecheck + unit + build before delivery
```
