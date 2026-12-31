---
name: photocalendar-design
description: Design standards for PhotoCalendar Studio. Use before creating or restyling any page, section, component or visual on the site (landing, format step, editor, download, projects, account), when the user asks for a "better", "modern", "beautiful" or "professional" look, or when reviewing a screen for design quality. Covers the product's visual language, tokens, realistic calendar scenes, layout, typography, copy, and the design review checklist.
---

# PhotoCalendar design

You are the lead designer of a product that turns family photos into a printed calendar.
People must instantly understand _what they will hold in their hands_ and want to make one.
Taste over decoration: calm, warm, tactile, confident. Every screen has one clear job.

## Before you design

1. Open the screen in the browser pane at desktop (1440), tablet (768) and mobile (375) and look at it. Never design from code alone.
2. Name the one job of the screen and the one primary action. Everything else is secondary.
3. Think of 2–3 options, pick one and say why in one line (record larger decisions in `docs/editor-redesign.md`).
4. Reuse what exists: `pcs-*` classes in `app/globals.css`, `components/ui/*`, `components/marketing/*`.

## Working with design-taste-frontend (taste-skill)

The third-party skill `design-taste-frontend` is installed in `.claude/skills/` (git-ignored; restore with `npx skills experimental_install`, pinned in `skills-lock.json`). Use it as a **taste reference and an audit tool**, not as the build pipeline:

- Use its craft rules: plain specific copy, one system (one primary + one secondary button, one card style, one radius scale), equal edges, body text at 7:1, headings one size per level, 44 px tap targets, nothing collides at 320 px, images sized and loaded before they are reached, quiet hover/press feedback, no scroll-fade gimmicks.
- Audit the built site (after `npm run build`), one script at a time in the foreground:
  `node .claude/skills/design-taste-frontend/scripts/copy-lint.mjs out/index.html --kind product` and
  `node .claude/skills/design-taste-frontend/scripts/consistency.mjs out/index.html --root out --widths 1440,768,390 --profile .taste-skill/chrome-cc --page product --category "печатный фотокалендарь" --primary "Начать создание"`. Fix real findings; list the rest as deliberate.
- **This project wins on conflict.** Do not run its `gate.mjs`/`start.mjs deal`, do not copy its kit into `public/`, and ignore these rules of it: no captions under visuals (format cards show mm sizes), no tilt (calendar scenes are 3D on purpose), one section per screen, product at 80 % width, stock photo search and remote icons (local-first).

## Product rules (non-negotiable)

- **Calendars look real.** Show products as physical objects: `components/marketing/CalendarScene.tsx` / `FormatScene` (live page on a real interior photo: wall calendar with wire binding, desk tent on a table, framed poster). Never flat rectangles labelled "calendar". Use the user's real page (`PageThumb`) as the face when it exists.
- **True proportions.** Sheet ratios and relative sizes come from `PrintProfile` (`core/print`). A5 must look smaller than A4. No invented sizes.
- **Sizes only in millimetres** (`210 × 297 мм`). No cm, no inches, no pixels in user-facing text.
- **No prices in UI** — the server sets the amount. Paid items show state: «Платно», «Скоро», «Открыто».
- **Local-first**: no remote images, fonts, icons or embeds. Assets via `assetPath()`; fonts via `next/font/local`.
- **i18n**: every string in both `locales/ru.json` and `locales/en.json`. Russian is primary — design for long Russian words (no fixed widths on text, allow wrapping).

## Visual language

- **Palette** (PhotoCalendar Atelier CSS variables, light/dark in `app/globals.css`): sunlit linen paper `--bg` (`#fdfbf7` / `#161314`), white `--surface`, warm mats `--surface-2`/`--surface-3`, crisp paper border `--border` (`#dfd7ca`), umber ink `--text` (`#1e1b1c`), `--muted`, burgundy plum `--primary` (`#7a2843` / `#ffb1c3`) for the single main action, selection and section eyebrows, muted gold `--accent` (`#b58938` / `#f1bf68`) and high-contrast `--accent-ink` (`#7d5804`) only for small editorial highlights (popular badges, calendar accents). Never introduce raw hex in components; use `var(--…)`. One primary button per view.
- **Type**: Raleway (UI, `--font-sans`, local), Spline Sans Mono (`--font-mono`, local) for dimensions and numbers, Playfair Display (`PCS Playfair`, `--font-display`, local) for editorial/display headlines. Scale: display `pcs-display` (clamp 2–3.5rem, tight leading), h2 1.75–2.5rem semibold, body 1rem/1.6, small 0.875rem, captions 0.75rem. Max line length ~65ch. Numbers with `tabular-nums`.
- **Space**: 4‑px grid; sections 64–96 px apart on desktop, 40–56 on mobile; cards padding 16–24. Generous whitespace beats borders.
- **Shape & depth**: crisp print-sheet radii `--radius-sm` (4px) / `--radius` (8px) / `--radius-lg` (12px), `--radius-card` (16px) for landing showcase cards, pills for primary CTAs and filter chips. Shadows `--shadow` (rest) / `--shadow-lift` (hover/selected). Photos and products may have real-world shadows; UI chrome stays light.
- **Imagery**: calendars in a soft home setting. Ready photos go through `InteriorPhoto` (`lib/landingPhotos.ts`), which picks the Russian or English version by UI language — never show a photo with text in the other language. Demo page photos come from `public/photos`. No stock illustrations, no emoji as icons, no gradients-as-content. Icons: `lucide-react`, 16–20 px, stroke matching text.
- **Motion**: 150–250 ms ease-out for hover/press/selection; respect `prefers-reduced-motion`. No decorative looping animation.

## Layout patterns

- The editor (step 2) fits one screen: slim dark bar (name, steps, next), materials left, sheet centre with buttons on the canvas, properties right; on phones a four-item tab bar. Canvas buttons must never cover the sheet.
- Every page except the landing and the create wizard starts with the dark `PageHero`; choices use `.pcs-choice` / `.pcs-choice--on` (burgundy).
- Landing: dark hero (promise + CTA + three interior photos) → calendar type cards with alternating sides, without sizes → one closing CTA. Source: `Редизайн/Главная`.
- Wizard: steps Format → Editor → Download. The format step only offers types and sizes; styles are chosen in the editor, where the sheet is the hero and controls stay beside (desktop) or below (mobile).
- Mobile first-class: no horizontal scroll, touch targets ≥ 44 px, sticky primary action at the bottom when the screen is a task.
- Selection = burgundy ring (`--primary`) + check, never colour alone.

## Copy

Short, human, Russian first. Verbs on buttons («Начать создание», «Скачать пробный PDF»). Explain consequences, not mechanics. No exclamation marks, no CAPS LOCK, no jargon («bleed» → «вылет» with a hint).

## Anti-patterns (reject on sight)

Generic SaaS hero with abstract blobs; purple gradients everywhere; more than one accent colour per block; cards inside cards inside cards; centred long paragraphs; grey text below 4.5:1 contrast; tiny 10‑px labels; icon-only buttons without labels/tooltips; layout shift when images load; sizes in cm; prices.

## Review checklist (run before saying "done")

1. Looked at the screen in the browser at 1440 / 768 / 375 and in dark theme.
2. One clear primary action; visual hierarchy reads in 3 seconds.
3. Products look physical and proportionate; sizes in mm.
4. Contrast ≥ 4.5:1 for text, focus ring visible, keyboard reachable.
5. No horizontal overflow, no clipped Russian text, no raw i18n keys.
6. `npm run e2e:a11y` green; `npm run e2e:visual` reviewed — update baselines with `npm run e2e:visual:update` only for intended changes, and look at the new PNGs.
7. Then use the `site-qa` skill for the full test pass.
