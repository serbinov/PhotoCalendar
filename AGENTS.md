# AGENTS.md

Инструкции для AI-агентов и разработчиков, работающих в этом репозитории.

## Команды

Всегда запускайте перед завершением этапа:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Быстро всё сразу: `npm run verify`. E2E отдельно: `npm run e2e` (нужен dev-сервер на :3100, Playwright поднимает сам).

Дополнительно для UI:

- `npm run e2e:a11y` — доступность (axe, WCAG 2.2 AA) всех экранов в светлой и тёмной теме.
- `npm run e2e:visual` — визуальная регрессия (1440/768/375 + тёмная тема), эталоны в `tests/e2e/__screenshots__/`; обновление только для намеренных изменений: `npm run e2e:visual:update`, затем просмотреть новые PNG.
- `npm run qa` — всё вместе. Готовый dev-сервер можно переиспользовать через `PW_BASE_URL`.
- Навыки агента: `.claude/skills/photocalendar-design` (дизайн-стандарты) и `.claude/skills/site-qa` (полная проверка).
- Сторонний навык `design-taste-frontend` (taste-skill) закреплён в `skills-lock.json`, в git не хранится; восстановить: `npx skills experimental_install`. Используется как аудит вкуса; при конфликте побеждают правила проекта (см. `photocalendar-design`).

Установка: `npm install --legacy-peer-deps` (конфликт peer deps в текущем наборе).

## Правила

1. **Сначала скелет, потом функции.** Не смешивайте модули: `core/*` не импортирует UI, `components/*` не содержит бизнес-логики печати/календаря.
2. **Не переписывайте работающее.** Расширяйте через новые функции и типы.
3. **Календарь — ровно 42 ячейки.** Любое изменение `generateCalendar` должно сохранять инварианты: `days.length === 42`, единый `dayOfWeek` (0=вс..6=сб), `isWeekend` из `dayOfWeek`, `iso` уникален. Тесты в `core/calendar/calendarEngine.test.ts` обязательны.
4. **Никаких магических чисел печати.** Вылет, safe, корешок, размеры — только из `PrintProfile` (`core/print/printProfiles.ts`). MediaBox = trim + 2×bleed.
5. **Local-first и zero-egress.** Фото и проекты не отправляются на сервер. В рантайме запрещены сетевые запросы (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`) и внешние ресурсы: шрифты, CSS, скрипты, иконки, картинки и трекеры только локальные (никаких `fonts.googleapis.com`, CDN, `placehold.co` и т.п.). Шрифты — `app/fonts/*.woff2` через `next/font/local` в `app/layout.tsx` (работает с `basePath`), лицензии — `public/licenses/`. Ассеты из `public/` подключаются через `lib/asset.ts` (`assetPath`). Единственные допустимые абсолютные URL — локальные `http://localhost` и пользовательские QR-ссылки из шаблонов/тестов. Проверка: `tests/localOnly.test.ts` (входит в `npm run test`).
6. **i18n-паритет.** Любая новая строка добавляется в `locales/ru.json` и `locales/en.json`. Проверка:
   ```bash
   node -e "const fs=require('fs');const flat=(o,p='')=>Object.entries(o).flatMap(([k,v])=>{const key=p?p+'.'+k:k;return typeof v==='object'&&v&&!Array.isArray(v)?flat(v,key):[key]});const ru=flat(JSON.parse(fs.readFileSync('locales/ru.json','utf8')));const en=flat(JSON.parse(fs.readFileSync('locales/en.json','utf8')));console.log(ru.filter(k=>!en.includes(k)),en.filter(k=>!ru.includes(k)));"
   ```
   В UI не должно появляться «сырых» ключей.
7. **Статический экспорт.** `output:'export'`, `basePath`. Нельзя использовать API routes, middleware, cookies, `@supabase/ssr`. Клиентские фичи — через `useSearchParams` внутри `<Suspense>`.
8. **SSR-безопасность.** Canvas и браузерные API (localStorage, `useSearchParams`) работают только на клиенте (`dynamic(..., { ssr:false })`). Canvas2D-код проверяет `typeof document`.
9. **React 19 + ESLint.** Не вызывайте `setState` синхронно в теле `useEffect` (правило `react-hooks/set-state-in-effect`). Для внешних источников — `useSyncExternalStore` или колбэки/`requestAnimationFrame`.
10. **Стиль.** Только типы без `any`, `import type`, 2 пробела, одинарные кавычки, `prettier` обязателен. Без комментариев, если не просили.
11. **Тесты.** Для чистой логики (`core/*`) — Vitest, граничные случаи. UI — Testing Library/Playwright. Геометрия/prepress/календарь обязательны.
12. **Секреты.** Никогда не коммитьте ключи; только `.env.example`. Сумму оплаты задаёт сервер.

## Структура модулей

- `core/calendar` — дни, сетки, год.
- `core/print` — форматы и профили.
- `core/export` — prepress, PDF, растровый рендер.
- `core/photos` + `services/localDb` — импорт и хранение.
- `core/events` — события, импорт/экспорт, раскладка подписей.
- `lib/projectFile` + `lib/projectBundle` + `lib/zip` — `.pcal` (JSON) и `.pcalz` (ZIP с фото), импорт/экспорт.
- `core/templates` — темы, шаблоны страниц, автомат. Стили календаря: один файл — один стиль в `core/templates/presets/` (как править — `presets/README.md`); `styles.ts` собирает по ним страницы, `pageParts.ts` — общие блоки листа.
- `core/photo-analysis` — анализ фото: яркость, контраст, насыщенность, резкость, доминирующие цвета.
- `core/layout` — генератор/скоринг/оптимизатор раскладок, кроп-движок, композитор страниц.
- `core/payment` — адаптер оплаты (выключен флагом).

## Дефолты продукта

Год **2027**, `weekStartsOn=1`, `locale='ru'`, ДР — свободные подписи (`display:'label'`), режим «Автомат» воспроизводим по `seed`, hi-res экспорт за флагом оплаты.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
