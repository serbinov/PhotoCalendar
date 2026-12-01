---
name: web-design
description: Design discipline for building a quiet, high-trust, beautiful product UI and marketing pages in this project (Toss-style design system adapted to Tailwind v4, CSS variables, light/dark themes, RU/EN). Covers typography scale, spacing tokens, restrained color, grayscale hierarchy, cards, metrics, dark mode, accessibility, real image assets, alt text and responsive behavior. Use when creating or restyling landing pages, editor panels, galleries, settings screens, or any user-facing UI.
source: https://github.com/PatrickJS/awesome-cursorrules (rules/toss-style-design-system.mdc, rules/landing-page-image-quality-cursorrules-prompt-file.mdc)
---

# Web Design (Toss-Style) — PhotoCalendar Studio

Adapted from awesome-cursorrules Toss-Style Design System + Landing Page Image Quality.
Applies to `components/**`, `app/**`, `locales/**`, CSS/Tailwind config.

## Project Constraints (override generic advice)

- Tailwind CSS v4 + CSS variables in `app/globals.css`; themes via `lib/theme.ts`, no FOUC.
- Every visible string goes to `locales/ru.json` AND `locales/en.json` (i18n parity, see `AGENTS.md`). No raw keys, no hardcoded RU or EN in JSX.
- `core/*` must not contain presentation; design changes stay in `components/*`.
- Static export: no server-only styling tricks, no runtime theme CSS injection.
- Prefer existing `components/ui/*` primitives; extend them instead of one-off styles.

## Design Direction

- Quiet, high-trust product UI: clear hierarchy, generous spacing, minimal ornament.
- One primary accent; structure comes from grayscale.
- No decorative gradients, no competing accents, no dramatic shadows.
- Optimise for readability and fast scanning. The photos are the hero, the chrome is neutral.

## Typography

- Strict scale with roles: page title, section title, body, supporting text, metadata.
- Prefer font weight and muted color over huge size jumps.
- Never pure black text — use dark grayscale foreground variables.
- Comfortable line height for body, tighter for labels and metrics.
- Metrics: number dominant, unit smaller yet legible.

## Layout and Rhythm

- Spacing only from tokens (Tailwind scale); no arbitrary `mt-[13px]`.
- Group related content; separate unrelated blocks with whitespace, not extra borders.
- Section rhythm: summary → details → action → supporting context.
- Predictable alignment of fields, values, and controls.
- Avoid nested cards and border-on-border stacks.

## Cards and Surfaces

- Cards only for grouped content that needs a surface.
- Consistent restrained radius; either subtle shadow OR subtle border, not both heavily.
- Low shadow opacity; never bury key controls on low-contrast decoration.

## Color

- Accent for primary actions, selected state, links, brand moments only.
- Semantic colours for status only (success/warning/error/info).
- Disabled and secondary states in grayscale.
- Status never by colour alone (icon/text too).
- Check contrast in both light and dark themes; use theme variables, not hardcoded hex in components.

## Dark Mode

- Rebuild the grayscale ramp for dark mode; do not invert.
- Soften bright accent on dark backgrounds.
- Keep surface/border/foreground layers distinct — tested on calendar grid, event lists, editor sidebars.

## Accessibility

- WCAG AA contrast for text and controls; visible focus rings.
- Touch targets large enough; semantic HTML + labels before ARIA.
- Respect `prefers-reduced-motion`; no gratuitous animation.
- Konva/canvas editors: keyboard paths where feasible, `aria-label` on interactive nodes, do not rely on colour alone for selection.

## Common Mistakes

- One-off spacing values.
- Multiple unrelated accents.
- Card for every fragment of content.
- Giant hero typography inside dense product screens (editor, print settings).
- Hardcoded colours bypassing theme variables.

## Images and Assets (landing + galleries)

- No `placehold.co`, `via.placeholder.com`, `dummyimage.com`, `picsum.photos`, random or hotlinked URLs.
- Use committed project assets under `public/`, real product screenshots, or user-approved generated assets. Check licence before third-party images.
- Images must represent actual content (layout previews, monthly spreads), not vague atmosphere.
- Fixed aspect ratios for repeated cards/grid items; explicit `width`/`height` or `aspect-ratio` to avoid CLS.
- Specific `alt` text per locale for informative images; empty `alt` for decorative.
- Never put essential text only inside an image.
- Verify paths resolve in the built `out/` export; check loading/error/empty states show no broken icons.
- Check responsive behaviour at mobile and desktop widths; Run `npm run verify` after UI changes.
