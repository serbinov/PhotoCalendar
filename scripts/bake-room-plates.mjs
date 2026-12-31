import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [sourceDir, outDir = 'public/landing'] = process.argv.slice(2);
if (!sourceDir) {
  console.error('node scripts/bake-room-plates.mjs <folder with image_1..6.png> [out]');
  process.exit(1);
}

const CELL = 4;

/** Repeatable random numbers so every run gives the same picture. */
function randomizer(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Covers the photo with overlapping soft-edged samples of a clean patch. */
function quilt(source, blurred, W, H, [px, py, pw, ph], [tw, th]) {
  const random = randomizer(7);
  const sum = new Float32Array(W * H * 3);
  const power = new Float32Array(W * H);
  for (let y = -th; y < H; y += th / 3)
    for (let x = -tw; x < W; x += tw / 3) {
      const ox = Math.floor(px + random() * (pw - tw));
      const oy = Math.floor(py + random() * (ph - th));
      const left = Math.floor(x + random() * 8);
      const top = Math.floor(y + random() * 4);
      for (let j = 0; j < th; j += 1)
        for (let i = 0; i < tw; i += 1) {
          const X = left + i;
          const Y = top + j;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const a =
            (Math.sin((Math.PI * (i + 0.5)) / tw) * Math.sin((Math.PI * (j + 0.5)) / th)) ** 3;
          const from = ((oy + j) * W + ox + i) * 3;
          const to = Y * W + X;
          for (let c = 0; c < 3; c += 1)
            sum[to * 3 + c] += a * (source[from + c] - blurred[from + c]);
          power[to] += a * a;
        }
    }
  for (let k = 0; k < power.length; k += 1)
    for (let c = 0; c < 3; c += 1) sum[k * 3 + c] /= Math.sqrt(power[k]) || 1;
  return sum;
}

/**
 * Removes an object from a photo: every zone of the hole gets a smooth membrane
 * stretched from its own border, then fine texture copied from a clean patch.
 */
async function removeObject({ file, name, box, zones, keep, haze, feather = 0 }) {
  const { data, info } = await sharp(path.join(sourceDir, file))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const raw = { raw: { width: W, height: H, channels: 3 } };
  const source = Buffer.from(data);
  const blurred = new Map();
  for (const zone of zones)
    if (!blurred.has(zone.detail))
      blurred.set(zone.detail, await sharp(source, raw).blur(zone.detail).raw().toBuffer());
  const smooth = blurred.get(zones[0].detail);
  const images = await Promise.all(zones.map((zone) => zone.image?.(source, raw)));
  const textures = zones.map((zone) =>
    zone.patch ? quilt(source, blurred.get(zone.detail), W, H, zone.patch, zone.tile) : null,
  );

  const light = (x, y) => {
    const k = (y * W + x) * 3;
    return (source[k] + source[k + 1] + source[k + 2]) / 3;
  };
  const isHole = (x, y) =>
    x >= box[0] && y >= box[1] && x < box[2] && y < box[3] && !keep?.(x, y, light);

  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  const zoneOf = (x, y) => zones.findIndex((zone) => zone.test(x, y));
  const cellZone = new Int8Array(cw * ch);
  const cellHole = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y += 1)
    for (let x = 0; x < cw; x += 1) {
      cellZone[y * cw + x] = zoneOf(x * CELL + 2, y * CELL + 2);
      for (let j = -3; j < CELL + 3 && !cellHole[y * cw + x]; j += 1)
        for (let i = -3; i < CELL + 3; i += 1)
          if (isHole(x * CELL + i, y * CELL + j)) {
            cellHole[y * cw + x] = 1;
            break;
          }
    }

  const membranes = zones.map((_, index) =>
    [0, 1, 2].map((c) => {
      const v = new Float32Array(cw * ch);
      let sum = 0;
      let count = 0;
      for (let k = 0; k < v.length; k += 1) {
        if (cellHole[k] || cellZone[k] !== index) continue;
        const x = Math.min(W - 1, (k % cw) * CELL + 2);
        const y = Math.min(H - 1, Math.floor(k / cw) * CELL + 2);
        v[k] = smooth[(y * W + x) * 3 + c];
        sum += v[k];
        count += 1;
      }
      const mean = sum / count;
      const open = (k) => cellHole[k] || cellZone[k] !== index;
      for (let k = 0; k < v.length; k += 1) if (open(k)) v[k] = mean;
      for (let step = 0; step < 1200; step += 1)
        for (let y = 1; y < ch - 1; y += 1)
          for (let x = 1; x < cw - 1; x += 1) {
            const k = y * cw + x;
            if (!open(k)) continue;
            v[k] += 1.85 * ((v[k - 1] + v[k + 1] + v[k - cw] + v[k + cw]) / 4 - v[k]);
          }
      return v;
    }),
  );
  const sample = (v, x, y) => {
    const fx = Math.min(cw - 1.001, Math.max(0, (x - 2) / CELL));
    const fy = Math.min(ch - 1.001, Math.max(0, (y - 2) / CELL));
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const a = fx - i;
    const b = fy - j;
    const row = (r) => v[r * cw + i] * (1 - a) + v[r * cw + i + 1] * a;
    return row(j) * (1 - b) + row(j + 1) * b;
  };

  const flat = Buffer.alloc(W * H);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) flat[y * W + x] = isHole(x, y) ? 255 : 0;
  const soft = await sharp(flat, { raw: { width: W, height: H, channels: 1 } })
    .blur(3)
    .extractChannel(0)
    .raw()
    .toBuffer();

  for (let y = Math.max(0, box[1] - 8); y < Math.min(H, box[3] + 8); y += 1)
    for (let x = Math.max(0, box[0] - 8); x < Math.min(W, box[2] + 8); x += 1) {
      const fade = feather ? Math.min(1, Math.max(0, (box[2] - x) / feather)) : 1;
      const alpha = Math.min(1, soft[y * W + x] / 127) * fade;
      if (alpha <= 0.02) continue;
      const weights = zones.map((zone) => zone.weight?.(x, y) ?? 1);
      for (let c = 0; c < 3; c += 1) {
        let value = 0;
        zones.forEach((zone, index) => {
          if (weights[index] <= 0) return;
          const image = images[index];
          if (image) {
            value += weights[index] * image[(y * W + x) * 3 + c];
            return;
          }
          const texture = textures[index]?.[(y * W + x) * 3 + c] ?? 0;
          const detail = texture * (zone.gain?.(x, y) ?? 1);
          value += weights[index] * (sample(membranes[index][c], x, y) + detail);
        });
        const k = (y * W + x) * 3 + c;
        data[k] = Math.max(0, Math.min(255, Math.round(source[k] * (1 - alpha) + value * alpha)));
      }
    }

  if (haze) {
    const far = await sharp(data, raw).blur(24).raw().toBuffer();
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const alpha = haze(x, y);
        if (alpha <= 0) continue;
        const k = (y * W + x) * 3;
        for (let c = 0; c < 3; c += 1)
          data[k + c] = Math.round(data[k + c] * (1 - alpha) + far[k + c] * alpha);
      }
  }

  for (const width of [640, 1200])
    await sharp(data, raw)
      .resize({ width })
      .webp({ quality: 82 })
      .toFile(path.join(outDir, `${name}-${width}.webp`));
}

const everywhere = () => true;
const tableEdge = (x) => 497 - ((x - 140) * 130) / 660;
const belowEdge = (x, y) => Math.min(1, Math.max(0, (y - tableEdge(x)) / 14 + 0.5));

/** An out-of-focus room behind the table: the clean strip above the object, mirrored down. */
async function mirroredBackdrop(source, raw, rows, height) {
  const { width } = raw.raw;
  const full = Buffer.from(source);
  for (let y = rows; y < height; y += 1) {
    const turn = (y - rows) % (rows * 2);
    const from = turn < rows ? rows - 1 - turn : turn - rows;
    source.copy(full, y * width * 3, from * width * 3, (from + 1) * width * 3);
  }
  return sharp(full, raw).blur(9).raw().toBuffer();
}

const nearFlower = (x, y, light) => {
  if (x < 906 || y < 330 || y > 520) return false;
  for (let j = -4; j <= 4; j += 2)
    for (let i = -4; i <= 4; i += 2) if (light(x + i, y + j) < 150) return true;
  return false;
};

await mkdir(outDir, { recursive: true });
await Promise.all([
  removeObject({
    file: 'image_4.png',
    name: 'room-wall',
    box: [292, 136, 940, 640],
    zones: [{ test: everywhere, patch: [20, 120, 260, 600], tile: [150, 150], detail: 5 }],
    keep: nearFlower,
  }),
  removeObject({
    file: 'image_6.png',
    name: 'room-poster',
    box: [400, 50, 830, 592],
    zones: [{ test: everywhere, patch: [850, 60, 320, 300], tile: [150, 150], detail: 5 }],
  }),
  removeObject({
    file: 'image_3.png',
    name: 'room-desk',
    box: [-12, 166, 838, 826],
    feather: 52,
    zones: [
      {
        test: (x, y) => y < tableEdge(x),
        weight: (x, y) => 1 - belowEdge(x, y),
        image: (source, raw) => mirroredBackdrop(source, raw, 172, 580),
        detail: 9,
      },
      {
        test: (x, y) => y >= tableEdge(x),
        weight: belowEdge,
        patch: [800, 720, 400, 176],
        tile: [220, 70],
        gain: (x, y) => Math.min(0.75, Math.max(0.1, (y - tableEdge(x)) / 330)),
        detail: 9,
      },
    ],
  }),
]);
