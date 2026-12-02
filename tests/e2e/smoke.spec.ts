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
  await expect(page.getByRole('heading', { name: 'Тип и размер' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Выберите размер' })).toBeVisible();
  await expect(page.getByText(/A6, вертикальный/).first()).toBeVisible();
  await expect(page.getByText(/A5, вертикальный/).first()).toBeVisible();
  await page
    .getByRole('button', { name: /A4, вертикальный/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Выберите стиль' })).toBeVisible();
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
  const birthdays = page.locator('details', { hasText: 'Дни рождения' });
  await birthdays.locator('summary').click();
  await birthdays.getByRole('button', { name: 'Добавить' }).click();
  await birthdays.getByLabel('Имя').fill('Мама');
  await birthdays.getByLabel('Месяц').selectOption('2');
  await birthdays.getByLabel('День').fill('8');
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
  await expect(page.getByText(/Страница 1 из 14/)).toBeVisible();
  await expect(page.getByTestId('page-preview')).toBeVisible({ timeout: 45_000 });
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
  await page
    .getByRole('button', { name: /Тёплый дом/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Далее' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ваши фотографии' })).toBeVisible();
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

test('projects page lists saved drafts', async ({ page }) => {
  await page.goto('/projects/');
  await expect(page.getByRole('heading', { name: 'Мои проекты' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Создать' })).toBeVisible();
});
