---
name: zustand-state
description: React + TypeScript state management with Zustand and Immer for PhotoCalendar Studio — store ownership, slices, selectors with useShallow, immutable nested updates, persist/migrate, async statuses, SSR hydration guard, undo/redo testing. Use when editing stores/editorStore.ts, stores/eventStore.ts, stores/uiStore.ts or adding shared state.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/react-zustand-cursorrules-prompt-file.mdc)
---

# Zustand State — PhotoCalendar Studio

Adapted from awesome-cursorrules React + Zustand rule.

## State Ownership

- Ephemeral UI state stays local (`useState`/`useReducer`) in the nearest component.
- URL state for shareable filters/tabs/search — via `useSearchParams` inside `<Suspense>`.
- Zustand only for state genuinely shared across unrelated components (`editorStore`, `eventStore`, `uiStore`).
- No server state exists here: persistence is IndexedDB (`services/localDb.ts`) and project files; do **not** duplicate DB contents into a store except the active editing draft.
- Keep large binary blobs (photo bitmaps, data URLs) out of store state — store ids/refs, read URLs through hooks (`components/editor/useImageUrl.ts`).

## Store Design

- Each store = state + named actions; no anonymous setters exposed to components.
- Small, domain-focused stores; split into typed slices when a store grows past one concern.
- Derived values as selectors or pure helpers; cache only when measurably needed.
- State serializable by default: no DOM nodes, promises, sockets, timers, Konva nodes.
- Undo/redo via Immer patches (`core/editor/history.ts`); keep history outside the persisted slice.

## Component Usage

- Subscribe to the smallest slice: `useStore((s) => s.value)`.
- Never call a store hook without a selector unless the component needs everything.
- Group multiple values with `useShallow`.
- Selectors must be pure and cheap; memoize expensive derivations.

```tsx
import { useShallow } from 'zustand/react/shallow';
import { useEditorStore } from '@/stores/editorStore';

export function LayerPanel() {
  const { layers, selectedId } = useEditorStore(
    useShallow((s) => ({ layers: s.layers, selectedId: s.selectedId })),
  );
  return null;
}
```

## TypeScript

- Explicit state and action interfaces; export state types for tests.
- No `any`; `unknown` + narrowing for imported project files/CSV/ICS.
- Discriminated unions for editor modes/status instead of loose booleans.

## Updates and Middleware

- Functional `set((state) => next)` when next value depends on current state.
- Nested immutable updates via Immer middleware only where it materially simplifies.
- `persist` only for prefs that must survive reload, with `partialize`, `version`, `migrate`.
- Never persist secrets or tokens; project data goes through `core/projects` files, not browser storage blobs.
- `subscribeWithSelector` for non-React subscribers; `devtools` in development with named actions.

## Async

- Async actions only for client workflows (photo import, PDF export, IndexedDB reads).
- Explicit statuses: `idle | pending | success | error`; reset errors deliberately on retry.
- Long CPU work belongs in workers (`core/photos/imageWorker.ts`), not in store actions.

## SSR

- Do not touch browser-only stores in server components.
- Hydration guards for persisted values (theme, UI prefs); no `window`/`localStorage` at module scope.
- Follow rule 9 in `AGENTS.md`: no synchronous `setState` in `useEffect`; use `useSyncExternalStore`.

## Testing

- Test actions directly without rendering; reset stores to initial state between tests.
- Assert selectors/helpers separately; test undo/redo patch application with Vitest.

## Anti-patterns

- One global store for the whole app.
- Form input state in Zustand unless several distant components edit the same draft.
- Direct mutation without Immer.
- Zustand as an event bus.
- Redux-style action constants/dispatch wrappers.
