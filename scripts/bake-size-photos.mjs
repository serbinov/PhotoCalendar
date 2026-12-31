import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { applyRegion, inverseHomography } from './lib/photo-text.mjs';

const [sourceDir, outDir = 'public/landing'] = process.argv.slice(2);
if (!sourceDir) {
  console.error('node scripts/bake-size-photos.mjs <folder with the generated photos> [out]');
  process.exit(1);
}

const YEAR = 2027;
const INK = '#1d1b1b';
const LOCALES = ['ru', 'en'];

/**
 * Paper under the photo in every picture, and where its text sits, in picture pixels.
 * `redraw` lists the languages whose text is printed anew; the others keep the original.
 */
const SOURCES = {
  a3Portrait: {
    file: 'Настенный A3 - вертикальный.jpg',
    quad: [236, 427, 628, 427, 628, 712, 236, 712],
    month: 6,
    title: { at: [432, 460], size: 30, anchor: 'middle' },
    head: { from: [288, 499], to: [576, 499], size: 10.5 },
    rows: { first: [288, 521], last: [288, 663.5], size: 14.5 },
    lines: 'cross',
    redraw: ['ru'],
  },
  a3Landscape: {
    file: 'Настенный A3 - горизонт.jpg',
    quad: [580, 126, 830, 126, 830, 463, 580, 463],
    month: 6,
    title: { at: [703, 163], size: 27, anchor: 'middle' },
    head: { from: [613, 203], to: [792, 203], size: 8.5 },
    rows: { first: [613, 225.5], last: [613, 377], size: 11.5 },
    lines: 'cross',
    redraw: ['ru'],
  },
  a4Portrait: {
    file: 'Настенный A4 - вертикальный.jpg',
    quad: [300, 423, 565, 423, 565, 606, 300, 606],
    month: 6,
    title: { at: [315, 443], size: 17, anchor: 'start' },
    head: { from: [332, 465.5], to: [532, 465.5], size: 6.8 },
    rows: { first: [332, 483.5], last: [332, 579.5], size: 9.5 },
    lines: 'box',
    redraw: ['ru', 'en'],
  },
  desk115: {
    file: 'Перекидной 115x160.jpg',
    quad: [244, 416, 692, 382, 716, 648, 270, 713],
    month: 9,
    title: { at: [275, 442], size: 25, anchor: 'start' },
    year: { at: [668, 412] },
    head: { from: [308, 479], to: [649, 447], size: 12 },
    rows: { first: [309, 510], last: [325, 666], size: 19 },
    lines: 'dash',
    redraw: ['ru'],
  },
  desk210x148: {
    file: 'Перекидной 210x148.jpg',
    quad: [207, 446, 721, 403, 746, 629, 232, 704],
    month: 9,
    title: { at: [239, 468], size: 26, anchor: 'start' },
    year: { at: [698, 430] },
    head: { from: [278, 500], to: [676, 460], size: 12.5 },
    rows: { first: [280, 528], last: [294, 659], size: 19 },
    lines: 'dash',
    redraw: ['ru'],
  },
};

/** Three sizes in one picture: every sheet and its size label are printed anew in both languages. */
const LINEUPS = [
  {
    file: 'Настенный A2-A3-A4.jpg',
    name: 'sizes-flip',
    crop: [180, 20, 960, 640],
    labels: [
      { name: 'A2', size: '420 × 594', x: 420, y: 62, erase: [350, 42, 492, 114] },
      { name: 'A3', size: '297 × 420', x: 726, y: 142, erase: [655, 122, 797, 194] },
      { name: 'A4', size: '210 × 297', x: 977, y: 205, erase: [908, 185, 1046, 257] },
    ],
    sheets: [
      {
        quad: [290, 327, 552, 327, 552, 512, 290, 512],
        skip: [409, 494, 420, 491, 632, 485, 642, 489, 642, 520, 409, 520],
        month: 6,
        title: { at: [305, 342], size: 15, anchor: 'start' },
        head: { from: [321.6, 358.5], to: [521.4, 358.5], size: 7 },
        rows: { first: [321.6, 377], last: [321.6, 465], size: 11 },
        lines: 'box',
      },
      {
        quad: [623, 369, 830, 369, 830, 512, 623, 512],
        skip: [610, 482, 641, 482, 646, 520, 610, 520],
        month: 6,
        title: { at: [634, 382], size: 12.5, anchor: 'start' },
        head: { from: [647, 395.5], to: [805, 395.5], size: 5.8 },
        rows: { first: [647, 411], last: [647, 487], size: 9 },
        lines: 'box',
      },
      {
        quad: [898, 400, 1058, 400, 1058, 512, 898, 512],
        month: 6,
        title: { at: [907, 409], size: 10.5, anchor: 'start' },
        head: { from: [917, 420], to: [1039, 420], size: 4.8 },
        rows: { first: [917, 432.5], last: [917, 494], size: 7.5 },
        lines: 'box',
      },
    ],
  },
  {
    file: 'Перекидной 3 размера.jpg',
    name: 'sizes-desk',
    crop: [440, 92, 870, 580],
    labels: [
      { size: '210 × 148', x: 572, y: 372, erase: [478, 346, 668, 388] },
      { size: '210 × 99', x: 844, y: 424, erase: [756, 396, 934, 438] },
      { size: '115 × 160', x: 1076, y: 342, erase: [984, 316, 1168, 358] },
    ],
    sheets: [
      {
        quad: [575, 436, 687, 436, 687, 576, 575, 576],
        month: 6,
        title: { at: [630, 454], size: 13.5, anchor: 'middle' },
        head: { from: [588, 472], to: [672, 472], size: 6 },
        rows: { first: [588, 487], last: [588, 548], size: 8.8 },
        lines: 'none',
      },
      {
        quad: [848, 485, 957, 485, 957, 576, 848, 576],
        month: 6,
        title: { at: [902, 494], size: 11, anchor: 'middle' },
        head: { from: [862, 508], to: [943, 508], size: 5.4 },
        rows: { first: [862, 519], last: [862, 563], size: 7.8 },
        lines: 'none',
      },
      {
        quad: [1006, 490, 1132, 494, 1128, 583, 1000, 574],
        month: 6,
        title: { at: [1067, 500], size: 11, anchor: 'middle' },
        head: { from: [1020, 511], to: [1112, 516], size: 5.4 },
        rows: { first: [1019, 522], last: [1016, 563], size: 7.8 },
        lines: 'none',
      },
    ],
  },
  {
    file: 'Постер A0-A1-A2.jpg',
    name: 'sizes-poster',
    crop: [250, 2, 870, 580],
    labels: [
      { name: 'A0', size: '841 × 1189', x: 453, y: 28, erase: [398, 20, 508, 70] },
      { name: 'A1', size: '594 × 841', x: 722, y: 109, erase: [670, 101, 774, 151] },
      { name: 'A2', size: '420 × 594', x: 940, y: 179, erase: [888, 171, 992, 220] },
    ],
    sheets: [
      {
        quad: [331, 267, 578, 267, 578, 448, 331, 448],
        year: true,
        keep: { box: [331, 375, 416, 448], test: (red, green, blue) => red - blue > 22 },
      },
      { quad: [627, 308, 820, 308, 820, 448, 627, 448], year: true },
      { quad: [869, 344, 1015, 344, 1015, 448, 869, 448], year: true },
    ],
  },
];

/** Desk photos: only the part around the calendar and the mug. */
const DESK = [
  { source: 'desk115', name: 'desk-115x160', crop: [90, 40, 1000, 750] },
  { source: 'desk210x148', name: 'desk-210x148', crop: [90, 40, 1000, 750] },
];

/** Every wall calendar hangs in one room, so all sizes keep one millimetre scale. */
const ROOM = {
  source: 'a3Landscape',
  /** The calendar with its shadow, hook and rings. */
  hole: [236, 50, 900, 499],
  mm: 515 / 420,
  above: 150,
  width: 1152,
  height: 864,
  centre: { x: 576, y: 340 },
};

const WALL = [
  {
    source: 'a3Portrait',
    name: 'wall-a3-portrait',
    box: [190, 66, 676, 752],
    sheet: [233, 112, 631, 717],
    widthMm: 297,
  },
  {
    source: 'a4Portrait',
    name: 'wall-a4-portrait',
    box: [260, 186, 606, 646],
    sheet: [297, 222, 567, 610],
    widthMm: 210,
  },
];

function monthName(month, locale) {
  const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(YEAR, month, 1)),
  );
  return name[0].toUpperCase() + name.slice(1);
}

const weekday = (index, locale) =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2027, 0, 4 + index)))
    .toUpperCase();

/** The month as an SVG in the flat coordinates of the paper. */
function monthArt(source, locale) {
  const [x0, y0, x1, y1, , , x3, y3] = source.quad;
  const w = Math.hypot(x1 - x0, y1 - y0);
  const h = Math.hypot(x3 - x0, y3 - y0);
  const map = inverseHomography(source.quad);
  const flat = ([x, y]) => {
    const [u, v] = map(x, y);
    return [u * w, v * h];
  };
  const { title, year, head, rows, lines, month } = source;
  const [firstX, headY] = flat(head.from);
  const [lastX] = flat(head.to);
  const [, rowY] = flat(rows.first);
  const [, lastRowY] = flat(rows.last);
  const colW = (lastX - firstX) / 6;
  const rowH = (lastRowY - rowY) / 4;
  const text = (x, y, size, value, anchor = 'middle') =>
    `<text x="${x}" y="${y + size * 0.36}" font-size="${size}" text-anchor="${anchor}">${value}</text>`;
  const headSize = Math.min(head.size, colW / (locale === 'en' ? 3 : 2));
  const stroke = Math.max(0.5, rows.size * 0.05);
  const line = (ax, ay, bx, by) =>
    `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#a5a19e" stroke-width="${stroke}"/>`;
  const left = firstX - colW / 2;
  const right = lastX + colW / 2;
  const top = rowY - rowH / 2;
  const parts = [];
  const [titleX, titleY] = flat(title.at);
  parts.push(text(titleX, titleY, title.size, monthName(month, locale), title.anchor));
  if (year) parts.push(text(flat(year.at)[0], titleY, title.size, YEAR, 'end'));
  for (let col = 0; col < 7; col += 1)
    parts.push(text(firstX + colW * col, headY, headSize, weekday(col, locale)));
  const lead = (new Date(Date.UTC(YEAR, month, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(YEAR, month + 1, 0)).getUTCDate();
  for (let day = 1; day <= total; day += 1) {
    const cell = lead + day - 1;
    parts.push(
      text(firstX + colW * (cell % 7), rowY + rowH * Math.floor(cell / 7), rows.size, day),
    );
  }
  const last = lines === 'box' ? 5 : lines === 'none' ? -1 : 4;
  for (let row = lines === 'cross' ? 1 : 0; row <= last; row += 1) {
    const y = top + rowH * row;
    if (lines === 'dash')
      for (let col = 0; col < 7; col += 1)
        parts.push(line(left + colW * (col + 0.05), y, left + colW * (col + 0.95), y));
    else parts.push(line(left, y, right, y));
  }
  if (lines === 'box' || lines === 'cross')
    for (let col = lines === 'box' ? 0 : 1; col <= (lines === 'box' ? 7 : 6); col += 1)
      parts.push(line(left + colW * col, top, left + colW * col, top + rowH * 5));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${INK}" font-family="M" font-weight="500">${parts.join('')}</svg>`;
}

/** Twelve small months for a poster. */
function yearArt({ quad }, locale) {
  const w = quad[2] - quad[0];
  const h = quad[7] - quad[1];
  const pad = w * 0.045;
  const gap = w * 0.055;
  const cellW = (w - pad * 2 - gap * 3) / 4;
  const cellH = (h - pad * 1.4) / 3;
  const title = cellW * 0.17;
  const date = cellW * 0.105;
  const rowH = (cellH * 0.88 - title * 1.4) / 6;
  const parts = [];
  for (let month = 0; month < 12; month += 1) {
    const x = pad + (month % 4) * (cellW + gap);
    const y = pad + Math.floor(month / 4) * cellH;
    parts.push(
      `<text x="${x + cellW / 2}" y="${y + title * 0.8}" font-size="${title}" font-weight="700" text-anchor="middle">${monthName(month, locale)}</text>`,
    );
    const lead = (new Date(Date.UTC(YEAR, month, 1)).getUTCDay() + 6) % 7;
    const total = new Date(Date.UTC(YEAR, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= total; day += 1) {
      const cell = lead + day - 1;
      parts.push(
        `<text x="${x + (cellW / 7) * ((cell % 7) + 0.5)}" y="${y + title * 1.4 + rowH * (Math.floor(cell / 7) + 0.7)}" font-size="${date}" text-anchor="middle">${day}</text>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${INK}" font-family="M" font-weight="600">${parts.join('')}</svg>`;
}

function labelArt({ width, height }, labels, locale) {
  const unit = locale === 'ru' ? 'мм' : 'mm';
  const text = (x, y, size, weight, value) =>
    `<text x="${x}" y="${y + size * 0.36}" font-size="${size}" font-weight="${weight}">${value}</text>`;
  const parts = labels.map(({ name, size, x, y }) =>
    name
      ? text(x, y, 34, 700, name) + text(x, y + 29, 21, 500, `${size} ${unit}`)
      : text(x, y, 25, 500, `${size} ${unit}`),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" fill="#3a3735" font-family="M" text-anchor="middle">${parts.join('')}</svg>`;
}

/** Smooth wall with its own fine texture in place of a printed label. */
async function eraseLabel(photo, box) {
  const [x0, y0, x1, y1] = box;
  const wall = await bareWall(photo, box);
  const random = (x, y) => {
    const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return (value - Math.floor(value) - 0.5) * 3;
  };
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1)
      for (let c = 0; c < 3; c += 1)
        photo.data[(y * photo.width + x) * 3 + c] = Math.max(
          0,
          Math.min(255, Math.round(wall(x, y, c) + random(x, y))),
        );
}

/** Puts back what stands in front of the sheet, such as dried grass. */
function restore(photo, source, { box: [x0, y0, x1, y1], test }) {
  const at = (x, y, c) => source[(y * photo.width + x) * 3 + c];
  const front = (x, y) => (test(at(x, y, 0), at(x, y, 1), at(x, y, 2)) ? 1 : 0);
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      let share = 0;
      for (let j = -1; j <= 1; j += 1)
        for (let i = -1; i <= 1; i += 1) share += front(x + i, y + j);
      const alpha = Math.min(1, share / 5);
      for (let c = 0; c < 3; c += 1) {
        const k = (y * photo.width + x) * 3 + c;
        photo.data[k] = Math.round(photo.data[k] * (1 - alpha) + source[k] * alpha);
      }
    }
}

/** Colour of the bare wall inside a box, stretched smoothly from its border. */
async function bareWall({ data, width, height }, [x0, y0, x1, y1]) {
  const cell = 4;
  const soft = await sharp(data, { raw: { width, height, channels: 3 } })
    .blur(5)
    .raw()
    .toBuffer();
  const cw = Math.ceil((x1 - x0) / cell) + 1;
  const ch = Math.ceil((y1 - y0) / cell) + 1;
  const planes = [0, 1, 2].map((c) => {
    const v = new Float32Array(cw * ch);
    const at = (i, j) =>
      soft[
        (Math.min(height - 1, y0 + j * cell) * width + Math.min(width - 1, x0 + i * cell)) * 3 + c
      ];
    for (let j = 0; j < ch; j += 1)
      for (let i = 0; i < cw; i += 1) {
        const a = i / (cw - 1);
        v[j * cw + i] = at(0, j) * (1 - a) + at(cw - 1, j) * a;
      }
    for (let i = 0; i < cw; i += 1) {
      v[i] = at(i, 0);
      v[(ch - 1) * cw + i] = at(i, ch - 1);
    }
    for (let step = 0; step < 900; step += 1)
      for (let j = 1; j < ch - 1; j += 1)
        for (let i = 1; i < cw - 1; i += 1) {
          const k = j * cw + i;
          v[k] += 1.85 * ((v[k - 1] + v[k + 1] + v[k - cw] + v[k + cw]) / 4 - v[k]);
        }
    return v;
  });
  return (x, y, c) => {
    const fx = Math.min(cw - 1.001, Math.max(0, (x - x0) / cell));
    const fy = Math.min(ch - 1.001, Math.max(0, (y - y0) / cell));
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const [a, b] = [fx - i, fy - j];
    const v = planes[c];
    const row = (r) => v[r * cw + i] * (1 - a) + v[r * cw + i + 1] * a;
    return row(j) * (1 - b) + row(j + 1) * b;
  };
}

/** The room without its calendar, with more wall above. */
async function emptyRoom(photo) {
  const { width } = photo;
  const [x0, y0, x1, y1] = ROOM.hole;
  const wall = await bareWall(photo, ROOM.hole);
  const soft = await sharp(photo.data, { raw: { width, height: photo.height, channels: 3 } })
    .blur(5)
    .raw()
    .toBuffer();
  const clean = Buffer.from(photo.data);
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      const from = (y * width + ((x - x0) % 200) + 20) * 3;
      const edge = Math.min(1, Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y) / 12);
      for (let c = 0; c < 3; c += 1) {
        const k = (y * width + x) * 3 + c;
        const value = wall(x, y, c) + (photo.data[from + c] - soft[from + c]);
        clean[k] = Math.max(0, Math.min(255, clean[k] * (1 - edge) + value * edge));
      }
    }
  const room = Buffer.alloc(ROOM.width * ROOM.height * 3);
  for (let y = 0; y < ROOM.height; y += 1) {
    const from = y < ROOM.above ? ROOM.above - 1 - y : y - ROOM.above;
    clean.copy(room, y * width * 3, from * width * 3, (from + 1) * width * 3);
  }
  return room;
}

/** Hangs a calendar on the empty wall: paper as it is, shadows moved to the new wall. */
async function hang(room, photo, { box, sheet, widthMm }) {
  const [x0, y0, x1, y1] = box;
  const wall = await bareWall(photo, box);
  const w = x1 - x0;
  const h = y1 - y0;
  const scale = (widthMm * ROOM.mm) / (sheet[2] - sheet[0]);
  const W = Math.round(w * scale);
  const H = Math.round(h * scale);
  const raw = { raw: { width: w, height: h, channels: 3 } };
  const crop = Buffer.alloc(w * h * 3);
  const bare = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      for (let c = 0; c < 3; c += 1) {
        const k = (y * w + x) * 3 + c;
        crop[k] = photo.data[((y + y0) * photo.width + x + x0) * 3 + c];
        bare[k] = Math.round(wall(x + x0, y + y0, c));
      }
  const resize = (data) =>
    sharp(data, raw).resize(W, H, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const [small, smallBare] = await Promise.all([resize(crop), resize(bare)]);
  const left = Math.round(ROOM.centre.x - ((sheet[0] + sheet[2]) / 2 - x0) * scale);
  const top = Math.round(ROOM.centre.y - ((sheet[1] + sheet[3]) / 2 - y0) * scale);
  const out = Buffer.from(room);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const px = x / scale + x0;
      const py = y / scale + y0;
      const paper = px >= sheet[0] && px <= sheet[2] && py >= sheet[1] && py <= sheet[3];
      const fade = Math.min(1, Math.min(x, W - 1 - x, y, H - 1 - y) / 14);
      const [X, Y] = [x + left, y + top];
      if (X < 0 || Y < 0 || X >= ROOM.width || Y >= ROOM.height) continue;
      for (let c = 0; c < 3; c += 1) {
        const from = (y * W + x) * 3 + c;
        const to = (Y * ROOM.width + X) * 3 + c;
        const value = paper ? small[from] : out[to] + (small[from] - smallBare[from]) * fade;
        out[to] = Math.max(0, Math.min(255, Math.round(value)));
      }
    }
  return out;
}

async function load(file) {
  const { data, info } = await sharp(path.join(sourceDir, file))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function save(image, name, sizes) {
  await Promise.all(
    sizes.map((width) =>
      image
        .clone()
        .resize({ width })
        .webp({ quality: 84 })
        .toFile(path.join(outDir, `${name}-${width}.webp`)),
    ),
  );
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 4 });
const font = (await readFile('app/fonts/montserrat.woff2')).toString('base64');
/** Draws an SVG with the calendar font at four times its size. */
async function draw(svg, transparent = false) {
  await page.setContent(
    `<style>@font-face{font-family:M;src:url(data:font/woff2;base64,${font});font-weight:100 900}body{margin:0;background:${transparent ? 'none' : '#fff'}}svg{display:block}text{font-variant-numeric:lining-nums}</style>${svg}`,
  );
  await page.evaluate(() => document.fonts.ready);
  return page.locator('svg').screenshot({ omitBackground: transparent });
}

const photos = {};
for (const locale of LOCALES)
  for (const [id, source] of Object.entries(SOURCES)) {
    const photo = await load(source.file);
    if (source.redraw.includes(locale)) {
      const art = await draw(monthArt(source, locale));
      await applyRegion(photo, { quad: source.quad, radius: 9 }, art);
    }
    photos[`${id}-${locale}`] = photo;
  }
const lineups = [];
for (const locale of LOCALES)
  for (const { file, name, crop, labels, sheets } of LINEUPS) {
    const photo = await load(file);
    const source = Buffer.from(photo.data);
    for (const sheet of sheets) {
      const art = await draw(sheet.year ? yearArt(sheet, locale) : monthArt(sheet, locale));
      await applyRegion(photo, { quad: sheet.quad, skip: sheet.skip, radius: 9 }, art);
      if (sheet.keep) restore(photo, source, sheet.keep);
    }
    for (const label of labels) await eraseLabel(photo, label.erase);
    const text = await draw(labelArt(photo, labels, locale), true);
    lineups.push({ photo, text, crop, name: `${name}-${locale}` });
  }
await browser.close();

for (const locale of LOCALES) {
  const room = await emptyRoom(photos[`${ROOM.source}-${locale}`]);
  await Promise.all([
    ...WALL.map(async (item) => {
      const data = await hang(room, photos[`${item.source}-${locale}`], item);
      const raw = { width: ROOM.width, height: ROOM.height, channels: 3 };
      await save(sharp(data, { raw }), `${item.name}-${locale}`, [480, ROOM.width]);
    }),
    ...DESK.map(async ({ source, name, crop: [left, top, width, height] }) => {
      const { data, width: W, height: H } = photos[`${source}-${locale}`];
      const image = sharp(data, { raw: { width: W, height: H, channels: 3 } });
      await save(image.extract({ left, top, width, height }), `${name}-${locale}`, [480, width]);
    }),
  ]);
}

await Promise.all(
  lineups.map(async ({ photo, text, crop: [left, top, width, height], name }) => {
    const raw = { width: photo.width, height: photo.height, channels: 3 };
    const label = await sharp(text).resize(photo.width, photo.height).png().toBuffer();
    const flat = await sharp(photo.data, { raw })
      .composite([{ input: label }])
      .png()
      .toBuffer();
    await save(sharp(flat).extract({ left, top, width, height }), name, [480, width]);
  }),
);
