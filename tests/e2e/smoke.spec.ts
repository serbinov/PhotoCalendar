import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, PDFRawStream } from 'pdf-lib';

/** Minimal valid 4x3 PNG so upload tests do not depend on fixtures. */
function tinyPng(): Buffer {
  const width = 4;
  const height = 3;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x4a)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

type SavedDraft = {
  updatedAt?: string;
  pages?: Array<{
    objects?: Array<{
      kind?: string;
      text?: string;
    }>;
  }>;
};

async function latestDraftText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith('pcs.activeProject.'));
    const docs: SavedDraft[] = [];
    for (const key of keys) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) ?? '{}') as SavedDraft;
        if (parsed.pages) docs.push(parsed);
      } catch {
        /* ignore broken drafts */
      }
    }
    docs.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
    const doc = docs[0];
    if (!doc?.pages) return '';
    return doc.pages
      .flatMap((item) => item.objects ?? [])
      .filter((object) => object.kind === 'text')
      .map((object) => object.text ?? '')
      .join(' | ');
  });
}

async function pickA4(page: Page): Promise<void> {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await page.getByTestId('format-size-flip-a4-portrait-wall').click();
}

async function openEditor(page: Page): Promise<void> {
  await pickA4(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await expect(page.getByTestId('to-download')).toBeVisible();
}

async function openTab(page: Page, name: 'Фото' | 'Стили' | 'Элементы'): Promise<void> {
  await page.getByRole('tab', { name }).click();
}

async function clickBlankCanvas(page: Page): Promise<void> {
  const area = await page.getByTestId('canvas-area').boundingBox();
  expect(area).not.toBeNull();
  await page.mouse.click(area!.x + 6, area!.y + 6);
}

async function openEvents(page: Page): Promise<void> {
  await waitForCanvas(page);
  if (!(await page.getByTestId('events-panel').isVisible())) await clickBlankCanvas(page);
  await expect(page.getByTestId('events-panel')).toBeVisible();
}

function objectFrames(page: Page) {
  return page.locator('[data-block-overlay]');
}

async function openDownload(page: Page): Promise<void> {
  await page.getByTestId('to-download').click();
  await expect(
    page.getByRole('heading', { name: 'Всё готово — проверьте страницы' }),
  ).toBeVisible();
}

async function waitForCanvas(page: Page): Promise<void> {
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
}

async function selectObjectByLabel(page: Page, label: string): Promise<void> {
  await focusAndSelect(page, page.locator(`[data-object-index][aria-label*="${label}"]`).first());
}

async function selectObjectAt(page: Page, index: number): Promise<void> {
  await focusAndSelect(page, page.locator(`[data-object-index="${index}"]`));
}

async function focusAndSelect(page: Page, frame: Locator): Promise<void> {
  await expect(async () => {
    await frame.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('active-frame')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

async function savedObjectNames(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith('pcs.activeProject.'));
    const names: string[] = [];
    for (const key of keys) {
      try {
        const doc = JSON.parse(localStorage.getItem(key) ?? '{}') as {
          pages?: Array<{ objects?: Array<{ name?: string }> }>;
        };
        for (const item of doc.pages ?? []) {
          for (const node of item.objects ?? []) if (node.name) names.push(node.name);
        }
      } catch {
        /* ignore broken drafts */
      }
    }
    return names;
  });
}

test('landing renders hero and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Календарь на любой год');
  await expect(
    page
      .getByRole('navigation', { name: 'Основная навигация' })
      .getByRole('link', { name: 'Создать', exact: true }),
  ).toBeVisible();
});

test('landing shows calendar types without sizes', async ({ page }) => {
  await page.goto('/');
  for (const family of ['flip', 'desk', 'poster']) {
    await expect(page.getByTestId(`landing-category-${family}`)).toBeVisible();
  }
  await expect(page.getByRole('main')).not.toContainText('мм');
  await expect(page.getByTestId('landing-hero-photos').getByRole('img')).toHaveCount(3);
  await expect(page.getByRole('main').getByRole('link', { name: 'Создать календарь' })).toHaveCount(
    2,
  );
});

test('calendar photos follow the interface language', async ({ page }) => {
  const photos = () =>
    page
      .locator('main img[src*="/landing/"]')
      .evaluateAll((images) => images.map((image) => image.getAttribute('src') ?? ''));
  for (const path of ['/', '/gallery/', '/projects/', '/account/']) {
    await page.goto(path);
    await expect
      .poll(async () => (await photos()).filter((src) => /-ru-\d+\.webp$/.test(src)).length)
      .toBeGreaterThan(0);
    expect((await photos()).filter((src) => /-en-\d+\.webp$/.test(src))).toEqual([]);
    await page.getByRole('button', { name: /Язык/ }).click();
    await expect
      .poll(async () => (await photos()).filter((src) => /-en-\d+\.webp$/.test(src)).length)
      .toBeGreaterThan(0);
    expect((await photos()).filter((src) => /-ru-\d+\.webp$/.test(src))).toEqual([]);
    await page.getByRole('button', { name: /Language/ }).click();
  }
});

test('download step shows the pages as thumbnails', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  const preview = page.getByTestId('download-preview');
  await expect(preview.getByRole('listitem')).toHaveCount(14);
  await expect(preview.getByTestId('calendar-scene')).toHaveCount(0);
});

test('a size outside the list is named and can be replaced', async ({ page }) => {
  await page.goto('/gallery/?format=custom-poster-500x700');
  const other = page.getByTestId('format-other-size');
  await expect(other).toContainText('500 × 700 мм');
  await expect(page.getByTestId('format-category-poster')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('format-size-poster-a1-year').click();
  await expect(other).toHaveCount(0);
});

test('creation wizard starts with three calendar types', async ({ page }) => {
  await page.goto('/gallery/');
  await expect(page.getByRole('heading', { name: 'Создание календаря' })).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).toContain('Перекидной');
  expect(text).toContain('Настольный');
  expect(text).toContain('Постер');
});

test('format step has a default selection', async ({ page }) => {
  await page.goto('/gallery/');
  await expect(page.getByRole('button', { name: 'Далее', exact: true }).first()).toBeEnabled();
});

const PROFILES = [
  'flip-a6-portrait-wall',
  'flip-a5-portrait-wall',
  'flip-a4-portrait-wall',
  'flip-a4-landscape-wall',
  'flip-a3-portrait-wall',
  'flip-a3-landscape-wall',
  'flip-a2-portrait-wall',
  'flip-desk-115x160',
  'flip-desk-classic-210x120',
  'flip-desk-a5-210x148',
  'flip-desk-euro-210x99',
  'flip-desk-a6-148x105',
  'flip-desk-a4-210x110',
  'poster-a3-year',
  'poster-a2-year',
  'poster-a1-year',
  'poster-a0-year',
] as const;

const FORMAT_IDS: readonly string[] = [
  'flip-a2-portrait-wall',
  'flip-a3-portrait-wall',
  'flip-a4-portrait-wall',
  'flip-desk-a5-210x148',
  'flip-desk-euro-210x99',
  'flip-desk-115x160',
  'poster-a0-year',
  'poster-a1-year',
  'poster-a2-year',
];

for (const profileId of PROFILES) {
  test(`profile ${profileId} opens the editor`, async ({ page }) => {
    await page.goto(`/gallery/?format=${profileId}`);
    if (FORMAT_IDS.includes(profileId)) {
      await expect(page.getByTestId(`format-size-${profileId}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    } else {
      await expect(page.getByTestId('format-other-size')).toBeVisible();
    }
    const next = page.getByRole('button', { name: 'Далее', exact: true }).first();
    await expect(next).toBeEnabled();
    await next.click();
    await expect(page.getByRole('tab', { name: 'Фото' })).toBeVisible();
  });
}

test('page strip switches the edited page', async ({ page }) => {
  await openEditor(page);
  const strip = page.getByTestId('page-strip');
  await strip.getByRole('button', { name: /Март/ }).click();
  await expect(strip.locator('[aria-current="page"]')).toContainText('Март');
  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(strip.locator('[aria-current="page"]')).toContainText('Апрель');
});

test('photo tray places a photo on the current page', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('page-strip').getByRole('button', { name: /Март/ }).click();
  const tray = page.getByTestId('photo-tray');
  const first = tray.getByRole('button').first();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toContainText('×2');
});

test('moving the calendar changes every month at once', async ({ page }) => {
  await openEditor(page);
  const strip = page.getByTestId('page-strip');
  const geometry = page.getByTestId('object-geometry');
  const width = geometry.getByLabel('Ширина, мм');
  const openCalendar = async (month: RegExp) => {
    await strip.getByRole('button', { name: month }).click();
    await waitForCanvas(page);
    await selectObjectByLabel(page, 'Календарь');
    if (!(await width.isVisible())) await geometry.locator('summary').click();
  };
  await openCalendar(/Январь/);
  await expect(page.getByTestId('shared-placement')).toBeVisible();
  const original = await width.inputValue();
  await width.fill('120');
  await width.blur();
  await openCalendar(/Март/);
  await expect(width).toHaveValue('120');
  await page.getByTestId('object-actions').getByRole('button', { name: 'Сбросить' }).click();
  await openCalendar(/Январь/);
  await expect(width).toHaveValue(original);
});

test('year selector updates the saved calendar', async ({ page }) => {
  await openEditor(page);
  await openEvents(page);
  await page.getByRole('combobox', { name: 'Год', exact: true }).selectOption('2028');
  await openDownload(page);
  await expect.poll(() => latestDraftText(page)).toContain('2028');
  await page.getByRole('button', { name: 'К редактору' }).click();
  await page.getByRole('combobox', { name: 'Год', exact: true }).selectOption('2029');
  await expect.poll(() => latestDraftText(page)).toContain('2029');
});

test('wizard goes through format, editor and download', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Тип и размер' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Перекидной' })).toBeVisible();
  await page.getByTestId('format-size-flip-a4-portrait-wall').click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await openTab(page, 'Стили');
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await openEvents(page);
  const birthdays = page.getByTestId('events-birthdays');
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await birthdays.getByLabel('Имя').fill('Мама');
  await birthdays.getByLabel('Месяц').selectOption('2');
  await birthdays.getByLabel('День', { exact: true }).fill('8');
  await openDownload(page);
  await expect(
    page
      .getByTestId('download')
      .getByText(/14 стр\./)
      .first(),
  ).toBeVisible();
  await expect.poll(() => latestDraftText(page)).toContain('Мама');
});

test('object editor inserts a text object and edits its size', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const objects = objectFrames(page);
  const before = await objects.count();
  await openTab(page, 'Элементы');
  await page.getByTestId('add-object').getByRole('button', { name: 'Текст', exact: true }).click();
  await expect.poll(async () => objects.count()).toBeGreaterThan(before);
  await expect(page.getByTestId('active-frame')).toBeVisible();
  await expect(page.getByTestId('object-actions')).toBeVisible();
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  await expect(page.getByLabel(/Ширина/).first()).toBeVisible();
  await page
    .getByLabel(/^Размер/)
    .first()
    .fill('24');
  await expect(page.getByTestId('page-preview')).toBeVisible();
});

test('text selection on the canvas updates the color range', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await openTab(page, 'Элементы');
  await page.getByTestId('add-object').getByRole('button', { name: 'Текст', exact: true }).click();
  await page.getByRole('button', { name: 'Редактировать текст на листе' }).click();
  const editor = page.locator('[contenteditable="true"]').last();
  await expect(editor).toBeVisible();
  await editor.evaluate((element) => {
    const node = element.querySelector('span')?.firstChild ?? element.firstChild;
    if (!node) return;
    const length = Math.min(3, node.textContent?.length ?? 0);
    if (!length) return;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, length);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  await expect(page.getByText(/Выделено [0-9]/)).toBeVisible();
  await page.getByRole('button', { name: 'Применить к выделению' }).click();
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
});

test('auto design picks a style and reports it', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await page.getByRole('button', { name: 'Случайное оформление' }).click();
  await expect(page.getByText(/Оформление:/)).toBeVisible();
  await expect(page.locator('button[aria-pressed="true"]').first()).toBeVisible();
});

test('artwork style ends the wall calendar with the whole year', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  const style = page.getByRole('button', { name: /Рисунки/ }).first();
  await style.click();
  await expect(style).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Финальная страница/ })
    .click();
  await openTab(page, 'Фото');
  await expect(page.getByText(/Сюда попадают фото со страниц месяцев/)).toBeVisible();
});

test('wizard exports a valid multi-page PDF with trim boxes', async ({ page }) => {
  test.slow();
  await openEditor(page);
  await openDownload(page);
  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-pdf').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/бесплатная версия\.pdf$/);

  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const bytes = await readFile(filePath!);
  const pdf = await PDFDocument.load(bytes);
  // cover + 12 months + final page
  expect(pdf.getPageCount()).toBe(14);
  const trim = pdf.getPage(1).getTrimBox();
  expect(Math.round(trim.width)).toBe(Math.round((210 * 72) / 25.4));
  expect(Math.round(trim.height)).toBe(Math.round((297 * 72) / 25.4));
});

test('own photos replace the demo set', async ({ page }) => {
  await openEditor(page);
  await expect(page.getByText('Фото: 13', { exact: true })).toBeVisible({ timeout: 30_000 });
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('upload-all').click(),
  ]);
  await chooser.setFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: tinyPng() },
    { name: 'two.png', mimeType: 'image/png', buffer: tinyPng() },
  ]);
  await expect(page.getByText('Фото: 2')).toBeVisible({ timeout: 30_000 });
});

test('undo restores the demo photo set after uploading own photos', async ({ page }) => {
  await openEditor(page);
  await expect(page.getByText('Фото: 13', { exact: true })).toBeVisible({ timeout: 30_000 });
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('upload-all').click(),
  ]);
  await chooser.setFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: tinyPng() },
    { name: 'two.png', mimeType: 'image/png', buffer: tinyPng() },
  ]);
  await expect(page.getByText('Фото: 2')).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByTestId('canvas-toolbar').getByRole('button', { name: 'Отменить' }),
  ).toBeEnabled();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Фото: 13', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('photo editor saves a custom crop', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Фото');
  await page.getByRole('button', { name: 'Кадрировать фото' }).click();
  const dialog = page.getByRole('dialog', { name: 'Кадрирование фото' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Свой кадр')).toBeVisible();
});

test('photo filter preset persists', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Фото');
  const openButton = page.getByRole('button', { name: 'Кадрировать фото' });
  await openButton.click();
  const dialog = page.getByRole('dialog', { name: 'Кадрирование фото' });
  await expect(dialog).toBeVisible();
  const bw = dialog.getByRole('button', { name: 'Ч/Б', exact: true });
  await bw.click();
  await expect(bw).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await openButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ч/Б', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('layers and keyboard shortcuts', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const rows = objectFrames(page);
  const initial = await rows.count();
  expect(initial).toBeGreaterThan(0);
  await selectObjectByLabel(page, 'Фото');
  await expect(
    page.getByTestId('object-actions').getByRole('button', { name: 'Заменить' }),
  ).toBeVisible();
  await page.keyboard.press('Control+d');
  await expect.poll(async () => rows.count()).toBe(initial + 1);
  await page.waitForTimeout(250);
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  const before = Number(await y.inputValue());
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => Number(await y.inputValue())).toBeCloseTo(before + 1, 1);
  await page.keyboard.press('Control+d');
  await expect.poll(async () => rows.count()).toBe(initial + 2);
  await page.waitForTimeout(250);
  await page.keyboard.press('Delete');
  await expect.poll(async () => rows.count()).toBe(initial + 1);
  await page.waitForTimeout(250);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => rows.count()).toBe(initial + 2);
  await page.keyboard.press('Control+y');
  await expect.poll(async () => rows.count()).toBe(initial + 1);
  await selectObjectByLabel(page, 'Фото');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('active-frame')).toHaveCount(0);
});

test('layers toggle visibility and lock', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Фото');
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const visible = page.getByRole('checkbox', { name: 'Видимый' });
  const locked = page.getByRole('checkbox', { name: 'Закрепить' });
  await visible.uncheck();
  await expect(visible).not.toBeChecked();
  await visible.check();
  await locked.check();
  await expect(locked).toBeChecked();
  await locked.uncheck();
  await expect(locked).not.toBeChecked();
});

test('selected text frame hugs the glyphs', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Настольный/ })
    .first()
    .click();
  await page.getByTestId('format-size-flip-desk-euro-210x99').click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await openTab(page, 'Стили');
  await page
    .getByRole('button', { name: /Семейный/ })
    .first()
    .click();
  const preview = page.getByTestId('page-preview');
  await expect(preview).toBeVisible({ timeout: 45_000 });
  const pageBox = await preview.boundingBox();
  expect(pageBox).toBeTruthy();
  let yearIndex = -1;
  await expect
    .poll(async () => {
      yearIndex = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((item) => item.startsWith('pcs.activeProject.'));
        if (!key) return -1;
        const doc = JSON.parse(localStorage.getItem(key) ?? '') as {
          pages?: Array<{ objects?: Array<{ kind?: string; name?: string }> }>;
        };
        for (const item of doc.pages ?? []) {
          const index = (item.objects ?? []).findIndex(
            (node) => node.kind === 'text' && node.name === 'cover-year',
          );
          if (index >= 0) return index;
        }
        return -1;
      });
      return yearIndex;
    })
    .toBeGreaterThanOrEqual(0);
  await selectObjectAt(page, yearIndex);
  const frame = page.getByTestId('active-frame');
  await expect(frame).toBeVisible();
  await expect
    .poll(async () => (await frame.boundingBox())?.width ?? pageBox!.width)
    .toBeLessThan(pageBox!.width * 0.3);
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const rotation = page.getByRole('spinbutton', { name: 'Поворот, °' });
  await rotation.fill('15');
  await rotation.blur();
  await expect
    .poll(async () => (await frame.boundingBox())?.width ?? pageBox!.width)
    .toBeLessThan(pageBox!.width * 0.3);
});

test('download page shows no mojibake separators', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  const text = await page.locator('main').innerText();
  expect(text).not.toContain('Р’');
  expect(text).toContain('·');
});

test('download page returns to the clicked page in the editor', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  await page.getByRole('button', { name: /Май/ }).first().click();
  await expect(page.getByTestId('download-preview')).toContainText('Май');
  await page.getByTestId('download-preview').getByRole('button', { name: /Июнь/ }).click();
  await expect(
    page.getByTestId('download-preview').getByRole('button', { name: /Июнь/ }),
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Изменить в редакторе' }).click();
  await expect(page.getByTestId('page-strip').locator('[aria-current="page"]')).toContainText(
    'Июнь',
  );
});

test('reopened project keeps its design style', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await page.getByRole('button', { name: /Пастель/ }).click();
  await openDownload(page);
  await page.goto('/projects/');
  await page.getByRole('button', { name: 'Открыть', exact: true }).first().click();
  await expect(page.getByRole('tab', { name: 'Фото' })).toBeVisible();
  await openTab(page, 'Стили');
  await expect(page.getByRole('button', { name: /Пастель/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('account page is reachable from the header', async ({ page, viewport }) => {
  test.skip(!viewport || viewport.width < 1024, 'desktop header only');
  await page.goto('/');
  await page
    .locator('nav[aria-label="Основная навигация"]')
    .getByRole('link', { name: 'Аккаунт' })
    .click();
  await expect(page.getByRole('heading', { name: 'Аккаунт' })).toBeVisible();
});

test('projects page lists saved drafts', async ({ page }) => {
  await page.goto('/projects/');
  await expect(page.getByRole('heading', { name: 'Мои проекты' })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Основная навигация' })
      .getByRole('link', { name: 'Создать', exact: true }),
  ).toBeVisible();
});

test('editor canvas zooms in and out', async ({ page }) => {
  await openEditor(page);
  const preview = page.getByTestId('page-preview');
  await expect(preview).toBeVisible({ timeout: 15_000 });
  const before = (await preview.boundingBox())?.width ?? 0;
  const percent = page.getByTestId('page-zoom-percent');
  const beforePercent = Number((await percent.innerText()).replace('%', ''));
  await page.getByRole('button', { name: 'Приблизить', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Отдалить', exact: true })).toBeVisible();
  await expect
    .poll(async () => (await preview.boundingBox())?.width ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(before + 5);
  await expect
    .poll(async () => Number((await percent.innerText()).replace('%', '')))
    .toBeGreaterThan(beforePercent);
});

test('restart asks for confirmation', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(
    page.getByRole('heading', { name: 'Всё готово — проверьте страницы' }),
  ).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(page.getByRole('heading', { name: 'Тип и размер' })).toBeVisible();
});

test('project bundle with photos exports and imports back', async ({ page }) => {
  await openEditor(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('upload-all').click(),
  ]);
  await chooser.setFiles([{ name: 'one.png', mimeType: 'image/png', buffer: tinyPng() }]);
  await expect(page.getByText('Фото: 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  await openDownload(page);
  await page.goto('/projects/');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Сохранить проект с фото (.pcalz)' }).first().click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pcalz$/);
  const path = await download.path();
  if (!path) throw new Error('no bundle path');
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Удалить проект' }).first().click();
  await expect(page.getByText('Сохранённых проектов нет')).toBeVisible();

  await page.getByTestId('project-file-input').setInputFiles({
    name: 'project.pcalz',
    mimeType: 'application/zip',
    buffer: bytes,
  });
  await expect(page.getByText('Календарь 2027')).toBeVisible();
  await page.getByRole('button', { name: 'Открыть', exact: true }).first().click();
  await expect(page.getByRole('tab', { name: 'Фото' })).toBeVisible();
  await expect(page.getByText('Фото: 1', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('family style keeps holidays in the saved calendar', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await openEvents(page);
  await page.getByRole('button', { name: 'Добавить праздник' }).click();
  await page.getByRole('textbox', { name: 'Название праздника' }).fill('Новый год');
  await openDownload(page);
  await expect.poll(() => latestDraftText(page)).toContain('Новый год');
});

test('built-in holidays can be switched off one by one', async ({ page }) => {
  await openEditor(page);
  await openEvents(page);
  await expect(page.getByTestId('built-in-holidays')).toHaveCount(0);
  await openTab(page, 'Стили');
  await page.getByRole('button').filter({ hasText: 'Праздники' }).first().click();
  await openEvents(page);
  const list = page.getByTestId('built-in-holidays');
  await list.locator('summary').click();
  const tatiana = list.getByRole('checkbox', { name: /Татьянин день/ });
  await expect(tatiana).toBeChecked();
  await tatiana.uncheck();
  await page.getByRole('button', { name: 'Отменить', exact: true }).first().click();
  await expect(tatiana).toBeChecked();
  await tatiana.uncheck();
  await openDownload(page);
  await expect.poll(() => latestDraftText(page)).toContain('Старый Новый год');
  await expect.poll(() => latestDraftText(page)).not.toContain('Татьянин день');
  await expect(page).toHaveURL(/\?project=/);
  await page.reload();
  await openEvents(page);
  await list.locator('summary').click();
  await expect(tatiana).not.toBeChecked();
  await expect(list.getByRole('checkbox', { name: /Старый Новый год/ })).toBeChecked();
});

for (const width of [375, 832, 1440]) {
  test(`style previews are sharp at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openEditor(page);
    const tabbar = page.getByTestId('mobile-tabbar');
    if (await tabbar.isVisible()) await tabbar.getByRole('button', { name: 'Стили' }).click();
    else await openTab(page, 'Стили');
    const preview = page.getByRole('button', { name: 'Семейный' }).locator('img');
    await expect(preview).toBeVisible();
    await expect
      .poll(() =>
        preview.evaluate(
          (image: HTMLImageElement) =>
            image.naturalWidth / (image.clientWidth * Math.min(2, window.devicePixelRatio)),
        ),
      )
      .toBeGreaterThan(0.98);
  });
}

test('family subtitle is a separate object', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await openDownload(page);
  await expect
    .poll(() => savedObjectNames(page))
    .toEqual(expect.arrayContaining(['family-subtitle']));
});

test('mobile editor fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  await expect(page.getByTestId('events-panel')).toBeHidden();
  await expect(page.getByTestId('page-strip')).toBeVisible({ timeout: 45_000 });
  const tabbar = page.getByTestId('mobile-tabbar');
  await tabbar.getByRole('button', { name: 'Свойства' }).click();
  await expect(page.getByTestId('events-panel')).toBeVisible();
  await tabbar.getByRole('button', { name: 'Свойства' }).click();
  await expect(page.getByTestId('events-panel')).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('project file exports and imports back', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  await page.goto('/projects/');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Сохранить файл проекта' }).first().click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pcal$/);
  const path = await download.path();
  if (!path) throw new Error('no download path');
  const text = await readFile(path, 'utf8');
  const doc = JSON.parse(text) as { pages?: unknown[] };
  expect(Array.isArray(doc.pages) && doc.pages.length > 0).toBe(true);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Удалить проект' }).first().click();
  await expect(page.getByText('Сохранённых проектов нет')).toBeVisible();

  await page.getByTestId('project-file-input').setInputFiles({
    name: 'project.pcal',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await expect(page.getByText('Календарь 2027')).toBeVisible();
});

test('desk calendar prints the stand as one flat strip', async ({ page }) => {
  test.slow();
  await page.goto('/gallery/?format=flip-desk-115x160');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await openDownload(page);
  await page.getByTestId('download').locator('li button', { hasText: 'Основание' }).click();
  await expect(page.getByTestId('stand-strip')).toContainText('130 × 98 мм');

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-pdf').click();
  const download = await downloadPromise;
  const pdf = await PDFDocument.load(await readFile((await download.path())!));
  expect(pdf.getPageCount()).toBe(14);
  const mm = (points: number) => Math.round((points * 25.4) / 72);
  const leaf = pdf.getPage(1).getTrimBox();
  expect([mm(leaf.width), mm(leaf.height)]).toEqual([115, 160]);
  const stand = pdf.getPage(13);
  expect([mm(stand.getTrimBox().width), mm(stand.getTrimBox().height)]).toEqual([130, 448]);
  expect([mm(stand.getMediaBox().width), mm(stand.getMediaBox().height)]).toEqual([136, 454]);
});

test('an artist typed on the sheet is kept in the captions list', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await page
    .getByRole('button', { name: /Рисунки/ })
    .first()
    .click();
  await page.getByTestId('page-strip').getByRole('button', { name: 'Февраль' }).click();
  const canvas = page.getByTestId('canvas-area');
  const caption = canvas.getByRole('button', { name: 'Подпись к фото' });
  await caption.click();
  await page.getByTestId('active-frame').dblclick();
  await canvas.getByRole('textbox').pressSequentially('Сидор Марианна');
  await page.keyboard.press('Escape');
  await clickBlankCanvas(page);
  await expect(page.getByLabel('Надпись', { exact: true })).toHaveValue('Художник: Сидор Марианна');
  await openDownload(page);
  await expect(page.getByTestId('unsigned-artist')).toBeVisible();
});

test('the editor shows the sheet size beside the sheet', async ({ page }) => {
  await page.goto('/gallery/?format=flip-desk-115x160');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  const size = page.getByTestId('sheet-dimensions');
  await expect(size).toContainText('115 мм');
  await expect(size).toContainText('160 мм');
  await page.goto('/gallery/?format=flip-a4-landscape-wall');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await expect(size).toContainText('297 мм');
  const scroll = await page
    .getByTestId('canvas-area')
    .evaluate((area) => [
      area.scrollWidth - area.clientWidth,
      area.scrollHeight - area.clientHeight,
    ]);
  expect(scroll).toEqual([0, 0]);
  await page.goto('/gallery/?format=flip-desk-115x160');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await page.getByTestId('page-strip').getByRole('button', { name: 'Основание' }).click();
  await expect(size).toHaveCount(0);
});

test('the editor shows the whole stand and edits its front', async ({ page }) => {
  await page.goto('/gallery/?format=flip-desk-115x160');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await page.getByTestId('page-strip').getByRole('button', { name: 'Основание' }).click();
  const canvas = page.getByTestId('canvas-area');
  await expect(canvas.getByTestId('stand-crease')).toHaveCount(2);
  await expect(canvas).toContainText('130 × 98 мм');
  const preview = page.getByTestId('page-preview');
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalHeight / img.naturalWidth))
    .toBeCloseTo(448 / 130, 1);
  const sheet = (await preview.boundingBox())!;
  const boxes = await canvas
    .locator('[data-object-index]')
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().bottom));
  expect(boxes.length).toBeGreaterThan(0);
  expect(Math.max(...boxes)).toBeLessThanOrEqual(sheet.y + sheet.height * (175 / 448) + 2);
});

test('marginless export yields a trim-only PDF page', async ({ page }) => {
  test.slow();
  await openEditor(page);
  await openDownload(page);
  await page.locator('summary', { hasText: 'Печать' }).click();
  await page.getByTestId('print-shop').selectOption('none');

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-pdf').click();
  const download = await downloadPromise;
  const filePath = await download.path();
  const bytes = await readFile(filePath!);
  const pdf = await PDFDocument.load(bytes);
  const pageBox = pdf.getPage(1);
  const media = pageBox.getMediaBox();
  const trim = pageBox.getTrimBox();
  const bleed = pageBox.getBleedBox();
  expect(Math.round(media.width)).toBe(Math.round((210 * 72) / 25.4));
  expect(Math.round(media.height)).toBe(Math.round((297 * 72) / 25.4));
  expect(Math.round(trim.width)).toBe(Math.round(media.width));
  expect(Math.round(trim.height)).toBe(Math.round(media.height));
  expect(Math.round(bleed.width)).toBe(Math.round(media.width));
});

test('a print shop sets its own bleed', async ({ page }) => {
  test.slow();
  await openEditor(page);
  await openDownload(page);
  await page.locator('summary', { hasText: 'Печать' }).click();
  await page.getByTestId('print-shop').selectOption('gelato');
  await expect(page.getByTestId('print-shop-note')).toContainText('4 мм');

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-pdf').click();
  const bytes = await readFile((await (await downloadPromise).path())!);
  expect(bytes.subarray(0, 8).toString()).toBe('%PDF-1.6');
  const media = (await PDFDocument.load(bytes)).getPage(1).getMediaBox();
  expect(Math.round(media.width)).toBe(Math.round((218 * 72) / 25.4));
  expect(Math.round(media.height)).toBe(Math.round((305 * 72) / 25.4));
});

for (const [shop, version, marker] of [
  ['kopirka', '1.4', '/DeviceCMYK'],
  ['prodigi', '1.6', 'GTS_PDFXVersion>PDF/X-4'],
] as const) {
  test(`the ${shop} file is PDF ${version} with its own colour`, async ({ page }) => {
    test.slow();
    await openEditor(page);
    await openDownload(page);
    await page.locator('summary', { hasText: 'Печать' }).click();
    await page.getByTestId('print-shop').selectOption(shop);
    const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
    await page.getByTestId('export-pdf').click();
    const bytes = await readFile((await (await downloadPromise).path())!);
    expect(bytes.subarray(0, 8).toString()).toBe(`%PDF-${version}`);
    expect(bytes.toString('latin1')).toContain(marker);
  });
}

test('changing the style takes its layout and keeps the texts', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  await y.fill('40');
  await y.blur();
  await expect.poll(async () => Number(await y.inputValue())).toBeCloseTo(40, 0);
  await openTab(page, 'Стили');
  await page.getByRole('button', { name: /Тёплый дом/ }).click();
  await expect(page.getByText(/Расположение взято из нового стиля/)).toBeVisible();
  await selectObjectByLabel(page, 'Календарь');
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  await expect.poll(async () => Number(await y.inputValue())).toBeGreaterThan(100);
});

test('template calendar is protected and opens its look settings', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  await expect(page.getByTestId('floating-actions')).toHaveCount(0);
  await expect(
    page.getByTestId('object-actions').getByRole('button', { name: 'Удалить' }),
  ).toHaveCount(0);
  await expect(page.getByTestId('calendar-look')).toBeVisible();
  await expect(page.getByTestId('calendar-look')).toContainText('Размер шрифта');
  await expect(page.getByRole('button', { name: 'Вид календаря' })).toHaveCount(0);
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.keyboard.press('Delete');
  await expect(page.locator('[aria-label*="Календарь"]').first()).toBeAttached();
  await expect(page.getByTestId('active-frame')).toBeVisible();
});

test('poster uses the object editor and the tray fills the selected photo', async ({ page }) => {
  await page.goto('/gallery/');
  await page.getByTestId('format-category-poster').click();
  await page.getByTestId('format-size-poster-a2-year').click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await expect(page.getByTestId('page-strip')).toHaveCount(0);
  await openTab(page, 'Стили');
  await page.getByTestId('poster-layout-months').click();
  await openTab(page, 'Фото');
  const tray = page.getByTestId('photo-tray');
  await expect(tray.getByRole('button').first()).toBeDisabled();
  await selectObjectByLabel(page, 'Фото');
  const last = tray.getByRole('button').last();
  await expect(last).toBeEnabled();
  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
});

test('month page objects have readable names', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Февраль/ })
    .click();
  await waitForCanvas(page);
  await expect(page.locator('[aria-label*="Название месяца"]').first()).toBeAttached();
  await expect(page.locator('[aria-label*="Календарь"]').first()).toBeAttached();
});

test('a new birthday starts in the month of the open page', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Апрель/ })
    .click();
  await openEvents(page);
  const birthdays = page.getByTestId('events-birthdays');
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await expect(birthdays.getByLabel('Месяц')).toHaveValue('3');
});

test('only the free PDF carries the watermark', async ({ page }) => {
  test.slow();
  await page.goto('/gallery/?format=poster-a3-year&style=cinema');
  await waitForCanvas(page);
  await openDownload(page);
  const paid = page.getByTestId('export-print');
  test.skip(await paid.isDisabled(), 'paid files are closed here');
  const save = async (id: string) => {
    const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId(id).click();
    const download = await downloadPromise;
    const pdf = await PDFDocument.load(await readFile((await download.path())!));
    const picture = pdf.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter((object) => object instanceof PDFRawStream)
      .sort((a, b) => b.contents.length - a.contents.length)[0]!;
    return { name: download.suggestedFilename(), picture: Buffer.from(picture.contents) };
  };
  const free = await save('export-pdf');
  await expect(page.getByTestId('export-pdf')).toBeEnabled();
  const again = await save('export-pdf');
  await expect(paid).toBeEnabled();
  const clean = await save('export-print');
  expect(free.name).toContain('бесплатная версия');
  expect(clean.name).not.toContain('бесплатная версия');
  expect(free.picture.equals(again.picture)).toBe(true);
  expect(free.picture.equals(clean.picture)).toBe(false);
});

test('download explains the watermark of the free PDF', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  await expect(page.getByTestId('pdf-quality')).toContainText('Free version');
});

test('cover year is tied to the calendar year', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Год');
  await expect(page.getByTestId('year-linked')).toBeVisible();
  await page.getByRole('button', { name: 'Изменить год' }).first().click();
  await expect(page.getByRole('combobox', { name: 'Год', exact: true })).toBeFocused();
});

test('format step offers three sizes under the photo of each type', async ({ page }) => {
  await page.goto('/gallery/');
  const main = page.getByRole('main');
  await expect(page.locator('[data-testid^="format-size-"]')).toHaveCount(9);
  const order = await page
    .locator('[data-testid^="format-category-"]')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-testid')));
  expect(order).toEqual(['format-category-poster', 'format-category-flip', 'format-category-desk']);
  for (const id of FORMAT_IDS) await expect(page.getByTestId(`format-size-${id}`)).toBeVisible();
  for (const type of ['flip', 'desk', 'poster'])
    await expect(main.locator(`img[src*="/landing/sizes-${type}-ru-"]`)).toBeVisible();
  await expect(page.getByTestId('format-size-flip-a2-portrait-wall')).toContainText('420 × 594 мм');
  await expect(page.getByTestId('format-size-poster-a1-year')).toContainText('594 × 841 мм');
  await expect(main).not.toContainText('Свой размер');
  await expect(main).not.toContainText('Вылет');
  await expect(main).not.toContainText('Ботаника');
});

test('a size button selects its type and builds that calendar', async ({ page }) => {
  await page.goto('/gallery/');
  await page.getByTestId('format-size-poster-a1-year').click();
  await expect(page.getByTestId('format-category-poster')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('format-category-flip')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('format-category-poster').click();
  await expect(page.getByTestId('format-size-poster-a1-year')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await openDownload(page);
  await expect(page.getByTestId('download')).toContainText(/594\s*×\s*841/);
});

test('download offers a free PDF with a watermark and paid files', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  const offers = page.getByTestId('download-offers');
  await expect(page.getByTestId('export-pdf')).toBeEnabled();
  await expect(offers).toContainText('Бесплатно');
  const testing =
    existsSync('.env.local') &&
    /^NEXT_PUBLIC_TEST_DOWNLOADS=true$/m.test(await readFile('.env.local', 'utf8'));
  for (const id of ['export-print', 'export-raster'])
    await expect(page.getByTestId(id)).toBeEnabled({ enabled: testing });
  await expect(offers).toContainText(testing ? 'Открыто' : 'Скоро');
  await expect(page.getByTestId('export-print')).toContainText('без водяного знака');
  const spec = page.getByTestId('export-spec');
  await expect(spec).toHaveCount(testing ? 1 : 0);
  if (!testing) return;
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await spec.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('техзадание');
  expect((await readFile((await download.path())!)).subarray(0, 5).toString()).toBe('%PDF-');
});

test('dragging a tray photo onto the sheet replaces the page photo', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('page-strip').getByRole('button', { name: /Март/ }).click();
  await waitForCanvas(page);
  const tray = page.getByTestId('photo-tray');
  const first = tray.getByRole('button').first();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  const box = await page.getByTestId('page-preview').boundingBox();
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await first.dispatchEvent('dragstart', { dataTransfer });
  const point = { clientX: box!.x + box!.width / 2, clientY: box!.y + box!.height / 4 };
  const wrapper = page.getByTestId('page-preview').locator('..');
  await wrapper.dispatchEvent('dragover', { dataTransfer, ...point });
  await expect(page.getByTestId('drop-target')).toBeVisible();
  await wrapper.dispatchEvent('drop', { dataTransfer, ...point });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
});

test('dragging one month onto another swaps their photos', async ({ page }) => {
  await openEditor(page);
  const strip = page.getByTestId('page-strip');
  await strip.getByRole('button', { name: /Март/ }).click();
  const tray = page.getByTestId('photo-tray');
  const marchPhoto = await tray.locator('[aria-pressed="true"]').getAttribute('aria-label');
  const marchIndex = await tray
    .getByRole('button')
    .evaluateAll((items) =>
      items.findIndex((item) => item.getAttribute('aria-pressed') === 'true'),
    );
  await strip
    .getByRole('button', { name: /Март/ })
    .dragTo(strip.getByRole('button', { name: /Апрель/ }));
  await expect(page.getByText('Фото поменялись местами.')).toBeVisible();
  await strip.getByRole('button', { name: /Апрель/ }).click();
  await expect(tray.getByRole('button').nth(marchIndex)).toHaveAttribute('aria-pressed', 'true');
  expect(marchPhoto).toBeTruthy();
});

test('text format bar appears while editing text on the sheet', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await openTab(page, 'Элементы');
  await page.getByTestId('add-object').getByRole('button', { name: 'Текст', exact: true }).click();
  await expect(page.getByTestId('floating-actions')).toHaveCount(0);
  await page.getByTestId('active-frame').dblclick();
  const bar = page.getByTestId('text-format-bar');
  await expect(bar).toBeVisible();
  const bold = bar.getByRole('button', { name: 'Жирный' });
  const before = await bold.getAttribute('aria-pressed');
  await bold.click();
  await expect(bold).not.toHaveAttribute('aria-pressed', before ?? '');
  await bar.getByRole('spinbutton', { name: 'Размер' }).fill('30');
  await expect(bar.getByRole('spinbutton', { name: 'Размер' })).toHaveValue('30');
});

test('design tab shows style previews', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Стили');
  await expect(page.getByRole('button', { name: /Классика/ }).locator('img')).toBeVisible({
    timeout: 30_000,
  });
});

test('page-only edits are marked and can be reset', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  await expect(page.getByTestId('page-edited')).toHaveCount(0);
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  const original = Number(await y.inputValue());
  await y.fill(String(original - 10));
  await y.blur();
  await expect(page.getByTestId('page-edited')).toBeVisible();
  await page.getByTestId('page-edited').click();
  await expect(page.getByTestId('page-edited')).toHaveCount(0);
  await expect.poll(async () => Number(await y.inputValue())).toBeCloseTo(original, 0);
});

test('small own photos are flagged as low resolution', async ({ page }) => {
  await openEditor(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('upload-all').click(),
  ]);
  await chooser.setFiles([{ name: 'one.png', mimeType: 'image/png', buffer: tinyPng() }]);
  await expect(page.getByText('Фото: 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('tray-low-res').first()).toBeVisible();
  await waitForCanvas(page);
  await expect(page.getByTestId('low-res-badge').first()).toBeVisible();
});

test('clicking empty canvas clears the selection', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const toolbar = page.getByTestId('canvas-toolbar');
  await selectObjectByLabel(page, 'Фото');
  await expect(toolbar.getByRole('button', { name: 'Дублировать' })).toHaveCount(0);
  await expect(page.getByTestId('floating-actions')).toHaveCount(0);
  await expect(page.getByTestId('scope-card')).toHaveCount(0);
  await expect(page.getByTestId('object-actions')).toBeVisible();
  await clickBlankCanvas(page);
  await expect(page.getByTestId('active-frame')).toHaveCount(0);
  await expect(page.getByTestId('events-panel')).toBeVisible();
});

test('editor fits one screen without a view switch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openEditor(page);
  await waitForCanvas(page);
  const strip = await page.getByTestId('page-strip').boundingBox();
  expect(strip!.y + strip!.height).toBeLessThanOrEqual(900);
  await expect(page.getByTestId('canvas-toolbar').locator('[aria-pressed]')).toHaveCount(0);
});

test('phone canvas keeps fit and help within the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openEditor(page);
  await waitForCanvas(page);
  const toolbar = page.getByTestId('canvas-toolbar');
  const fit = toolbar.getByRole('button', { name: 'Вписать' });
  await expect(fit).toBeDisabled();
  await toolbar.getByRole('button', { name: 'Приблизить' }).click();
  await fit.click();
  await expect(fit).toBeDisabled();
  await toolbar.locator('[aria-expanded]').click();
  const help = await toolbar.getByRole('note').boundingBox();
  expect(help!.x).toBeGreaterThanOrEqual(0);
  expect(help!.x + help!.width).toBeLessThanOrEqual(320);
});

test('new poster opens with one large photo and can switch to twelve', async ({ page }) => {
  await page.goto('/gallery/?format=poster-a2-year');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  const photos = page.locator('[data-object-index][aria-label*="Фото"]');
  await expect(photos).toHaveCount(1);
  const second = page.getByTestId('photo-tray').getByRole('button').nth(1);
  await second.click();
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, 'Стили');
  await page.getByRole('button', { name: 'Ботаника', exact: true }).click();
  await expect(photos).toHaveCount(1);
  await page.getByTestId('poster-layout-months').click();
  await expect(photos).toHaveCount(12);
  await page.getByTestId('poster-layout-single').click();
  await expect(photos).toHaveCount(1);
});

test('poster saved before the layout choice keeps its twelve photos', async ({ page }) => {
  await page.goto('/gallery/?format=poster-a3-year');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await openTab(page, 'Стили');
  await page.getByTestId('poster-layout-months').click();
  const photos = page.locator('[data-object-index][aria-label*="Фото"]');
  await expect(photos).toHaveCount(12);
  const saved = (text: string) =>
    page.evaluate(
      (part) =>
        Object.keys(localStorage).some(
          (key) =>
            key.startsWith('pcs.activeProject.') && localStorage.getItem(key)!.includes(part),
        ),
      text,
    );
  await expect.poll(() => saved('"posterLayout":"months"')).toBe(true);
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage)) {
      const value = localStorage.getItem(key)!;
      localStorage.setItem(key, value.replaceAll('"posterLayout":"months",', ''));
    }
  });
  await page.reload();
  await waitForCanvas(page);
  await expect(photos).toHaveCount(12);
});

test('poster zooms up to 300 percent of real size', async ({ page }) => {
  await page.goto('/gallery/?format=poster-a3-year');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  const zoomIn = page.getByTestId('canvas-toolbar').getByRole('button', { name: 'Приблизить' });
  for (let step = 0; step < 20 && (await zoomIn.isEnabled()); step += 1) {
    await zoomIn.click();
  }
  await expect(zoomIn).toBeDisabled();
  const percent = Number(
    (await page.getByTestId('page-zoom-percent').innerText()).replace('%', ''),
  );
  expect(percent).toBeGreaterThanOrEqual(295);
  expect(percent).toBeLessThanOrEqual(305);
});

test('text on the sheet takes typing as soon as it opens', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await openTab(page, 'Элементы');
  await page.getByTestId('add-object').getByRole('button', { name: 'Текст' }).click();
  await page.getByRole('button', { name: 'На листе' }).click();
  await expect(page.getByTestId('text-format-bar')).toBeVisible();
  await page.keyboard.type(' 2027');
  await expect(page.getByTestId('properties').locator('textarea')).toHaveValue('Новый текст 2027');
});

test('phone tab bar stays at the bottom while a panel is open', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openEditor(page);
  await waitForCanvas(page);
  await page.getByTestId('mobile-tabbar').getByRole('button', { name: 'Элементы' }).click();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bar = await page.getByTestId('mobile-tabbar').boundingBox();
  expect(Math.round(bar!.y + bar!.height)).toBe(812);
});

test('a broken image is reported and not added to the calendar', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Загрузить все свои фото' }).click(),
  ]);
  await chooser.setFiles({
    name: 'broken.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('not an image'),
  });
  const notice = page.getByTestId('notice');
  await expect(notice).toContainText('Не добавлено файлов: 1');
  await expect(notice).toBeInViewport();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(notice).toHaveCount(0);
});

test('reloading the editor keeps the same single project', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const caption = page.getByRole('textbox', { name: 'Подпись на обложке' });
  await caption.fill('Семья Ивановых');
  const saved = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('pcs.activeProject.'))
        .map((key) => JSON.parse(localStorage.getItem(key)!).meta.title as string),
    );
  await expect.poll(saved).toEqual(['Семья Ивановых']);
  await expect(page).toHaveURL(/\?project=/);
  await page.reload();
  await waitForCanvas(page);
  await expect(caption).toHaveValue('Семья Ивановых');
  await caption.fill('Дача');
  await expect.poll(saved).toEqual(['Дача']);
});

test('each undo takes back one edit, also right after another undo', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const caption = page.getByRole('textbox', { name: 'Подпись на обложке' });
  const undo = page.getByRole('button', { name: /Отменить/ }).first();
  await caption.fill('Первая');
  await page.waitForTimeout(1200);
  await caption.fill('Вторая');
  await page.waitForTimeout(1200);
  await undo.click();
  await expect(caption).toHaveValue('Первая');
  await caption.fill('Третья');
  await page.waitForTimeout(1200);
  await undo.click();
  await expect(caption).toHaveValue('Первая');
});

test('a style with another layout takes over the placement', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  await y.fill('40');
  await y.blur();
  await openTab(page, 'Стили');
  await page.getByRole('button', { name: /Ботаника/ }).click();
  await expect(page.getByText(/Расположение взято из нового стиля/)).toBeVisible();
  await selectObjectByLabel(page, 'Календарь');
  await page.locator('summary', { hasText: 'Положение и размер' }).click();
  await expect.poll(async () => Number(await y.inputValue())).not.toBeCloseTo(40, 0);
});

test('crop frame and photo modes survive a reload', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const tools = page.getByTestId('page-photo-tools');
  await tools.getByRole('button', { name: /^Кадрировать/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Кадрирование фото' });
  await expect(dialog.getByTestId('crop-handle11')).toBeVisible();
  await expect(dialog.getByTestId('crop-handle10')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Вписать' }).click();
  const handle = dialog.getByTestId('crop-handle10');
  await expect(handle).toBeVisible();
  const before = (await handle.boundingBox())!;
  await page.mouse.move(before.x + 22, before.y + 22);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y + 22, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await handle.boundingBox())!.x).toBeLessThan(before.x - 60);
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  const fit = tools.getByRole('button', { name: 'Вписать' });
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some(
          (key) =>
            key.startsWith('pcs.activeProject.') &&
            (localStorage.getItem(key) ?? '').includes('"crop":"contain"'),
        ),
      ),
    )
    .toBe(true);
  await page.reload();
  await waitForCanvas(page);
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  await tools.getByRole('button', { name: 'Растянуть' }).click();
  await tools.getByRole('button', { name: 'Заполнить' }).click();
  await page.keyboard.press('Control+z');
  await expect(tools.getByRole('button', { name: 'Растянуть' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('double click on a photo opens cropping', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const sheet = (await page.getByTestId('page-preview').boundingBox())!;
  await page.mouse.dblclick(sheet.x + sheet.width / 2, sheet.y + sheet.height * 0.3);
  await expect(page.getByRole('dialog', { name: 'Кадрирование фото' })).toBeVisible();
});

test('a deleted photo comes back from the object list or with a new photo', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Фото');
  await page.keyboard.press('Delete');
  const tools = page.getByTestId('page-photo-tools');
  await expect(tools).toHaveCount(0);
  const list = page.getByTestId('object-list');
  await expect(list.locator('summary')).toContainText('скрыто 1');
  await list.locator('summary').click();
  await list.getByRole('button', { name: 'Показать: Фото' }).click();
  await expect(tools).toBeVisible();
  await selectObjectByLabel(page, 'Фото');
  await page.keyboard.press('Delete');
  await expect(tools).toHaveCount(0);
  await page.getByTestId('photo-tray').locator('button').nth(2).click();
  await expect(tools).toBeVisible();
});

test('adding photos keeps the ones already in the calendar', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const upload = async (...names: string[]) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('upload-all').click(),
    ]);
    await chooser.setFiles(
      names.map((name) => ({ name, mimeType: 'image/png', buffer: tinyPng() })),
    );
  };
  await upload('one.png', 'two.png');
  await expect(page.getByText('Фото: 2', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('upload-all')).toHaveText('Добавить фото');
  await upload('two.png', 'three.png');
  await expect(page.getByText('Фото: 3', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('month plate shape is picked from pictures and applies to every month', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Плашка месяца');
  const picker = page.getByTestId('badge-style-picker');
  for (const group of ['Кисти', 'Фломастеры', 'Геометрические фигуры']) {
    await expect(picker.getByRole('group', { name: group })).toBeVisible();
  }
  await picker.getByRole('button', { name: 'Шестиугольник' }).click();
  await expect(picker.getByRole('button', { name: 'Шестиугольник' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const savedShape = () =>
    page.evaluate(() =>
      /"badgeStyle":"hexagon"/.test(JSON.stringify({ ...localStorage }).replace(/\\/g, '')),
    );
  await expect.poll(savedShape).toBe(true);
  await page.getByTestId('page-strip').getByRole('button', { name: /Март/ }).click();
  await selectObjectByLabel(page, 'Плашка месяца');
  await expect(picker.getByRole('button', { name: 'Шестиугольник' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await waitForCanvas(page);
  await expect.poll(savedShape).toBe(true);
});

test('month plate looks the same on every month after any edit', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Октябрь/ })
    .click();
  await waitForCanvas(page);
  const parts = () =>
    page.evaluate(() => {
      const key = Object.keys(localStorage).find((item) => item.startsWith('pcs.activeProject.'));
      const doc = JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as {
        pages?: Array<{
          role: string;
          objects: Array<{ name?: string; visible?: boolean; align?: string; opacity: number }>;
        }>;
      };
      const looks = (doc.pages ?? [])
        .filter((item) => item.role === 'month')
        .map((item) =>
          item.objects
            .filter((node) => node.name?.startsWith('month-badge-'))
            .map((node) => [node.visible !== false, node.align ?? '', node.opacity].join('/'))
            .join(' '),
        );
      return looks.length === 12 ? [...new Set(looks)] : ['no months'];
    });
  const listed = async (name: string) => {
    const list = page.getByTestId('object-list');
    if (!(await list.getByRole('listitem').first().isVisible())) {
      await list.locator('summary').click();
    }
    await list.getByRole('button', { name }).click();
  };

  await selectObjectByLabel(page, 'Название месяца');
  await page.getByTestId('text-style-row').getByRole('button', { name: 'Слева' }).click();
  await expect.poll(parts).toEqual(['true//1 true/left/1']);

  await selectObjectByLabel(page, 'Плашка месяца');
  await page.keyboard.press('Delete');
  await expect.poll(parts).toEqual(['false//1 false/left/1']);

  await listed('Показать: Плашка месяца');
  await expect.poll(parts).toEqual(['true//1 true/left/1']);

  await listed('Скрыть: Название месяца');
  await expect.poll(parts).toEqual(['true//1 false/left/1']);
});

test('an added shape can be shown on every month and edited together', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Октябрь/ })
    .click();
  await waitForCanvas(page);
  const shapes = () =>
    page.evaluate(() => {
      const key = Object.keys(localStorage).find((item) => item.startsWith('pcs.activeProject.'));
      const doc = JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as {
        meta?: { customObjects?: Record<string, Array<{ shape?: string }>> };
      };
      return Object.values(doc.meta?.customObjects ?? {})
        .flat()
        .map((item) => item.shape);
    });
  await openTab(page, 'Элементы');
  await page.getByRole('button', { name: /^Фигура/ }).click();
  await expect.poll(shapes).toEqual(['rect']);
  const everywhere = page.getByLabel('Показывать на всех месяцах');
  await everywhere.check();
  await expect.poll(shapes).toEqual(Array(12).fill('rect'));
  await page.locator('select:has(option[value=ticket])').selectOption('ticket');
  await expect.poll(shapes).toEqual(Array(12).fill('ticket'));
  await everywhere.uncheck();
  await expect.poll(shapes).toEqual(['ticket']);
});
