---
name: vitest-testing
description: Unit testing with Vitest for PhotoCalendar Studio — pure logic in core/*, the 42-cell calendar engine invariants, prepress geometry, event layout, project migrations, stores. Covers mocking, fixtures, edge cases and the mandatory commands. Use when writing or fixing *.test.ts files.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/vitest-unit-testing-cursorrules-prompt-file.mdc)
---

# Vitest Testing — PhotoCalendar Studio

Adapted from awesome-cursorrules Vitest rule. Config: `config/vitest.config.ts`, setup `tests/setup.ts`, jsdom environment.

## Scope

- Unit tests colocated with source: `core/**/<name>.test.ts`, `services/localDb.test.ts`.
- UI behaviour with Testing Library; end-to-end in `tests/e2e` with Playwright (separate skill).
- Mandatory invariants (see `AGENTS.md`): `generateCalendar` → `days.length === 42`, single `dayOfWeek` (0=Sun..6=Sat), `isWeekend` derived from `dayOfWeek`, unique `iso`. Geometry, prepress, calendar, event layout must have tests.
- Pure functions first — no React render needed for `core/*`.

## Best Practices

1. Critical logic over trivia: business rules and utilities.
2. Mock external boundaries **before** imports with `vi.mock` (IndexedDB via `idb`, workers, `qrcode`, `pdf-lib`, canvas APIs).
3. Cover valid input, invalid input, and boundary cases (leap year, `weekStartsOn` 0 vs 1, month transitions, year 2027 default, leap DST dates, events on the same day, CSV/ICS malformed rows).
4. Deterministic: fixed seed for "Автомат" auto-compose; fixed dates; no real timers.
5. Descriptive names stating expected behaviour; group with `describe` per function.
6. Keep suites focused — split large files instead of hundreds of shallow assertions.
7. Assert invariants explicitly (counts, uniqueness, sorting) not just snapshots.
8. Two locales: assert i18n-independent core output (ids/keys), not translated strings.

## Conventions of this repo

- `import { describe, it, expect, beforeEach, vi } from 'vitest'`.
- `beforeEach(() => vi.clearAllMocks())`.
- Fixtures built by small factory helpers typed from `types/*`, not `any`.
- `no any` and `import type` also apply in tests; `strict` TS is on.
- Do not modify source to satisfy a test without checking the domain rule first.

## Verification

```bash
npm run test          # vitest run
npm run typecheck
npm run verify
```
