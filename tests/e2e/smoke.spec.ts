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

async function openPhotosStep(page: Page): Promise<void> {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
}

test('landing renders hero and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ваш год в фотографиях');
  await expect(page.getByRole('link', { name: 'Создать' })).toBeVisible();
});

test('creation wizard starts with three calendar types', async ({ page }) => {
  await page.goto('/gallery/');
  await expect(page.getByRole('heading', { name: 'Создание календаря' })).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).toContain('Перекидной');
  expect(text).toContain('Настольный');
  expect(text).toContain('Постер');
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

for (const [profileId, profileName] of PROFILES) {
  test(`profile ${profileId} opens the photos step`, async ({ page }) => {
    await page.goto('/gallery/');
    await page.getByRole('button').filter({ hasText: profileName }).first().click();
    const next = page.getByRole('button', { name: 'Далее', exact: true }).first();
    await expect(next).toBeEnabled();
    await next.click();
    await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  });
}

test('block handles only on the selected page', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Перетащить календарь' }).first().click();
  await expect(page.getByRole('button', { name: 'Изменить размер календаря' })).toHaveCount(8);
});

test('cover photo reset stays clickable', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Перетащить фото обложки' }).first().click();
  const reset = page.getByTestId('block-reset').first();
  await expect(reset).toBeVisible();
  await reset.click();
});

test('year selector updates the saved calendar', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByLabel('Год', { exact: true }).selectOption('2028');
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
  await expect.poll(() => latestDraftText(page)).toContain('2028');
  await page.getByLabel('Год', { exact: true }).selectOption('2029');
  await expect.poll(() => latestDraftText(page)).toContain('2029');
});

test('wizard goes through type, size, photos and preview', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Тип и размер' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Выберите размер' }).first()).toBeVisible();
  await expect(page.getByText(/A6, вертикальный/).first()).toBeVisible();
  await expect(page.getByText(/A5, вертикальный/).first()).toBeVisible();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Дни рождения и надписи' }).click();
  const birthdays = page.locator('details', { hasText: 'Дни рождения' });
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await birthdays.getByLabel('Имя').fill('Мама');
  await birthdays.getByLabel('Месяц').selectOption('2');
  await birthdays.getByLabel('День').fill('8');
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByText(/Страница 1 из 14/)).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
});

test('object editor inserts a text object and edits its size', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });

  const objects = page.getByLabel('Выбрать объект');
  await expect(objects).toBeVisible();
  const before = await objects.locator('option').count();
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await page.getByRole('button', { name: 'Текст', exact: true }).first().click();
  await expect.poll(async () => objects.locator('option').count()).toBeGreaterThan(before);
  await expect(page.getByLabel(/Ширина/).first()).toBeVisible();
  await page
    .getByLabel(/^Размер/)
    .first()
    .fill('24');
  await expect(page.getByTestId('page-preview')).toBeVisible();
});

test('text selection on the canvas updates the color range', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });

  const objects = page.getByLabel('Выбрать объект');
  const options = await objects.locator('option').evaluateAll((items) =>
    items.map((item) => ({
      value: (item as HTMLOptionElement).value,
      label: item.textContent ?? '',
    })),
  );
  const textOption = options.find((item) => item.value !== '' && item.label.includes('Текст'));
  expect(textOption).toBeTruthy();
  await objects.selectOption(textOption!.value);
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
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Сгенерировать дизайн' }).click();
  await expect(page.getByText(/Дизайн обновлён:/)).toBeVisible();
  await expect(page.locator('button[aria-pressed="true"]').first()).toBeVisible();
});

test('wizard exports a valid multi-page PDF with trim boxes', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByRole('button', { name: 'Скачать PDF' }).click();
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
  await openPhotosStep(page);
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
  await openPhotosStep(page);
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

test('photo block keeps its size when dragged repeatedly', async ({ page }) => {
  await openPhotosStep(page);
  const row = page.locator('[data-slot-row="month-0"]');
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const pageImage = row.locator('img.object-contain').first();
  const pageBox = await pageImage.boundingBox();
  const overlay = row.locator('div[role="button"][aria-label="Переместить фото"]').first();
  const start = await overlay.boundingBox();
  expect(start).toBeTruthy();
  await page.mouse.click(start!.x + 40, start!.y + 25);
  await page.waitForTimeout(300);

  for (let step = 0; step < 2; step += 1) {
    const box = await overlay.boundingBox();
    expect(box).toBeTruthy();
    const x = box!.x + 40;
    const y = box!.y + 25;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 70, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
  }

  const after = await overlay.boundingBox();
  const container = await pageImage.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { y: rect.y, height: rect.height };
  });
  expect(after).toBeTruthy();
  expect(after!.width).toBeGreaterThan(start!.width * 0.9);
  expect(after!.height).toBeGreaterThan(start!.height * 0.9);
  expect(after!.y).toBeGreaterThan(start!.y);
  expect(after!.y + after!.height).toBeLessThanOrEqual(container.y + container.height + 2);
  expect(pageBox).toBeTruthy();
});

test('photo editor changes the visible part of the photo', async ({ page }) => {
  await openPhotosStep(page);
  const row = page.locator('[data-slot-row="month-0"]');
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const frame = row.getByTestId('slot-crop-frame');
  await expect(frame).toBeVisible({ timeout: 15_000 });
  const before = await frame.boundingBox();
  expect(before).toBeTruthy();
  await row.getByRole('button', { name: 'Редактировать фото' }).click();
  const dialog = page.getByRole('dialog', { name: 'Редактор фото' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await expect(row.getByText('Свой кадр')).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => (await frame.boundingBox())?.width ?? before!.width)
    .toBeLessThan(before!.width * 0.95);
});

test('step 3 photo editor saves a custom crop', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  const photoIndex = await select.evaluate((element) => {
    const options = Array.from((element as HTMLSelectElement).options);
    return options.find((option) => (option.textContent ?? '').includes('Фото'))?.value;
  });
  expect(photoIndex).toBeTruthy();
  await select.selectOption(photoIndex!);
  await page.getByRole('button', { name: 'Редактировать фото' }).click();
  const dialog = page.getByRole('dialog', { name: 'Редактор фото' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Увеличить' }).click();
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Свой кадр')).toBeVisible();
});

test('step 3 layers and keyboard shortcuts', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  const rows = page.locator('[data-layer-row]');
  const initial = await rows.count();
  expect(initial).toBeGreaterThan(0);
  const select = page.getByRole('combobox', { name: 'Выбрать объект' });
  const photoIndex = await select.evaluate((element) => {
    const options = Array.from((element as HTMLSelectElement).options);
    return options.find((option) => (option.textContent ?? '').includes('Фото'))?.value;
  });
  expect(photoIndex).toBeTruthy();
  await select.selectOption(photoIndex!);
  await expect(page.getByText('Выбрано: Фото', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Дублировать' }).click();
  await expect.poll(async () => rows.count()).toBe(initial + 1);
  await page.waitForTimeout(250);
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

test('step 3 layers toggle visibility and lock', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await page.getByRole('button', { name: 'Скрыть', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Показать', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Показать', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Скрыть', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Закрепить', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Открепить', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Открепить', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Закрепить', exact: true }).first()).toBeVisible();
});

test('photo filter preset persists', async ({ page }) => {
  await openPhotosStep(page);
  const row = page.locator('[data-slot-row="month-0"]');
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const openButton = row.getByRole('button', { name: 'Редактировать фото' });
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

test('selected text frame hugs the glyphs', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Настольный/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Евро/ }).first().click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await page
    .getByRole('button', { name: /Семейный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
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
  const rotation = page.getByRole('spinbutton', { name: 'Поворот, °' });
  await rotation.fill('15');
  await rotation.blur();
  await expect
    .poll(async () => (await frame.boundingBox())?.width ?? pageBox!.width)
    .toBeLessThan(pageBox!.width * 0.3);
});

test('preview shows no mojibake separators', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).not.toContain('Р’');
  expect(text).toContain('·');
});

test('reopened project keeps its design style', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: /Пастель/ }).click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await page.goto('/projects/');
  await page.getByRole('button', { name: 'Открыть', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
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
  await expect(page.getByRole('link', { name: 'Создать' })).toBeVisible();
});

test('step 3 preview zooms in and out', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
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
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(page.getByRole('heading', { name: 'Создание календаря' })).toBeVisible();
});

test('project bundle with photos exports and imports back', async ({ page }) => {
  await openPhotosStep(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('upload-all').click(),
  ]);
  await chooser.setFiles([{ name: 'one.png', mimeType: 'image/png', buffer: tinyPng() }]);
  await expect(page.getByText('Фото: 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Далее', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await expect(page.getByText('Фото: 1', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('family style supports holidays on the right note card', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Дни рождения и надписи' }).first().click();
  await page.getByRole('button', { name: 'Добавить праздник' }).click();
  await page.getByRole('textbox', { name: 'Название праздника' }).fill('Новый год');
  await page.waitForTimeout(800);
  await expect(
    page.getByRole('button', { name: 'Перетащить праздники', exact: true }).first(),
  ).toBeVisible();
  await page.locator('[data-slot-row="month-0"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await expect(
    page.getByRole('button', { name: 'Перетащить праздники', exact: true }).first(),
  ).toBeVisible();
});

test('family subtitle and sprigs are separate objects', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button').filter({ hasText: 'Семейный' }).first().click();
  await page.waitForTimeout(800);
  await page.locator('[data-slot-row="month-0"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page
    .getByRole('button', { name: /Перетащить объект: Листья слева/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Листья слева' })).toBeVisible();
  await page
    .getByRole('button', { name: /Перетащить объект: Подзаголовок/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Подзаголовок' })).toBeVisible();
});

test('mobile settings open in a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPhotosStep(page);
  const open = page.getByRole('button', { name: 'Настройки', exact: true });
  await expect(open).toBeVisible();
  await open.click();
  const drawer = page.locator('aside').filter({ hasText: 'Настройки' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Закрыть' }).click();
  await expect(drawer).toBeHidden();
  await expect(open).toBeVisible();
});

test('project file exports and imports back', async ({ page }) => {
  await openPhotosStep(page);
  await page.getByRole('button', { name: 'Далее', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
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
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await page
    .locator('label', { hasText: 'Без полей' })
    .first()
    .locator('input[type=radio]')
    .check();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByRole('button', { name: 'Скачать PDF' }).click();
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
