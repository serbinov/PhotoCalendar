---
name: site-qa
description: Full quality pass for the PhotoCalendar site — unit, functional end-to-end, accessibility and visual regression tests plus a live look in the browser. Use after changing any UI, before committing or pushing, when the user asks to "test everything", "check the site", "visual test", "QA", or when something looks broken.
---

# Site QA

Goal: prove the site works and looks right before saying so. Report real results; never claim a pass you did not see.

## Test layers

| Layer             | Command              | What it covers                                                                                                                                             |
| ----------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static + unit     | `npm run verify`     | prettier, ESLint, TypeScript, Vitest (calendar, print, layout, local-only/zero-egress), production build                                                   |
| Functional E2E    | `npm run e2e`        | `tests/e2e/smoke.spec.ts` — landing, wizard, editor, PDF/ZIP export, projects, account                                                                     |
| Accessibility     | `npm run e2e:a11y`   | `tests/e2e/a11y.spec.ts` — axe WCAG 2.2 AA, serious/critical fail, every screen, light + dark                                                              |
| Visual regression | `npm run e2e:visual` | `tests/e2e/visual.spec.ts` — screenshots of landing, format, editor, download, projects, account at 1440/768/375 + dark; also fails on horizontal overflow |
| Everything        | `npm run qa`         | verify + e2e + visual                                                                                                                                      |

Shared helpers for new specs: `tests/e2e/helpers.ts` (`VIEWPORTS`, `settle`, `openFormatStep`, `openEditorStep`, `openDownloadStep`, `hasHorizontalOverflow`).

## Running

- Playwright starts its own dev server on :3100. To reuse a running one: set `PW_BASE_URL` (PowerShell: `$env:PW_BASE_URL='http://localhost:3210'; npm run e2e`). Do not stop a dev server you did not start.
- Long runs (`npm run qa`, full `e2e`) go in the background.
- Failure artifacts: `test-results/` (screenshots, diffs), HTML report via `npm run e2e:report`.

## Visual baselines

- Stored in `tests/e2e/__screenshots__/{platform}/`. Baselines are per OS (current: `win32`); CI does not run visual tests.
- On a diff: open `test-results/**/*-diff.png` and `*-actual.png` with Read and decide: bug → fix code; intended change → `npm run e2e:visual:update`, then Read the updated PNGs and confirm they look right before committing.
- Never update baselines just to make the run green.
- The dev overlay is hidden via `tests/e2e/screenshot.css`. Add masks there for anything non-deterministic.

## Live look (always, for UI work)

Use the browser pane (`anthropic-skills:built-in-browser`) on the dev server or the deployed site (`https://serbinov.github.io/PhotoCalendar/`):

1. Desktop, then `resize_window` tablet and mobile, then dark (`colorScheme: 'dark'`); reset to `desktop` after.
2. Click through the main flow: Home → format card → Format step → Далее → editor (add text, place a photo, switch tabs) → Скачать → free PDF.
3. Check console errors (`read_console_messages onlyErrors`) and that no network requests leave the origin.
4. Judge against the `photocalendar-design` checklist.

## Adding coverage

New feature → functional test in `smoke.spec.ts` (or a new spec using `helpers.ts`); new screen → add it to `SCREENS` in both `visual.spec.ts` and `a11y.spec.ts`, then create baselines. Pure logic in `core/*` → Vitest next to the module.

## Report format

Short list: what ran, passed/failed counts, each failure with cause and fix, what was not verified.
