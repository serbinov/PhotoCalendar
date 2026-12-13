import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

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
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
}

async function openEditor(page: Page): Promise<void> {
  await pickA4(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await expect(page.getByTestId('to-download')).toBeVisible();
}

async function openTab(page: Page, name: 'Фото' | 'Дизайн'): Promise<void> {
  await page.getByRole('tab', { name }).click();
}

async function openEvents(page: Page): Promise<void> {
  await page.getByRole('combobox', { name: 'Выбрать объект' }).selectOption('');
  await expect(page.getByTestId('events-panel')).toBeVisible();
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
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  const value = await select.evaluate((element, text) => {
    const options = Array.from((element as HTMLSelectElement).options);
    return options.find((option) => (option.textContent ?? '').includes(text))?.value;
  }, label);
  expect(value).toBeTruthy();
  await select.selectOption(value!);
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
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Фотокалендарь на 2027 год');
  await expect(
    page
      .getByRole('navigation', { name: 'Основная навигация' })
      .getByRole('link', { name: 'Создать', exact: true }),
  ).toBeVisible();
});

test('landing shows three formats per category and a custom size', async ({ page }) => {
  await page.goto('/');
  for (const family of ['flip', 'desk', 'poster']) {
    await expect(
      page.getByTestId(`landing-category-${family}`).getByTestId('landing-format-card'),
    ).toHaveCount(3);
  }
  await expect(page.getByText('210 × 297 мм').first()).toBeVisible();
  await expect(
    page.locator('[data-testid="calendar-scene"][data-kind="desk"]').first(),
  ).toBeVisible();
  const custom = page.locator('#custom-size');
  await custom.getByTestId('custom-width').fill('300');
  await custom.getByTestId('custom-height').fill('450');
  await expect(page.getByTestId('landing-custom-preview')).toContainText('300 мм');
  await expect(page.getByTestId('landing-custom-cta')).toHaveAttribute(
    'href',
    /format=custom-flip-300x450/,
  );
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
  ['flip-a6-portrait-wall', 'Перекидной A6, вертикальный, на стену'],
  ['flip-a5-portrait-wall', 'Перекидной A5, вертикальный, на стену'],
  ['flip-a4-portrait-wall', 'Перекидной A4, вертикальный, на стену'],
  ['flip-a4-landscape-wall', 'Перекидной A4, горизонтальный, на стену'],
  ['flip-a3-portrait-wall', 'Перекидной A3, вертикальный, на стену'],
  ['flip-desk-classic-210x120', 'Настольный перекидной 210×120'],
  ['flip-desk-a5-210x148', 'Настольный перекидной A5'],
  ['flip-desk-euro-210x99', 'Настольный перекидной Евро (1/3 A4)'],
  ['flip-desk-a6-148x105', 'Настольный перекидной A6'],
  ['flip-desk-a4-210x110', 'Настольный перекидной из листа A4'],
  ['poster-a3-year', 'Годовой постер A3'],
  ['poster-a2-year', 'Годовой постер A2'],
  ['poster-a0-year', 'Годовой постер A0'],
] as const;

const FORMAT_IDS: readonly string[] = [
  'flip-a4-portrait-wall',
  'flip-a4-landscape-wall',
  'flip-a5-portrait-wall',
  'flip-desk-a5-210x148',
  'flip-desk-euro-210x99',
  'flip-desk-a6-148x105',
  'poster-a3-year',
  'poster-a2-year',
  'poster-a0-year',
];

for (const [profileId, profileName] of PROFILES) {
  test(`profile ${profileId} opens the editor`, async ({ page }) => {
    await page.goto(`/gallery/?format=${profileId}`);
    if (FORMAT_IDS.includes(profileId)) {
      await expect(
        page.getByRole('button').filter({ hasText: profileName }).first(),
      ).toHaveAttribute('aria-pressed', 'true');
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
  await expect(page.getByTestId('scope-card')).toContainText('Март');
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

test('calendar position applies to all months', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  await page
    .getByTestId('floating-actions')
    .getByRole('button', { name: 'На всех месяцах' })
    .click();
  await expect(page.getByText('Положение применено ко всем месяцам.')).toBeVisible();
});

test('year selector updates the saved calendar', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Дизайн');
  await page.getByLabel('Год', { exact: true }).selectOption('2028');
  await openDownload(page);
  await expect.poll(() => latestDraftText(page)).toContain('2028');
  await page.getByRole('button', { name: 'К редактору' }).click();
  await page.getByLabel('Год', { exact: true }).selectOption('2029');
  await expect.poll(() => latestDraftText(page)).toContain('2029');
});

test('wizard goes through format, editor and download', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Тип и размер' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Выберите размер' }).first()).toBeVisible();
  await expect(page.getByText(/A4, горизонтальный/).first()).toBeVisible();
  await expect(page.getByText(/A5, вертикальный/).first()).toBeVisible();
  await expect(page.getByText(/A6, вертикальный/)).toHaveCount(0);
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await openTab(page, 'Дизайн');
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await openEvents(page);
  const birthdays = page.locator('details', { hasText: 'Дни рождения' });
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await birthdays.getByLabel('Имя').fill('Мама');
  await birthdays.getByLabel('Месяц').selectOption('2');
  await birthdays.getByLabel('День').fill('8');
  await openDownload(page);
  await expect(page.getByText(/14 стр\./)).toBeVisible();
  await expect.poll(() => latestDraftText(page)).toContain('Мама');
});

test('object editor inserts a text object and edits its size', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  const objects = page.getByLabel('Выбрать объект');
  await expect(objects).toBeVisible();
  const before = await objects.locator('option').count();
  await page
    .getByTestId('canvas-toolbar')
    .getByRole('button', { name: 'Добавить', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Текст', exact: true }).click();
  await expect.poll(async () => objects.locator('option').count()).toBeGreaterThan(before);
  await expect(page.getByTestId('floating-actions')).toBeVisible();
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
  await page
    .getByTestId('canvas-toolbar')
    .getByRole('button', { name: 'Добавить', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Текст', exact: true }).click();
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
  await openTab(page, 'Дизайн');
  await page.getByRole('button', { name: 'Случайное оформление' }).click();
  await expect(page.getByText(/Оформление:/)).toBeVisible();
  await expect(page.locator('button[aria-pressed="true"]').first()).toBeVisible();
});

test('wizard exports a valid multi-page PDF with trim boxes', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-pdf').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);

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
  await expect(page.getByRole('button', { name: 'Отменить' }).first()).toBeEnabled();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Фото: 13', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('photo editor saves a custom crop', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Фото');
  await page.getByRole('button', { name: 'Редактировать фото' }).click();
  const dialog = page.getByRole('dialog', { name: 'Редактор фото' });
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
  const openButton = page.getByRole('button', { name: 'Редактировать фото' });
  await openButton.click();
  const dialog = page.getByRole('dialog', { name: 'Редактор фото' });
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
  const rows = page.locator('[data-layer-row]');
  const initial = await rows.count();
  expect(initial).toBeGreaterThan(0);
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  await selectObjectByLabel(page, 'Фото');
  await expect(page.getByTestId('floating-actions')).toContainText('Изменить кадр');
  await page.locator('summary', { hasText: 'Слои' }).click();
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
  await rows.first().locator('button').first().click();
  await page.keyboard.press('Escape');
  await expect(select).toHaveValue('');
});

test('layers toggle visibility and lock', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await page.locator('summary', { hasText: 'Слои' }).click();
  await page.getByRole('button', { name: 'Скрыть', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Показать', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Показать', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Скрыть', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Закрепить', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Открепить', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Открепить', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Закрепить', exact: true }).first()).toBeVisible();
});

test('selected text frame hugs the glyphs', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Настольный/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Евро/ }).first().click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await openTab(page, 'Дизайн');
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
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  await select.selectOption(String(yearIndex));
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
  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.getByTestId('download-preview')).toContainText('Июнь');
  await page.getByRole('button', { name: 'Изменить в редакторе' }).click();
  await expect(page.getByTestId('page-strip').locator('[aria-current="page"]')).toContainText(
    'Июнь',
  );
});

test('reopened project keeps its design style', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Дизайн');
  await page.getByRole('button', { name: /Пастель/ }).click();
  await openDownload(page);
  await page.goto('/projects/');
  await page.getByRole('button', { name: 'Открыть', exact: true }).first().click();
  await expect(page.getByRole('tab', { name: 'Фото' })).toBeVisible();
  await openTab(page, 'Дизайн');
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
  await openTab(page, 'Дизайн');
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await openEvents(page);
  await page.getByRole('button', { name: 'Добавить праздник' }).click();
  await page.getByRole('textbox', { name: 'Название праздника' }).fill('Новый год');
  await openDownload(page);
  await expect.poll(() => latestDraftText(page)).toContain('Новый год');
});

test('family subtitle and sprigs are separate objects', async ({ page }) => {
  await openEditor(page);
  await openTab(page, 'Дизайн');
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await openDownload(page);
  await expect
    .poll(() => savedObjectNames(page))
    .toEqual(
      expect.arrayContaining(['family-subtitle', 'family-sprig-left', 'family-sprig-right']),
    );
});

test('mobile editor fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  await expect(page.getByTestId('events-panel')).toBeHidden();
  await expect(page.getByTestId('page-strip')).toBeVisible({ timeout: 45_000 });
  const tabbar = page.getByTestId('mobile-tabbar');
  await tabbar.getByRole('button', { name: 'События' }).click();
  await expect(page.getByTestId('events-panel')).toBeVisible();
  await tabbar.getByRole('button', { name: 'События' }).click();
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
    page.getByRole('button', { name: 'Сохранить проект на компьютер' }).first().click(),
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

test('marginless export yields a trim-only PDF page', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  await page.locator('summary', { hasText: 'Печать' }).click();
  await page
    .locator('label', { hasText: 'Без полей' })
    .first()
    .locator('input[type=radio]')
    .check();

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

test('changing the style keeps manual edits', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  await y.fill('40');
  await y.blur();
  await expect.poll(async () => Number(await y.inputValue())).toBeCloseTo(40, 0);
  await openTab(page, 'Дизайн');
  await page.getByRole('button', { name: /Классика/ }).click();
  await expect(
    page.getByText('Стиль применён. Ваши перемещения и правки сохранены.'),
  ).toBeVisible();
  await selectObjectByLabel(page, 'Календарь');
  await expect.poll(async () => Number(await y.inputValue())).toBeCloseTo(40, 0);
});

test('template calendar is protected and opens its look settings', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Январь/ })
    .click();
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Календарь');
  const floating = page.getByTestId('floating-actions');
  await expect(floating.getByRole('button', { name: 'Удалить' })).toHaveCount(0);
  await expect(page.getByTestId('calendar-look')).toBeVisible();
  await expect(page.getByTestId('calendar-look')).toContainText('Размер шрифта');
  await expect(floating.getByRole('button', { name: 'Вид календаря' })).toHaveCount(0);
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.keyboard.press('Delete');
  await expect(page.getByRole('combobox', { name: 'Выбрать объект' })).toContainText('Календарь');
});

test('poster uses the object editor and the tray fills the selected photo', async ({ page }) => {
  await page.goto('/gallery/');
  await page.getByTestId('format-category-poster').click();
  await page.getByRole('button').filter({ hasText: 'Годовой постер A3' }).first().click();
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await expect(page.getByTestId('page-strip')).toHaveCount(0);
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
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  await expect(select).toContainText('Название месяца');
  await expect(select).toContainText('Календарь');
});

test('a new birthday starts in the month of the open page', async ({ page }) => {
  await openEditor(page);
  await page
    .getByTestId('page-strip')
    .getByRole('button', { name: /Апрель/ })
    .click();
  await openEvents(page);
  const birthdays = page.locator('details', { hasText: 'Дни рождения' });
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await expect(birthdays.getByLabel('Месяц')).toHaveValue('3');
});

test('download explains the proof PDF', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  await expect(page.getByTestId('pdf-quality')).toContainText('Для печати он не подойдёт');
});

test('cover year is tied to the calendar year', async ({ page }) => {
  await openEditor(page);
  await waitForCanvas(page);
  await selectObjectByLabel(page, 'Год');
  await expect(page.getByTestId('year-linked')).toBeVisible();
  await page.getByTestId('floating-actions').getByRole('button', { name: 'Изменить год' }).click();
  await expect(page.getByRole('tab', { name: 'Дизайн' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'Год', exact: true })).toBeFocused();
});

test('format step shows sizes in millimetres and a real sheet scene', async ({ page }) => {
  await page.goto('/gallery/');
  await expect(page.getByText('210 × 297 мм').first()).toBeVisible();
  await expect(page.getByText(/\d см$/)).toHaveCount(0);
  await expect(page.getByTestId('format-facts')).toContainText('Вылет');
  const preview = page.getByTestId('format-preview');
  await expect(preview.getByTestId('calendar-scene')).toHaveAttribute('data-kind', 'wall');
  await expect(preview).toContainText('210 мм');
  await expect(preview).toContainText('297 мм');
  await page.getByTestId('format-category-desk').click();
  await expect(preview.getByTestId('calendar-scene')).toHaveAttribute('data-kind', 'desk');
});

test('custom size builds a calendar of that size', async ({ page }) => {
  await page.goto('/gallery/');
  await page.getByTestId('format-custom').click();
  await page.getByTestId('custom-width').fill('250');
  await page.getByTestId('custom-height').fill('350');
  const preview = page.getByTestId('format-preview');
  await expect(preview).toContainText('250 мм');
  await expect(preview).toContainText('350 мм');
  await page.getByTestId('custom-width').fill('20');
  await expect(page.getByTestId('custom-size').getByRole('alert')).toContainText('100–600');
  await page.getByTestId('custom-width').fill('250');
  await page.getByRole('button', { name: 'Далее', exact: true }).first().click();
  await waitForCanvas(page);
  await openDownload(page);
  await expect(page.getByTestId('download')).toContainText(/250\s*×\s*350/);
});

test('download offers a free proof and locked print files', async ({ page }) => {
  await openEditor(page);
  await openDownload(page);
  const offers = page.getByTestId('download-offers');
  await expect(page.getByTestId('export-pdf')).toBeEnabled();
  await expect(page.getByTestId('export-print')).toBeDisabled();
  await expect(page.getByTestId('export-raster')).toBeDisabled();
  await expect(offers).toContainText('Бесплатно');
  await expect(offers).toContainText('Скоро');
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
  await page
    .getByTestId('canvas-toolbar')
    .getByRole('button', { name: 'Добавить', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Текст', exact: true }).click();
  await expect(
    page.getByTestId('floating-actions').getByRole('button', { name: 'Редактировать на листе' }),
  ).toHaveCount(0);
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
  await openTab(page, 'Дизайн');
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
  const y = page.getByRole('spinbutton', { name: 'Y, мм' });
  const original = Number(await y.inputValue());
  await y.fill(String(original - 10));
  await y.blur();
  await expect(page.getByTestId('page-edited')).toBeVisible();
  await page.getByTestId('page-edited').getByRole('button', { name: 'Сбросить' }).click();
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
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  const toolbar = page.getByTestId('canvas-toolbar');
  await selectObjectByLabel(page, 'Фото');
  await expect(select).not.toHaveValue('');
  await expect(toolbar.getByRole('button', { name: 'Дублировать' })).toHaveCount(0);
  await expect(toolbar.getByRole('button', { name: 'Закрепить' })).toHaveCount(0);
  await expect(page.getByTestId('scope-hint')).toContainText('только этой страницы');
  const area = await page.getByTestId('canvas-area').boundingBox();
  expect(area).not.toBeNull();
  await page.mouse.click(area!.x + 6, area!.y + 6);
  await expect(select).toHaveValue('');
  await expect(page.getByTestId('scope-hint')).toContainText('на всех месяцах');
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
