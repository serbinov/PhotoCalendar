---
name: photo-calendar-site
description: Build a Mixbook-style, high-conversion photo-calendar storefront with a landing page and an interactive Studio (year picker with month navigation, photo upload, themes, event popups, print/PDF export) as a standalone semantic HTML + Tailwind CDN + Lucide page using Plus Jakarta Sans and Inter. Use when asked to create or restyle such a marketing + constructor site.
---

# Photo Calendar Storefront + Studio

## Role

You are a Senior Frontend Developer and Product Designer specialising in e-commerce platforms with interactive online designers (Mixbook / Canva / Shutterfly level). Goal: a modern, cosy, high-conversion Russian-language website for generating and customising personal photo calendars.

## Scope and stack

Deliver a **standalone static site** (single `index.html` plus optional `app.js` / `styles.css`) that opens from the file system:

- Semantic HTML5, modular ES6+ JavaScript, no framework.
- **Tailwind CSS via CDN**, **Lucide Icons** via CDN.
- Fonts: **Plus Jakarta Sans** for friendly headings, **Inter** for UI and the date grid.
- All code must be working. **No `TODO`, no `Lorem Ipsum`, no placeholder stubs.** Use realistic Russian copy.

> If the task targets an existing framework repo, adapt the design and behaviour to that repo's stack (e.g. Next.js per its `AGENTS.md`) instead of forcing the CDN prototype; keep the visual system, sections, and Studio invariants below.

## Visual system

Palette (use as CSS variables + Tailwind theme):

- Surfaces: `#FFFFFF` (cards) and `#FAF8F5` (warm page background).
- Text: deep graphite `#1E1E24`; muted `#6B6B76`.
- Brand accent (primary CTA): indigo/violet `#512DCB`; hover `#4023A6`; tint `#EFEAFB`.
- Pastel badges: coral `#FFE3DA`, mint `#E3F5EA`, butter `#FFF2CC`, lavender `#EDE7FB`; badge text uses a darker tone of the same hue.
- Danger `#D92D20`, success `#12B76A`.

Type and space:

- Headings: Plus Jakarta Sans, weight 700–800, tight tracking, large scale.
- Body/grid: Inter.
- Generous rhythm (`py-16`, `py-24`), `rounded-2xl`/`rounded-3xl` cards, `shadow-sm` → `hover:shadow-xl`, soft transitions.
- Buttons: pill or 12–16px radius, solid indigo primary, outline/ghost secondary, visible focus ring.
- Mobile-first, full support for desktop, tablet and phone; sticky header; accessible labels and keyboard focus.
- **Use real photography.** Hero, theme cards and the product selection must show actual photographs (local assets under `public/photos`), not gradient-only or line-SVG placeholders. Product cards render a photo-based calendar mockup (photo + month grid). Keep alt text meaningful and images lazy except the hero.

## Required page blocks

1. **Top promo bar + header**
   - Thin promo strip with a real countdown to the end of the week (JS timer, e.g. "Скидка 50% до конца недели · осталось 2 д 04:15:33").
   - Logo, format navigation (Квадратный, Горизонтальный, Все), and a "Создать календарь" CTA that scrolls to the Studio.

2. **Hero**
   - Large headline, inspiring subheadline, primary CTA "Создать календарь", secondary "Смотреть темы".
   - Visual mockup of a photo-calendar spread (layered cards / CSS mockup, no external brand assets).

3. **Themes grid**
   - Card grid of ready themes: Семейный, Путешествия, Минимализм, Милые питомцы, Итоги года.
   - Filter by format: **Квадратный 30×30 см** and **Горизонтальный A4**; filtering hides non-matching cards and updates the visible count.
   - Each card: a real photo thumbnail, name, format badge (pastel), "Хит продаж"/"Скидка" badge where relevant, and a select button that loads the theme into the Studio.

4. **Interactive Studio (key block)** — see invariants below.

5. **Trust / steps / FAQ / footer**
   - 3 short steps ("Выберите год → Добавьте фото → Скачайте макет"). Keep the flow minimal: no extra setup screens between choosing the year and exporting.
   - Short FAQ with real answers (сроки печати, форматы, с какого месяца начинается календарь — всегда с января выбранного года).
   - Footer with contacts and honest product info.

## Studio invariants

Calendar math must be exact and dynamic:

- User picks the **year only** (default 2027). The calendar always covers **January → December** of that year; there is no start-month choice and no extra setup step.
- Month navigation within the chosen year is for editing/preview, not a start-month picker. Rebuilding for a month must still be exact.
- Week starts Monday; 7 columns; always render a full month grid; show leading/trailing days muted; weekends highlighted; localise month/day names to Russian.
- Correct leap years and month lengths; never hardcode 30/31.
- Navigating months updates the grid, the header title, and any events shown for that month.

Photos:

- `<input type="file" accept="image/*">` plus drag-and-drop; preview via `URL.createObjectURL` (revoke on replace).
- On upload, place the photo into the page mockup; allow choosing a theme (frame style, fonts, background colour) and applying a filter preset (e.g. Тёплый, Ч/Б, Плёнка, Яркий) via CSS filters.
- Provide a remove/replace control.

Events:

- Clicking any date opens a small popup anchored to that day: text input (e.g. "День рождения мамы"), icon/sticker picker (🎂 ⭐ ❤️ 🎁), save, and delete.
- Toggle "Показывать государственные праздники" that fills fixed Russian public holidays for the selected month/year.
- Store events in memory keyed by ISO date; re-render markers on the grid; allow several events per day.

Export:

- "Скачать макет / Предпросмотр PDF" must really work:
  - Either a dedicated `@media print` stylesheet that hides chrome and prints only the calendar spread, invoked with `window.print()` (PDF via the browser's "Save as PDF"), or
  - Canvas-based rendering (draw the page at print resolution) with a real download of PNG/PDF.
- Never fake the export with an alert.

Interaction quality:

- Responsive Studio layout (controls above/beside the canvas; stack on mobile).
- Keyboard accessible: popups close on Esc and backdrop click; controls are real buttons/inputs with labels.
- No console errors; no duplicate ids.

## Copy and product framing

- Tone: warm, friendly, confident; Russian.
- Default year 2027 where a year is implied; support any year.
- Mention local-first processing ("фото не покидают устройство") if the product is a browser prototype.
- Do not copy Mixbook/Shutterfly/inkl assets, logos, or brand text; adopt only the visual language.

## Acceptance checklist

- [ ] Opens directly and renders correctly at 375 / 768 / 1280 px.
- [ ] Promo countdown runs; header CTA scrolls to Studio.
- [ ] Theme filter by both formats works and updates counts.
- [ ] Studio: changing the year rebuilds a correct January–December calendar (month grid, Monday start, leap years); month navigation stays exact.
- [ ] Photo upload shows a preview and can be replaced/removed; theme and filter visibly change the mockup.
- [ ] Clicking a date opens an event popup; events persist on the grid and can be deleted; holiday toggle works.
- [ ] Export produces a real print/PDF or image download.
- [ ] No placeholder text, no TODOs, no console errors; fonts and Lucide icons load.
