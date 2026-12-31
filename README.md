# PhotoCalendar Studio

Веб-приложение для сборки персональных годовых фотокалендарей: пошаговый конструктор, автоматическая компоновка, календарная логика, дни рождения и экспорт в печатный PDF. Работает **local-first**: фотографии и проекты не покидают устройство пользователя.

Целевой год по умолчанию — **2027**, языки — **RU/EN**, первый день недели — понедельник.

## Стек

- **Next.js 16** (App Router) + **React 19** + **TypeScript** (strict) — статический экспорт для GitHub Pages.
- **Tailwind CSS v4** + CSS-переменные для светлой/тёмной темы без FOUC.
- **zustand** — состояние конструктора; демо-фото в `public/photos` — WebP (2,5 МБ вместо 6,7 МБ JPEG).
- Шрифты: Raleway, Spline Sans Mono, Nunito, Noto Emoji, Lora, Montserrat, Playfair Display, Rubik и Caveat (все OFL 1.1) в `app/fonts/` через `next/font/local`; эмодзи на Canvas (плашки, декор, заглушки) всегда берутся из `PCS Emoji`, поэтому PDF не зависит от системы.
- **exifr** — метаданные, **pdf-lib** — PDF, **qrcode** — реальные QR; IndexedDB и форматирование дат — нативные API браузера.
- **Vitest** (unit) + **Playwright** (e2e).

## Команды

Быстрый запуск на Windows: двойной клик по `start.bat` (или `start.bat preview` / `build` / `test` / `verify`). Скрипт сам проверит Node, при необходимости поставит зависимости и откроет браузер.

```bash
npm install            # при конфликте peer deps: npm install --legacy-peer-deps
npm run dev            # http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm run test           # Vitest (unit)
npm run e2e            # Playwright
npm run build          # статический экспорт в ./out
npm run verify         # lint + typecheck + test + build
npx serve out          # предпросмотр собранной статики
```

## Что реализовано

| Блок                                                                                                                                                          | Статус        | Ключевые файлы                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------- |
| Каркас, темы, i18n RU/EN, лендинг                                                                                                                             | ✅            | `app/`, `components/ui/`, `lib/`, `locales/`                                      |
| Calendar Engine — фиксированные 42 ячейки, isToday, weekStartsOn                                                                                              | ✅            | `core/calendar/calendarEngine.ts`                                                 |
| Сетка месяца и годовой плакат 4×3                                                                                                                             | ✅            | `components/marketing/PhotoCalendarMockup.tsx`, `core/calendar/calendarLayout.ts` |
| Профили печати (15 вариантов, пирамидка, перекидной, плакат)                                                                                                  | ✅            | `core/print/printProfiles.ts`                                                     |
| Prepress: вылеты, safe/binding, метки реза, TrimBox, PDF                                                                                                      | ✅            | `core/export/prepress.ts`, `buildPdf.ts`                                          |
| Растровый рендер страниц (Canvas2D, 300/96 dpi, лимит мегапикселей)                                                                                           | ✅            | `core/export/renderPages.ts`, `exportDocument.ts`                                 |
| Фото-пайплайн: импорт, EXIF, даунскейл, превью, DPI-предупреждения                                                                                            | ✅            | `core/photos/`, `services/localDb.ts`                                             |
| Шаблоны, авто-компоновка «Автомат» (seed)                                                                                                                     | ✅            | `core/templates/`                                                                 |
| Единый конструктор: тип и размер → стиль → 12 фото + обложка (или одно большое на постере) → предпросмотр → PDF; живые превью страниц, дни рождения и надписи | ✅            | `components/create/`, `core/templates/styles.ts`                                  |
| Анализ фото и кроп по фокусу                                                                                                                                  | ✅            | `core/photo-analysis/`, `core/layout/cropEngine.ts`                               |
| Шаблон «КРАСОЧНО»: обложка, месячная страница, постер 4×3 с рисунком на месяц, кистевые плашки, реальные QR                                                   | ✅            | `core/templates/krasochno.ts`, `core/qr/`                                         |
| Дни рождения: движок событий и авто-раскладка подписей (ввод — на шаге 4 конструктора)                                                                        | ✅            | `core/events/`                                                                    |
| Оплата: адаптер + Mock, флаг выключен                                                                                                                         | ✅ (заглушка) | `core/payment/`                                                                   |

## Архитектура

```
app/            маршруты (/, /gallery, /projects, /account)
components/     UI: create, marketing, projects, landing, ui, account
core/           логика без UI: calendar, print, templates, editor, photos, events, export, payment
stores/         zustand: uiStore
services/       localDb (IndexedDB)
lib/            i18n, theme, flags, units, dateFormat, utils
types/          доменные типы
locales/        ru.json, en.json
config/         eslint, vitest, playwright
```

### Ключевые инварианты

- **Календарь всегда 42 ячейки** (6×7); `dayOfWeek` — реальный день недели, `isWeekend` выводится из него; пустые ячейки несут реальную дату соседнего месяца.
- **Все числа печати — из `PrintProfile`** (вылет, safe, корешок, +30 мм заднего листа). Медиабокс = trim + 2×bleed; никаких литералов `424×301`.
- **Local-first**: фото в IndexedDB, проекты автосохраняются локально в браузере (в том числе выбранный стиль `meta.styleId`, дни рождения и надписи).
- **Статический экспорт и zero-egress**: нет API routes/middleware, нет сетевых запросов и внешних ресурсов (шрифты/CDN/трекеры).

## Шаблон «КРАСОЧНО»

Воспроизводит макеты арт-студии:

- **обложка** — рисунок во всю страницу + кистевая плашка с годом;
- **месячная страница** — рисунок сверху, кистевая плашка месяца, крупные числа без рамок, линейка под днями недели, выходные красным;
- **годовой постер** — заголовок, сетка 4×3 (рисунок + месяц + сетка на каждый месяц), футер с логотипом и тремя настоящими QR.

Построитель шаблона остаётся в коде (`core/templates/krasochno.ts`) и используется авто-компоновкой; отдельного входа по URL больше нет — сборка идёт через конструктор `/gallery/`.

## Переменные окружения

См. `.env.example`:

```
NEXT_PUBLIC_BASE_PATH=            # basePath для GitHub Pages (/<repo>)
NEXT_PUBLIC_PAYMENTS_ENABLED=false
```

## Zero-egress

Веб-приложение не делает сетевых запросов: шрифты лежат в `app/fonts/` и подключаются через `next/font/local`, ассеты — в `public/` (через `lib/asset.ts`), фото и проекты — в IndexedDB. Внешние CDN, трекеры и `fonts.googleapis.com` запрещены. Единственные абсолютные URL — локальный `http://localhost` и пользовательские QR-ссылки из шаблонов. Правило проверяется тестом `tests/localOnly.test.ts` в `npm run test`.

## Деплой

`.github/workflows/pages.yml` собирает статику с `NEXT_PUBLIC_BASE_PATH=/<repo>` и публикует `out/` на GitHub Pages. `.github/workflows/ci.yml` прогоняет lint/typecheck/test/build.

## Ограничения текущей (тестовой) версии

- Hi-res экспорт PDF доступен как **предпросмотр 96 dpi**; 300 dpi включается флагом оплаты.
- Облачной синхронизации нет — только локальный автосейв в браузере.
- CMYK/ICC и шрифты в кривые — следующий этап (pdf-lib работает с RGB).
