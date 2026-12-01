---
name: nextjs-react19
description: Next.js App Router + React 19 + TypeScript (strict) + Tailwind engineering rules for PhotoCalendar Studio — component architecture, client/server split, static export, Suspense, hooks, naming, types. Use when building pages, routes, client components, or wiring Next.js features.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/nextjs15-react19-vercelai-tailwind-cursorrules-prompt-file.mdc)
---

# Next.js + React 19 — PhotoCalendar Studio

Adapted from awesome-cursorrules Next.js 15 / React 19 / Tailwind rule.
Vercel AI SDK, shadcn/ui and Radix are **not** used here — ignore those parts. Open plan:

## Before coding

1. Request analysis — task type, frameworks, explicit and implicit requirements, project constraints (`AGENTS.md`).
2. Planning — steps, modularity, files, dependencies, tests, alternatives.
3. Implementation — patterns, performance, error/edge cases, accessibility, `npm run verify`.

## Project Constraints (override generic advice)

- Next.js 16 App Router, `output: 'export'`, `basePath`. **No** API routes, middleware, cookies, `@supabase/ssr`.
- Static export means untyped HTML for dynamic per-user data → everything user-specific is client-side.
- Query-string driven client features: `useSearchParams()` **inside `<Suspense>`**.
- Konva/canvas only client-only: `dynamic(..., { ssr: false })`; Canvas2D guards `typeof document`.
- React 19 + ESLint: never call `setState` synchronously in a `useEffect` body (`react-hooks/set-state-in-effect`); use `useSyncExternalStore` or callbacks/`requestAnimationFrame`.
- No server actions (no server). Persistence is local: `services/localDb.ts` (IndexedDB), `.pcal`/`.pcalz` files.
- Business logic lives in `core/*` with no UI imports; components contain no calendar/print logic.

## Code Style

- Concise, readable TypeScript; functional and declarative; early returns; DRY.
- Component file order: type imports, other imports, exports, subcomponents, helpers, types.
- Types only, no `any` (use `unknown` + narrowing). `import type` for types. Interfaces for public shapes.
- 2 spaces, single quotes, Prettier required. No enums — const objects/unions (e.g. `as const`).
- Named exports for components; default export only where Next.js requires it (page/layout).

## Naming

- Descriptive names with auxiliary verbs: `isLoading`, `hasError`, `canExport`.
- Event handlers prefixed `handle` (`handleClick`, `handlePhotoDrop`).
- Directories lowercase with dashes under existing structure (`core/calendar`, `components/editor`).

## React 19 / Next.js

- Prefer Server Components; add `'use client'` only at the smallest leaf that needs it (Konva canvas, IndexedDB, themes, stores).
- Wrap async/suspense-dependent UI in `<Suspense>` with skeleton fallbacks that respect the design system.
- `next/image` needs care with static export + `basePath` — use project helpers (`lib/asset.ts`, `components/marketing/AssetImage.tsx`) rather than raw absolute paths.
- Keep route files thin: compose from `components/*`; domain logic in `core/*`, feature state in `stores/*`.
- Optimise for Web Vitals: avoid layout shift on canvas/grids, lazy-load heavy editor code.
- Error boundaries for editor/preview surfaces; graceful fallback when WebGL/canvas unavailable.
- Accessibility: semantic HTML, labels, focus management inside the editor toolbars.

## Anti-patterns

- `window`/`document` at module top level or during render.
- Importing `core/*` into server components that then ship heavy code to every page.
- Fetching or network calls in the editor (local-first requirement).
- New dependencies without a concrete need.
