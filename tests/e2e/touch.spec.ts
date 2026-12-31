import { expect, test, type Page } from '@playwright/test';
import { hasHorizontalOverflow, openDownloadStep, openEditorStep } from './helpers';

type Point = [number, number];

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

async function fingers(page: Page) {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const move = async (from: Point[], to: Point[]) => {
    for (let count = 1; count <= from.length; count += 1)
      await send('touchStart', from.slice(0, count));
    for (let i = 1; i <= 10; i += 1) {
      await send(
        'touchMove',
        from.map(([x, y], n): Point => [
          x + ((to[n]![0] - x) * i) / 10,
          y + ((to[n]![1] - y) * i) / 10,
        ]),
      );
      await page.waitForTimeout(16);
    }
    await send('touchEnd', []);
    await page.waitForTimeout(400);
  };
  return {
    drag: (from: Point, to: Point) => move([from], [to]),
    pinch: ([x, y]: Point, from: number, to: number) =>
      move(
        [
          [x - from, y],
          [x + from, y],
        ],
        [
          [x - to, y],
          [x + to, y],
        ],
      ),
  };
}

const sheetWidth = async (page: Page) =>
  (await page.getByTestId('page-preview').boundingBox())!.width;

const center = async (page: Page): Promise<Point> => {
  const box = (await page.getByTestId('canvas-area').boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
};

const undo = (page: Page) => page.getByRole('button', { name: 'Отменить' }).first();

test('two fingers zoom the sheet and leave the photo alone', async ({ page }) => {
  await openEditorStep(page);
  const touch = await fingers(page);
  const before = await sheetWidth(page);
  const middle = await center(page);
  await page.touchscreen.tap(...middle);
  await expect(page.getByTestId('active-frame')).toBeVisible();
  await touch.pinch(middle, 30, 90);
  expect(await sheetWidth(page)).toBeGreaterThan(before * 2);
  await expect(undo(page)).toBeDisabled();
  await touch.pinch(middle, 90, 20);
  expect(Math.round(await sheetWidth(page))).toBe(Math.round(before));
  await expect(undo(page)).toBeDisabled();
});

test('one finger scrolls a zoomed sheet over a large photo', async ({ page }) => {
  await openEditorStep(page);
  const touch = await fingers(page);
  const [x, y] = await center(page);
  await touch.pinch([x, y], 30, 100);
  const scroll = () =>
    page.getByTestId('canvas-area').evaluate((area) => [area.scrollLeft, area.scrollTop]);
  const first = await scroll();
  await touch.drag([x + 60, y + 60], [x - 20, y - 20]);
  await expect.poll(async () => (await scroll())[0]).toBeGreaterThan(first[0]! + 20);
  await expect(page.getByTestId('active-frame')).toHaveCount(0);
  await touch.drag([x, y], [x + 1, y]);
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y + 1);
  const second = await scroll();
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  await expect(page.getByTestId('active-frame')).toHaveCount(1);
  await expect(page.getByTestId('photo-toolbar')).toBeInViewport({ ratio: 1 });
  await touch.drag([x - 40, y - 40], [x + 30, y + 30]);
  await expect.poll(async () => (await scroll())[0]).toBeLessThan(second[0]! - 20);
  await expect(undo(page)).toBeDisabled();
});

test('a selected photo still moves with one finger', async ({ page }) => {
  await openEditorStep(page);
  const touch = await fingers(page);
  const [x, y] = await center(page);
  await page.touchscreen.tap(x, y);
  const before = (await page.getByTestId('active-frame').boundingBox())!;
  await touch.drag([x, y + 20], [x, y + 45]);
  const after = (await page.getByTestId('active-frame').boundingBox())!;
  expect(after.y).toBeGreaterThan(before.y + 10);
  await expect(undo(page)).toBeEnabled();
});

test('a day can be erased and typed again', async ({ page }) => {
  await openEditorStep(page);
  await page.getByTestId('mobile-tabbar').getByRole('button', { name: 'Свойства' }).tap();
  await page.getByRole('button', { name: 'Добавить день рождения' }).tap();
  const day = page.getByRole('spinbutton', { name: 'День' });
  await day.tap();
  await day.press('End');
  await day.press('Backspace');
  await expect(day).toHaveValue('');
  await day.pressSequentially('23');
  await expect(day).toHaveValue('23');
  await day.fill('45');
  await day.blur();
  await expect(day).toHaveValue('31');
});

test('the sheet stays visible while a panel is open', async ({ page }) => {
  await openEditorStep(page);
  const bar = page.getByTestId('mobile-tabbar');
  for (const [name, panel] of [
    ['Фото', 'editor-sidebar'],
    ['Стили', 'editor-sidebar'],
    ['Свойства', 'editor-inspector'],
  ] as const) {
    await bar.getByRole('button', { name }).tap();
    await page.waitForTimeout(300);
    const sheet = (await page.getByTestId('page-preview').boundingBox())!;
    const box = (await page.getByTestId(panel).boundingBox())!;
    expect(sheet.y).toBeGreaterThanOrEqual(0);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(box.y);
    expect(sheet.height).toBeGreaterThan(180);
  }
  await page.getByTestId('editor-inspector').getByTestId('close-panel').tap();
  await expect(page.getByTestId('editor-inspector')).toBeHidden();
});

test('Back closes a panel first and then returns to the previous step', async ({ page }) => {
  await openDownloadStep(page);
  await page.goBack();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('mobile-tabbar').getByRole('button', { name: 'Стили' }).tap();
  await page.goBack();
  await expect(page.getByTestId('editor-sidebar')).toBeHidden();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('format-category-flip')).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('editor')).toBeVisible();
});

test('the free PDF is close to the top of the download step', async ({ page }) => {
  await openDownloadStep(page);
  const button = (await page.getByTestId('export-pdf').boundingBox())!;
  expect(button.y).toBeLessThan(664 * 1.5);
  expect(await hasHorizontalOverflow(page)).toBe(false);
});

for (const [width, height] of [
  [320, 640],
  [360, 640],
  [375, 667],
  [390, 664],
] as const) {
  test(`photo buttons fit the screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openEditorStep(page);
    await page.touchscreen.tap(...(await center(page)));
    const area = (await page.getByTestId('canvas-area').boundingBox())!;
    const bar = (await page.getByTestId('photo-toolbar').boundingBox())!;
    expect(bar.x).toBeGreaterThanOrEqual(area.x);
    expect(bar.x + bar.width).toBeLessThanOrEqual(area.x + area.width);
  });
}

test('a phone on its side shows the whole sheet', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await openEditorStep(page);
  const sheet = (await page.getByTestId('page-preview').boundingBox())!;
  const bar = (await page.getByTestId('mobile-tabbar').boundingBox())!;
  expect(sheet.y).toBeGreaterThanOrEqual(0);
  expect(sheet.y + sheet.height).toBeLessThanOrEqual(bar.y);
});
