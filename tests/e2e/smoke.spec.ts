import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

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

test('wizard goes through type, size, style and preview', async ({ page }) => {
  await page.goto('/gallery/');
  await page
    .getByRole('button', { name: /Перекидной/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Выберите размер' })).toBeVisible();
  await expect(page.getByText(/A6, вертикальный/).first()).toBeVisible();
  await expect(page.getByText(/A5, вертикальный/).first()).toBeVisible();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Выберите стиль' })).toBeVisible();
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Дни рождения' })).toBeVisible();
  const birthdays = page.locator('.pcs-card', { hasText: 'Дни рождения' });
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await birthdays.getByLabel('Имя').fill('Мама');
  await birthdays.getByLabel('Месяц').selectOption('2');
  await birthdays.getByLabel('День').fill('8');
  await page.getByRole('button', { name: /Показать варианты/ }).click();
  await expect(page.getByRole('heading', { name: 'Варианты компоновки' })).toBeVisible();
  await expect(page.getByText(/Оценка/).first()).toBeVisible({ timeout: 60_000 });
  await page
    .getByRole('button', { name: /Оценка/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Предпросмотр/ }).click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByText(/Страница 1 из 14/)).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
});

test('events page adds a birthday', async ({ page }) => {
  await page.goto('/events/');
  const nameInput = page.getByLabel('Имя').first();
  await nameInput.fill('Тестовый ДР');
  await page.getByRole('button', { name: 'Добавить' }).first().click();
  await expect(page.getByText('Тестовый ДР').first()).toBeVisible();
});

test('editor builds a project from query params', async ({ page }) => {
  await page.goto('/editor/new/?profile=flip-a4-portrait-wall&year=2027&auto=0');
  await expect(page.getByRole('button', { name: 'Обложка' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Январь' })).toBeVisible();
});

test('editor exports a valid multi-page PDF with trim boxes', async ({ page }) => {
  await page.goto('/editor/new/?profile=flip-a4-portrait-wall&year=2027&auto=0');
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Печатный PDF' }).click();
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
