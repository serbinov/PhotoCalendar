---
name: anti-overengineering
description: Keep changes in PhotoCalendar Studio scoped, simple and tied to the user's request — no unrequested refactors, no speculative abstractions, no new dependencies, no rewriting working modules. Use as a gate before delivering any code change.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/anti-overengineering.mdc)
---

# Anti-Over-Engineering

Only change what was asked. Simplest solution first. When unsure, ask.

- Do not modify unrequested code or files.
- Do not add abstractions without a concrete, present need.
- Do not import unnecessary dependencies (peer-deps conflicts already exist — `--legacy-peer-deps`).
- Do not rewrite whole files for small changes; use targeted edits.
- Do not add error handling for impossible scenarios or defensive code for internal invariants.
- Do not "fix" working modules: extend via new functions and types (see `AGENTS.md` rules 1–2).
- Prefer existing project patterns: `core/*` pure logic, `components/ui/*` primitives, `lib/*` helpers, `stores/*` state.

## Before delivery

1. Verify you changed only what was requested.
2. Check for a simpler approach that reuses existing helpers.
3. Confirm no unrequested files were touched (`git status`, `git diff`).
4. Run `npm run verify` (lint, typecheck, unit tests, build).
