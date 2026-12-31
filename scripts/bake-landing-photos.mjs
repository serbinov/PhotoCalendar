import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { applyRegion } from './lib/photo-text.mjs';

const [sourceDir, outDir = 'public/landing'] = process.argv.slice(2);
if (!sourceDir) {
  console.error('node scripts/bake-landing-photos.mjs <folder with image_1..6.png> [out]');
  process.exit(1);
}

const YEAR = 2027;
const INK = '#2b2627';
const RED = '#8a2c49';
const LOCALES = ['ru', 'en'];

const SCENES = [
  {
    file: 'image_1.png',
    name: 'collection',
    widths: [960, 1600],
    regions: [
      {
        quad: [1062, 74, 1420, 92, 1414, 146, 1058, 126],
        art: posterTitle,
        w: 360,
        h: 56,
        radius: 9,
      },
      {
        quad: [1034, 338, 1366, 388, 1326, 648, 986, 588],
        art: posterGrid,
        w: 340,
        h: 262,
        radius: 9,
        blur: 0.5,
        skip: [1366, 526, 1420, 526, 1420, 700, 1316, 700, 1338, 610],
      },
      {
        quad: [508, 786, 984, 904, 916, 990, 386, 862],
        art: (locale) => sideGrid(5, locale, 0.9),
        w: 530,
        h: 150,
        radius: 11,
        blur: 0.5,
      },
      {
        quad: [1318, 688, 1500, 740, 1482, 846, 1298, 780],
        art: (locale) => monthGrid(10, locale, { lines: false, scale: 0.72 }),
        w: 190,
        h: 104,
        radius: 9,
        blur: 0.9,
      },
    ],
  },
  {
    file: 'image_6.png',
    name: 'year-poster',
    widths: [640, 1200],
    regions: [
      {
        quad: [441, 317, 766, 317, 766, 547, 441, 547],
        art: posterGrid,
        w: 325,
        h: 230,
        radius: 7,
      },
    ],
  },
];

function monthName(month, locale) {
  const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(YEAR, month, 1)),
  );
  return name[0].toUpperCase() + name.slice(1);
}

function weekdays(locale) {
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2027, 0, 4 + i)))
      .toUpperCase(),
  );
}

function cells(month) {
  const lead = (new Date(Date.UTC(YEAR, month, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(YEAR, month + 1, 0)).getUTCDate();
  const rows = Math.ceil((lead + total) / 7);
  return Array.from({ length: rows * 7 }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= total ? day : '';
  });
}

const tone = (i) => (i % 7 > 4 ? `color:${RED}` : '');

function table(month, locale, size, lines) {
  const head = weekdays(locale)
    .map((d, i) => `<b style="font-size:${size * 0.62}px;font-weight:600;${tone(i)}">${d}</b>`)
    .join('');
  const border = lines ? `border-top:.7px solid #a9a19c;` : '';
  const body = cells(month)
    .map((d, i) => `<i style="font-size:${size}px;${border}${tone(i)}">${d}</i>`)
    .join('');
  return `<div class="grid" style="grid-template-rows:${size * 1.35}px;grid-auto-rows:1fr">${head}${body}</div>`;
}

function monthGrid(month, locale, { lines, scale, year }) {
  return `<div style="padding:${11 * scale}px ${22 * scale}px ${10 * scale}px;display:flex;flex-direction:column;height:100%;gap:${5 * scale}px">
    <div style="display:flex;justify-content:space-between;font-size:${19 * scale}px;line-height:1.1;font-weight:500"><span>${monthName(month, locale)}</span>${year ? `<span>${YEAR}</span>` : ''}</div>
    ${table(month, locale, 11.5 * scale, lines)}</div>`;
}

function sideGrid(month, locale, scale) {
  return `<div style="padding:${15 * scale}px ${32 * scale}px ${12 * scale}px;display:grid;grid-template-columns:29% 1fr;height:100%;gap:${10 * scale}px">
    <div style="font-size:${24 * scale}px;line-height:1.1;font-weight:500">${monthName(month, locale)}<div style="font-size:${14 * scale}px;margin-top:${6 * scale}px;color:#6b6263">${YEAR}</div></div>
    ${table(month, locale, 13 * scale, false)}</div>`;
}

function posterGrid(locale) {
  const months = Array.from({ length: 12 }, (_, m) => {
    const days = cells(m)
      .map((d, i) => `<i style="font-size:5.6px;font-weight:600;${tone(i)}">${d}</i>`)
      .join('');
    return `<div style="display:flex;flex-direction:column;gap:2px"><div style="font-size:8.4px;font-weight:700;text-align:center;line-height:1.1">${monthName(m, locale)}</div><div class="grid" style="grid-auto-rows:1fr;height:49px;flex:none;grid-template-rows:repeat(6,1fr)">${days}</div></div>`;
  }).join('');
  return `<div style="padding:9px 15px;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:8px 14px;height:100%">${months}</div>`;
}

function posterTitle(locale) {
  return `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15"><span style="font-size:23px;letter-spacing:2px;font-weight:500">${locale === 'ru' ? 'КАЛЕНДАРЬ' : 'CALENDAR'}</span><span style="font-size:14px">${YEAR}</span></div>`;
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 4 });
const font = (await readFile('app/fonts/montserrat.woff2')).toString('base64');
const artwork = new Map();
for (const scene of SCENES)
  for (const locale of LOCALES)
    for (const [index, region] of scene.regions.entries()) {
      await page.setContent(
        `<style>@font-face{font-family:M;src:url(data:font/woff2;base64,${font});font-weight:100 900}body{margin:0}#art{width:${region.w}px;height:${region.h}px;background:#fff;color:${INK};font-family:M;font-variant-numeric:lining-nums tabular-nums;overflow:hidden}#art *{box-sizing:border-box}.grid{flex:1;display:grid;grid-template-columns:repeat(7,1fr);min-height:0}.grid>*{display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:500;line-height:1}</style><div id="art">${region.art(locale)}</div>`,
      );
      await page.evaluate(() => document.fonts.ready);
      artwork.set(
        `${scene.name}-${locale}-${index}`,
        await page.locator('#art').screenshot({ timeout: 5000 }),
      );
    }
await browser.close();

await Promise.all(
  SCENES.flatMap((scene) =>
    LOCALES.map(async (locale) => {
      const { data, info } = await sharp(path.join(sourceDir, scene.file))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const photo = { data, width: info.width };
      for (const [index, region] of scene.regions.entries())
        await applyRegion(photo, region, artwork.get(`${scene.name}-${locale}-${index}`));
      for (const width of scene.widths)
        await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
          .resize({ width })
          .webp({ quality: 82 })
          .toFile(path.join(outDir, `${scene.name}-${locale}-${width}.webp`));
    }),
  ),
);
