import sharp from 'sharp';

/** Maps destination pixels back to the unit square of the artwork. */
export function inverseHomography([x0, y0, x1, y1, x2, y2, x3, y3]) {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  const [a, b, c] = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0];
  const [d, e, f] = [y1 - y0 + g * y1, y3 - y0 + h * y3, y0];
  const m = [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f];
  const n = [d * h - e * g, b * g - a * h, a * e - b * d];
  return (x, y) => {
    const w = n[0] * x + n[1] * y + n[2];
    return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
  };
}

function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [points[i], points[i + 1], points[j], points[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function sweep(values, mask, w, h, radius, pick) {
  const pass = (src, stepX, stepY) => {
    const out = new Float32Array(src.length).fill(-1);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        if (!mask[y * w + x]) continue;
        let best = -1;
        for (let k = -radius; k <= radius; k += 1) {
          const nx = x + k * stepX;
          const ny = y + k * stepY;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) continue;
          best = best < 0 ? src[ny * w + nx] : pick(best, src[ny * w + nx]);
        }
        out[y * w + x] = best;
      }
    return out;
  };
  return pass(pass(values, 1, 0), 0, 1);
}

/** Paper colour under the printed text: morphological closing plus a soft blur. */
function paperLight(channel, mask, w, h, radius) {
  const closed = sweep(sweep(channel, mask, w, h, radius, Math.max), mask, w, h, radius, Math.min);
  const mean = (src, stepX, stepY) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        if (!mask[y * w + x]) continue;
        let sum = 0;
        let count = 0;
        for (let k = -9; k <= 9; k += 1) {
          const nx = x + k * stepX;
          const ny = y + k * stepY;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) continue;
          sum += src[ny * w + nx];
          count += 1;
        }
        out[y * w + x] = sum / count;
      }
    return out;
  };
  return mean(mean(mean(mean(closed, 1, 0), 0, 1), 1, 0), 0, 1);
}

export async function applyRegion(photo, region, artPng) {
  let art = sharp(artPng).removeAlpha();
  if (region.blur) art = art.blur(region.blur * 3);
  const { data: ink, info } = await art.raw().toBuffer({ resolveWithObject: true });
  const { quad, skip } = region;
  const xs = quad.filter((_, i) => i % 2 === 0);
  const ys = quad.filter((_, i) => i % 2 === 1);
  const left = Math.floor(Math.min(...xs));
  const top = Math.floor(Math.min(...ys));
  const w = Math.ceil(Math.max(...xs)) - left + 1;
  const h = Math.ceil(Math.max(...ys)) - top + 1;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      mask[y * w + x] =
        inside(quad, x + left, y + top) && !(skip && inside(skip, x + left, y + top)) ? 1 : 0;
  const map = inverseHomography(quad);
  const sample = (u, v, c) => {
    const px = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width)));
    const py = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height)));
    return ink[(py * info.width + px) * 3 + c];
  };
  for (let c = 0; c < 3; c += 1) {
    const channel = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1)
        channel[y * w + x] = photo.data[((y + top) * photo.width + x + left) * 3 + c];
    const light = paperLight(channel, mask, w, h, region.radius);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        if (!mask[y * w + x]) continue;
        let sum = 0;
        for (let sy = 0; sy < 4; sy += 1)
          for (let sx = 0; sx < 4; sx += 1) {
            const [u, v] = map(x + left + (sx + 0.5) / 4, y + top + (sy + 0.5) / 4);
            sum += sample(u, v, c);
          }
        const value = 0.08 + 0.92 * (sum / 16 / 255);
        photo.data[((y + top) * photo.width + x + left) * 3 + c] = Math.round(
          light[y * w + x] * value,
        );
      }
  }
}
