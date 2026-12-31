import type { DrawnShape } from '@/types';
import { brushPolygon } from './brushPath';

/**
 * How a layer is painted: with the node fill (area or a line), with the node
 * stroke colour, or with a translucent shade or highlight.
 */
export type ShapePaint = 'fill' | 'line' | 'edge' | 'shade' | 'light';

export interface ShapeLayer {
  paint: ShapePaint;
  /** Flat x, y lists in the units of the given width and height; filled even-odd. */
  rings: number[][];
  alpha?: number;
  /** Line thickness for `line` and `edge`. */
  width?: number;
}

export const BRUSH_SHAPES = [
  'brush',
  'brushRough',
  'brushDry',
  'brushRound',
  'brushSwoosh',
  'brushDouble',
  'brushWatercolor',
  'brushSplash',
  'brushEdge',
] as const;

export const MARKER_SHAPES = [
  'markerHighlight',
  'markerTwo',
  'markerScribble',
  'markerLoop',
  'markerBox',
  'markerUnderline',
] as const;

export const FIGURE_SHAPES = [
  'slant',
  'trapezoid',
  'hexagon',
  'arrow',
  'cut',
  'leaf',
  'wave',
  'bubble',
] as const;

export const LABEL_SHAPES = [
  'ribbon',
  'banner',
  'ticket',
  'stamp',
  'torn',
  'tag',
  'flag',
  'shadow',
  'double',
  'split',
  'underline',
] as const;

export const BOTANY_SHAPES = ['sprigOlive', 'sprigEucalyptus', 'sprigFern', 'sprigBerry'] as const;

export const HOLIDAY_SHAPES = [
  'holidayTree',
  'holidayHeart',
  'holidayStar',
  'holidayTulip',
  'holidayRocket',
  'holidayEgg',
  'holidaySun',
  'holidayFirework',
  'holidayPumpkin',
  'holidayLeaf',
] as const;

const DRAWN = new Set<string>([
  ...BRUSH_SHAPES,
  ...MARKER_SHAPES,
  ...FIGURE_SHAPES,
  ...LABEL_SHAPES,
  ...BOTANY_SHAPES,
  ...HOLIDAY_SHAPES,
]);

export function isDrawnShape(shape: string): shape is DrawnShape {
  return DRAWN.has(shape);
}

const FRAMED = new Set<string>([
  'outline',
  'markerLoop',
  'markerBox',
  'markerUnderline',
  'underline',
]);

/** Shapes made of lines: the fill is only a light backing, the lines carry the colour. */
export function isFramedShape(shape: string): boolean {
  return FRAMED.has(shape);
}

/** Layers with their final colours, shared by the sheet, the PDF and the shape picker. */
export function paintedLayers(
  shape: DrawnShape,
  w: number,
  h: number,
  paint: { fill: string; stroke: string },
): Array<ShapeLayer & { color: string }> {
  const hasStroke = Boolean(paint.stroke) && paint.stroke !== 'transparent';
  const bare = isFramedShape(shape) && !hasStroke;
  const edge = hasStroke ? paint.stroke : bare ? paint.fill : 'rgba(255, 255, 255, 0.9)';
  const colors: Record<ShapePaint, string> = {
    fill: paint.fill,
    line: paint.fill,
    edge,
    shade: '#000000',
    light: '#ffffff',
  };
  return shapeLayers(shape, w, h)
    .filter((layer) => layer.paint !== 'fill' || (!bare && paint.fill !== 'transparent'))
    .map((layer) => ({ ...layer, color: colors[layer.paint] }));
}

type Random = () => number;

function random(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise in -1..1, the same for every size so resizing does not redraw the shape. */
function noise(rng: Random): (t: number) => number {
  const waves = [1.3, 2.9, 5.3, 9.7].map((frequency) => ({
    frequency: frequency * (0.85 + rng() * 0.3),
    phase: rng() * Math.PI * 2,
    amount: 1 / Math.sqrt(frequency),
  }));
  const total = waves.reduce((sum, wave) => sum + wave.amount, 0);
  return (t) =>
    waves.reduce(
      (sum, wave) => sum + Math.sin(t * wave.frequency * Math.PI * 2 + wave.phase) * wave.amount,
      0,
    ) / total;
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, index) => index / count);

function circle(cx: number, cy: number, r: number, count = 20): number[] {
  return steps(count - 1).flatMap((t) => {
    const angle = (t * (count - 1) * Math.PI * 2) / count;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  });
}

/** Half circle between two points on a vertical edge; `bulge` -1 bends to the left. */
function bite(x: number, cy: number, r: number, down: boolean, bulge: 1 | -1): number[] {
  return steps(10).flatMap((t) => {
    const angle = Math.PI * t;
    const y = cy + (down ? -1 : 1) * Math.cos(angle) * r;
    return [x + bulge * Math.sin(angle) * r, y];
  });
}

function roundRect(x: number, y: number, w: number, h: number, radius: number): number[] {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const corners = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ] as const;
  return corners.flatMap(([cx, cy, start]) =>
    steps(6).flatMap((t) => {
      const angle = ((start + t * 90) * Math.PI) / 180;
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    }),
  );
}

/** Paint stroke with wavy long edges and bristle marks on both ends, or on the right one only. */
function bristleBand(
  rng: Random,
  area: { x: number; y: number; w: number; h: number },
  ragged: number,
  startRagged = ragged,
): number[] {
  const { x, y, w, h } = area;
  const top = noise(rng);
  const bottom = noise(rng);
  const inset = h * 0.07;
  const points: number[] = [];
  for (const t of steps(36))
    points.push(x + startRagged + (w - ragged - startRagged) * t, y + inset + top(t) * inset);
  const teeth = 11;
  for (let index = 0; index < teeth; index += 1) {
    const at = y + inset + ((index + 0.5) / teeth) * (h - inset * 2);
    points.push(x + w - ragged * (index % 2 ? 0.55 + rng() * 0.6 : rng() * 0.5), at);
  }
  for (const t of steps(36).reverse()) {
    points.push(
      x + startRagged + (w - ragged - startRagged) * t,
      y + h - inset + bottom(t) * inset,
    );
  }
  for (let index = teeth - 1; index >= 0; index -= 1) {
    const at = y + inset + ((index + 0.5) / teeth) * (h - inset * 2);
    points.push(x + startRagged * (index % 2 ? 0.55 + rng() * 0.6 : rng() * 0.5), at);
  }
  return points;
}

/** Wobbly capsule: a loaded round brush, a watercolour wash or a drop of paint. */
function blob(
  rng: Random,
  area: { x: number; y: number; w: number; h: number },
  wobble: number,
): number[] {
  const { x, y, w, h } = area;
  const edge = noise(rng);
  const inset = h * wobble;
  const base = roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, h / 2);
  const dense: number[] = [];
  for (let index = 0; index < base.length; index += 2) {
    const nx = base[(index + 2) % base.length]!;
    const ny = base[(index + 3) % base.length]!;
    const px = base[index]!;
    const py = base[index + 1]!;
    const parts = Math.max(1, Math.ceil(Math.hypot(nx - px, ny - py) / Math.max(0.001, h * 0.12)));
    for (let part = 0; part < parts; part += 1) {
      dense.push(px + ((nx - px) * part) / parts, py + ((ny - py) * part) / parts);
    }
  }
  const count = dense.length / 2;
  return dense.map((value, index) => {
    const shift = edge(Math.floor(index / 2) / count) * inset;
    return index % 2
      ? value + Math.sign(value - (y + h / 2)) * shift
      : value +
          Math.sign(value - (x + w / 2)) * shift * (value < x + h || value > x + w - h ? 1 : 0);
  });
}

function wobblyLine(
  rng: Random,
  from: [number, number],
  to: [number, number],
  amount: number,
): number[] {
  const wave = noise(rng);
  const length = Math.max(0.001, Math.hypot(to[0] - from[0], to[1] - from[1]));
  const nx = -(to[1] - from[1]) / length;
  const ny = (to[0] - from[0]) / length;
  return steps(24).flatMap((t) => {
    const shift = wave(t * 0.6) * amount;
    return [
      from[0] + (to[0] - from[0]) * t + nx * shift,
      from[1] + (to[1] - from[1]) * t + ny * shift,
    ];
  });
}

const area = (rings: number[][], alpha?: number): ShapeLayer => ({
  paint: 'fill',
  rings,
  ...(alpha !== undefined ? { alpha } : {}),
});

/** A pointed leaf cut along its vein into two halves, like in a linocut. */
function veinedLeaf(
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  round: number,
): number[][] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const at = (along: number, across: number) => [
    x + cos * along - sin * across,
    y + sin * along + cos * across,
  ];
  const side = (t: number) => (width / 2) * Math.sin(Math.PI * t ** round);
  const gap = width * 0.035;
  return [-1, 1].map((sign) => [
    ...steps(14).flatMap((t) => at(length * t, sign * Math.max(gap, side(t)))),
    ...at(length, sign * gap),
    ...at(length * 0.06, sign * gap),
  ]);
}

const SPRIG = { w: 50, h: 100 };

/** Upright branch drawn in a 1:2 box and stretched to the frame. */
function sprig(shape: (typeof BOTANY_SHAPES)[number], w: number, h: number): ShapeLayer[] {
  const stemX = (t: number) => 25 + Math.sin(t * 2.6 + 0.2) * 5 - 2;
  const stemY = (t: number) => 98 - t * 84;
  const thick = (t: number) => 0.85 * (1 - t * 0.7);
  const rings: number[][] = [
    [
      ...steps(24).flatMap((t) => [stemX(t) - thick(t), stemY(t)]),
      ...steps(24)
        .reverse()
        .flatMap((t) => [stemX(t) + thick(t), stemY(t)]),
    ],
  ];
  const up = -Math.PI / 2;
  const leafAt = (
    t: number,
    side: 1 | -1 | 0,
    spread: number,
    length: number,
    width: number,
    round = 0.8,
  ) => rings.push(...veinedLeaf(stemX(t), stemY(t), up + side * spread, length, width, round));
  if (shape === 'sprigOlive') {
    for (let index = 0; index < 9; index += 1) {
      const t = 0.16 + index * 0.095;
      const size = 1 - index * 0.055;
      leafAt(t, index % 2 ? 1 : -1, 0.85 - index * 0.03, 23 * size, 6.4 * size);
      if (index % 3 === 1) leafAt(t + 0.03, index % 2 ? -1 : 1, 0.7, 18 * size, 5.4 * size);
    }
    leafAt(1, 0, 0, 13, 4.6);
  }
  if (shape === 'sprigEucalyptus') {
    for (let index = 0; index < 7; index += 1) {
      const t = 0.16 + index * 0.122;
      const size = 1 - index * 0.09;
      leafAt(t, -1, 1.25 - index * 0.06, 17 * size, 10.5 * size, 0.95);
      leafAt(t + 0.05, 1, 1.25 - index * 0.06, 17 * size, 10.5 * size, 0.95);
    }
    leafAt(1, 0, 0, 9, 6, 0.92);
  }
  if (shape === 'sprigFern') {
    for (let index = 0; index < 17; index += 1) {
      const t = 0.1 + index * 0.053;
      const size = Math.sin(Math.PI * (0.24 + 0.72 * (index / 17)));
      leafAt(t, -1, 1.15 - index * 0.02, 21 * size + 2, 4.4 * size + 0.6);
      leafAt(t, 1, 1.15 - index * 0.02, 21 * size + 2, 4.4 * size + 0.6);
    }
    leafAt(1, 0, 0, 8, 2.4);
  }
  if (shape === 'sprigBerry') {
    for (let index = 0; index < 6; index += 1) {
      const t = 0.14 + index * 0.14;
      const size = 1 - index * 0.08;
      const side = index % 2 ? 1 : -1;
      leafAt(t, side, 0.8, 22 * size, 9.6 * size, 0.72);
      const reach = 13 * size;
      const angle = up - side * 0.75;
      const bx = stemX(t + 0.05) + Math.cos(angle) * reach;
      const by = stemY(t + 0.05) + Math.sin(angle) * reach;
      const nx = -Math.sin(angle) * 0.35;
      const ny = Math.cos(angle) * 0.35;
      const sx = stemX(t + 0.05);
      const sy = stemY(t + 0.05);
      rings.push(
        [sx - nx, sy - ny, bx - nx, by - ny, bx + nx, by + ny, sx + nx, sy + ny],
        circle(bx, by, 2.5 * size + 0.5),
      );
    }
    leafAt(1, 0, 0, 13, 5.4, 0.72);
  }
  return rings.map((ring) =>
    area([ring.map((value, index) => (index % 2 ? (value * h) / SPRIG.h : (value * w) / SPRIG.w))]),
  );
}

/** Closed outline through cubic curves: a start point, then two handles and an end for each. */
function curved(start: [number, number], ...curves: number[][]): number[] {
  let [x, y] = start;
  const points: number[] = [x, y];
  for (const [ax, ay, bx, by, ex, ey] of curves as Array<
    [number, number, number, number, number, number]
  >) {
    for (const t of steps(14).slice(1)) {
      const s = 1 - t;
      points.push(
        s ** 3 * x + 3 * s * s * t * ax + 3 * s * t * t * bx + t ** 3 * ex,
        s ** 3 * y + 3 * s * s * t * ay + 3 * s * t * t * by + t ** 3 * ey,
      );
    }
    [x, y] = [ex, ey];
  }
  return points;
}

/** Tapered strokes around a centre: sun beams and sparks. */
function rays(count: number, from: number, to: number, width: number, turn = 0): number[][] {
  return steps(count - 1).map((t) => {
    const angle = (t * (count - 1) * Math.PI * 2) / count + turn - Math.PI / 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at = (along: number, across: number) => [
      50 + cos * along - sin * across,
      50 + sin * along + cos * across,
    ];
    return [
      ...at(from, -width * 0.3),
      ...at(to, -width / 2),
      ...at(to + width * 0.45, 0),
      ...at(to, width / 2),
      ...at(from, width * 0.3),
    ];
  });
}

/** Every inner list is one layer; rings inside a layer cut holes in each other. */
function holidayRings(shape: (typeof HOLIDAY_SHAPES)[number]): number[][][] {
  switch (shape) {
    case 'holidayTree':
      return [
        [[44, 86, 56, 86, 56, 98, 44, 98]],
        [[50, 8, 68, 34, 32, 34]],
        [[41, 38, 59, 38, 76, 60, 24, 60]],
        [[33, 64, 67, 64, 86, 86, 14, 86]],
      ];
    case 'holidayHeart':
      return [
        [
          curved(
            [50, 90],
            [20, 66, 6, 50, 6, 33],
            [6, 18, 17, 10, 28, 10],
            [38, 10, 46, 16, 50, 25],
            [54, 16, 62, 10, 72, 10],
            [83, 10, 94, 18, 94, 33],
            [94, 50, 80, 66, 50, 90],
          ),
        ],
      ];
    case 'holidayStar':
      return [
        [
          steps(9).flatMap((t) => {
            const angle = t * 9 * (Math.PI / 5) - Math.PI / 2;
            const r = Math.round(t * 9) % 2 ? 19.5 : 48;
            return [50 + Math.cos(angle) * r, 52 + Math.sin(angle) * r];
          }),
        ],
      ];
    case 'holidayTulip':
      return [
        [[48.4, 50, 51.6, 50, 51.6, 98, 48.4, 98]],
        [curved([50, 95], [34, 92, 20, 78, 17, 56], [34, 62, 47, 76, 50, 95])],
        [curved([50, 95], [66, 92, 80, 78, 83, 56], [66, 62, 53, 76, 50, 95])],
        [
          curved(
            [50, 54],
            [32, 54, 25, 40, 28, 8],
            [35, 12, 40, 17, 42, 23],
            [44, 15, 47, 8, 50, 3],
            [53, 8, 56, 15, 58, 23],
            [60, 17, 65, 12, 72, 8],
            [75, 40, 68, 54, 50, 54],
          ),
        ],
      ];
    case 'holidayRocket':
      return [
        [
          curved(
            [50, 3],
            [64, 14, 70, 32, 67, 70],
            [60, 71, 40, 71, 33, 70],
            [30, 32, 36, 14, 50, 3],
          ),
          circle(50, 34, 8),
        ],
        [
          curved(
            [29, 48],
            [18, 56, 13, 68, 14, 84],
            [20, 78, 26, 75, 31, 74],
            [29, 65, 28, 57, 29, 48],
          ),
        ],
        [
          curved(
            [71, 48],
            [82, 56, 87, 68, 86, 84],
            [80, 78, 74, 75, 69, 74],
            [71, 65, 72, 57, 71, 48],
          ),
        ],
        [
          curved(
            [41, 75],
            [42, 86, 46, 92, 50, 98],
            [54, 92, 58, 86, 59, 75],
            [53, 76, 47, 76, 41, 75],
          ),
        ],
      ];
    case 'holidayEgg': {
      const zigzag = (y: number) => [
        ...steps(8).flatMap((t) => [14 + t * 72, y + (Math.round(t * 8) % 2 ? -4 : 4)]),
        ...steps(8)
          .reverse()
          .flatMap((t) => [14 + t * 72, y + 5 + (Math.round(t * 8) % 2 ? -4 : 4)]),
      ];
      const half = (y: number) =>
        y < 60
          ? 36 * Math.sqrt(Math.max(0, 1 - ((60 - y) / 56) ** 2))
          : 36 * Math.sqrt(Math.max(0, 1 - ((y - 60) / 37) ** 2));
      const inside = (ring: number[]) =>
        ring.map((value, index) => {
          if (index % 2) return value;
          const room = half(ring[index + 1]!) - 1;
          return Math.max(50 - room, Math.min(50 + room, value));
        });
      return [
        [
          curved(
            [50, 4],
            [70, 4, 86, 38, 86, 60],
            [86, 82, 70, 97, 50, 97],
            [30, 97, 14, 82, 14, 60],
            [14, 38, 30, 4, 50, 4],
          ),
          inside(zigzag(39)),
          inside(zigzag(70)),
          ...[-22, -11, 0, 11, 22].map((dx) => circle(50 + dx, 57, 3)),
        ],
      ];
    }
    case 'holidaySun':
      return [[circle(50, 50, 21, 40)], ...rays(12, 29, 43, 5).map((ray) => [ray])];
    case 'holidayFirework':
      return [
        ...rays(12, 14, 44, 4).map((ray) => [ray]),
        ...rays(12, 18, 28, 3, Math.PI / 12).map((ray) => [ray]),
        [circle(50, 50, 5)],
      ];
    case 'holidayLeaf': {
      const side = [
        [50, 3],
        [58, 18],
        [68, 14],
        [65, 36],
        [79, 24],
        [82, 33],
        [96, 31],
        [90, 46],
        [97, 52],
        [74, 68],
        [77, 76],
        [52, 73],
        [52, 97],
      ] as const;
      return [[[...side.flat(), ...[...side].reverse().flatMap(([x, y]) => [100 - x, y])]]];
    }
    case 'holidayPumpkin':
      return [
        [
          curved(
            [46, 26],
            [47, 16, 50, 9, 60, 5],
            [63, 7, 64, 9, 65, 11],
            [58, 14, 55, 19, 55, 26],
            [52, 27, 49, 27, 46, 26],
          ),
        ],
        [
          curved(
            [50, 28],
            [58, 22, 68, 23, 74, 28],
            [90, 29, 97, 44, 96, 60],
            [95, 80, 84, 93, 70, 92],
            [62, 97, 38, 97, 30, 92],
            [16, 93, 5, 80, 4, 60],
            [3, 44, 10, 29, 26, 28],
            [32, 23, 42, 22, 50, 28],
          ),
          [34, 44, 43, 58, 25, 58],
          [66, 44, 75, 58, 57, 58],
          [
            24, 68, 34, 72, 40, 69, 46, 74, 54, 74, 60, 69, 66, 72, 76, 68, 66, 83, 57, 85, 53, 81,
            47, 81, 43, 85, 34, 83,
          ],
        ],
      ];
  }
}

/** Holiday pictures drawn in a 100 × 100 box and stretched to the frame. */
function holidayPicture(
  shape: (typeof HOLIDAY_SHAPES)[number],
  w: number,
  h: number,
): ShapeLayer[] {
  return holidayRings(shape).map((rings) =>
    area(rings.map((ring) => ring.map((value, index) => (value * (index % 2 ? h : w)) / 100))),
  );
}

/** Layers of a drawn shape inside a w × h box, bottom layer first. */
export function shapeLayers(shape: DrawnShape, w: number, h: number): ShapeLayer[] {
  const u = Math.min(h, w * 0.6);
  const full = { x: 0, y: 0, w, h };
  switch (shape) {
    case 'sprigOlive':
    case 'sprigEucalyptus':
    case 'sprigFern':
    case 'sprigBerry':
      return sprig(shape, w, h);
    case 'holidayTree':
    case 'holidayHeart':
    case 'holidayStar':
    case 'holidayTulip':
    case 'holidayRocket':
    case 'holidayEgg':
    case 'holidaySun':
    case 'holidayFirework':
    case 'holidayPumpkin':
    case 'holidayLeaf':
      return holidayPicture(shape, w, h);
    case 'brush':
      return [area([brushPolygon(w, h)])];
    case 'brushRough':
      return [area([bristleBand(random(11), full, u * 0.42)])];
    case 'brushDry': {
      const rng = random(23);
      const rows = 15;
      const rowH = (h * 0.94) / rows;
      const strands = Array.from({ length: rows }, (_, row) => {
        const y = h * 0.03 + row * rowH;
        const outer = Math.abs((row + 0.5) / rows - 0.5) * 2;
        const start = u * (0.03 + rng() * (0.12 + outer * 0.3));
        const end = w - u * (0.03 + rng() * (0.3 + outer * 0.7));
        const wave = noise(rng);
        const thick = rowH * (1.22 + rng() * 0.2);
        const taper = (t: number) => rowH * 0.6 * Math.max(t ** 14, (1 - t) ** 24);
        const side = (t: number) => start + (end - start) * t;
        return [
          ...steps(32).flatMap((t) => [side(t), y + wave(t) * rowH * 0.16 + taper(t)]),
          ...steps(32)
            .reverse()
            .flatMap((t) => [side(t), y + thick + wave(t + 0.3) * rowH * 0.16 - taper(t)]),
        ];
      });
      const scratch = (x: number, y: number, length: number) => [
        x,
        y,
        x + length * 0.5,
        y - rowH * 0.16,
        x + length,
        y,
        x + length * 0.5,
        y + rowH * 0.16,
      ];
      const inner = Math.max(0, w - u * 1.4);
      const scratches = [0.13, 0.2, 0.82, 0.89].map((y) =>
        scratch(u * 0.5 + rng() * inner * 0.3, h * y, inner * (0.35 + rng() * 0.35)),
      );
      return strands.map((strand, row) => {
        const top = h * 0.03 + row * rowH;
        const mine = scratches.filter((item) => item[1]! >= top && item[1]! < top + rowH);
        return area([strand, ...mine]);
      });
    }
    case 'brushRound':
      return [area([blob(random(31), full, 0.05)])];
    case 'brushSwoosh': {
      const thickness = (t: number) => h * 0.47 * Math.min(1, (t * 9 + 0.12) ** 0.5) * (1 - t ** 5);
      const middle = (t: number) => h * (0.5 + 0.05 * Math.sin(t * Math.PI * 2));
      const wave = noise(random(41));
      const at = (t: number, sign: number) =>
        Math.min(h, Math.max(0, middle(t) + sign * thickness(t) * (0.95 + wave(t) * 0.08)));
      return [
        area([
          [
            ...steps(48).flatMap((t) => [w * t, at(t, -1)]),
            ...steps(48)
              .reverse()
              .flatMap((t) => [w * t, at(t, 1)]),
          ],
        ]),
      ];
    }
    case 'brushDouble': {
      const rng = random(53);
      const shift = u * 0.35;
      return [
        area([bristleBand(rng, { x: 0, y: 0, w: w - shift, h: h * 0.58 }, u * 0.24)]),
        area([bristleBand(rng, { x: shift, y: h * 0.42, w: w - shift, h: h * 0.58 }, u * 0.24)]),
      ];
    }
    case 'brushWatercolor':
      return [
        area([blob(random(61), full, 0.05)], 0.55),
        area(
          [blob(random(67), { x: u * 0.06, y: h * 0.05, w: w - u * 0.14, h: h * 0.88 }, 0.07)],
          0.5,
        ),
        area(
          [blob(random(71), { x: u * 0.16, y: h * 0.1, w: w - u * 0.3, h: h * 0.82 }, 0.08)],
          0.45,
        ),
      ];
    case 'brushSplash': {
      const drops = [
        [0.02, 0.2, 0.05],
        [0.05, 0.93, 0.045],
        [0.3, 0.05, 0.04],
        [0.72, 0.95, 0.045],
        [0.94, 0.07, 0.06],
        [0.985, 0.8, 0.045],
      ] as const;
      return [
        area([blob(random(83), { x: u * 0.12, y: h * 0.09, w: w - u * 0.24, h: h * 0.82 }, 0.08)]),
        ...drops.map(([x, y, r]) =>
          area([
            circle(
              Math.max(u * r, Math.min(w - u * r, w * x)),
              Math.max(u * r, Math.min(h - u * r, h * y)),
              u * r,
            ),
          ]),
        ),
      ];
    }
    case 'brushEdge':
      return [area([bristleBand(random(89), full, u * 0.42, 0)])];
    case 'markerHighlight': {
      const rng = random(97);
      const top = noise(rng);
      const bottom = noise(rng);
      const lean = u * 0.14;
      const band = [
        ...steps(30).flatMap((t) => [lean + (w - lean) * t, h * 0.05 + top(t * 0.6) * h * 0.035]),
        ...steps(30)
          .reverse()
          .flatMap((t) => [(w - lean) * t, h * 0.95 + bottom(t * 0.6) * h * 0.035]),
      ];
      const end = (x: number) => [
        x + lean,
        h * 0.05,
        x + lean + u * 0.22,
        h * 0.05,
        x + u * 0.22,
        h * 0.95,
        x,
        h * 0.95,
      ];
      return [area([band], 0.86), area([end(0)], 0.45), area([end(w - lean - u * 0.22)], 0.45)];
    }
    case 'markerTwo': {
      const rng = random(101);
      const stripe = (x: number, y: number, width: number) => {
        const line = wobblyLine(rng, [x, y], [x + width, y], h * 0.02);
        const back: number[] = [];
        for (let index = line.length - 2; index >= 0; index -= 2) {
          back.push(line[index]! - u * 0.08, line[index + 1]! + h * 0.52);
        }
        return [...line, ...back];
      };
      return [
        area([stripe(u * 0.08, h * 0.03, w - u * 0.4)], 0.84),
        area([stripe(u * 0.35, h * 0.44, w - u * 0.38)], 0.84),
      ];
    }
    case 'markerScribble': {
      const rng = random(109);
      const width = h * 0.24;
      const count = Math.max(6, Math.round((w - width) / (h * 0.13)));
      const points: number[] = [];
      for (let index = 0; index <= count; index += 1) {
        const x = width / 2 + ((w - width) * index) / count;
        const reach = rng() * h * 0.08;
        points.push(x, index % 2 ? h - width / 2 - reach : width / 2 + reach);
      }
      return [{ paint: 'line', rings: [points], width }];
    }
    case 'markerLoop': {
      const rng = random(127);
      const loop = (inset: number) => {
        const wave = noise(rng);
        return steps(60).flatMap((t) => {
          const angle = -2.2 + t * Math.PI * 2.08;
          const r = 1 - inset - wave(t * 0.5) * 0.03;
          return [w / 2 + Math.cos(angle) * (w / 2) * r, h / 2 + Math.sin(angle) * (h / 2) * r];
        });
      };
      const outer = loop(0.05);
      return [
        area([outer], 0.88),
        { paint: 'edge', rings: [outer], width: h * 0.055 },
        { paint: 'edge', rings: [loop(0.1)], width: h * 0.045 },
      ];
    }
    case 'markerBox': {
      const rng = random(131);
      const a = u * 0.12;
      const line = (from: [number, number], to: [number, number]) =>
        wobblyLine(rng, from, to, h * 0.02);
      const sides = [
        line([a * 0.2, a], [w - a * 0.3, a * 0.9]),
        line([w - a, a * 0.2], [w - a * 1.1, h - a * 0.3]),
        line([w - a * 0.2, h - a], [a * 0.3, h - a * 1.1]),
        line([a, h - a * 0.2], [a * 1.1, a * 0.3]),
      ];
      return [
        area([[a, a, w - a, a, w - a, h - a, a, h - a]], 0.88),
        { paint: 'edge', rings: sides, width: h * 0.055 },
      ];
    }
    case 'markerUnderline': {
      const rng = random(139);
      return [
        area([roundRect(0, 0, w, h, h * 0.08)], 0.88),
        {
          paint: 'edge',
          rings: [wobblyLine(rng, [u * 0.12, h * 0.8], [w - u * 0.12, h * 0.77], h * 0.02)],
          width: h * 0.08,
        },
        {
          paint: 'edge',
          rings: [wobblyLine(rng, [u * 0.4, h * 0.92], [w - u * 0.55, h * 0.89], h * 0.012)],
          width: h * 0.045,
        },
      ];
    }
    case 'slant':
      return [area([[u * 0.35, 0, w, 0, w - u * 0.35, h, 0, h]])];
    case 'trapezoid':
      return [area([[u * 0.32, 0, w - u * 0.32, 0, w, h, 0, h]])];
    case 'hexagon':
      return [
        area([[u * 0.45, 0, w - u * 0.45, 0, w, h / 2, w - u * 0.45, h, u * 0.45, h, 0, h / 2]]),
      ];
    case 'arrow':
      return [area([[0, 0, w - u * 0.5, 0, w, h / 2, w - u * 0.5, h, 0, h]])];
    case 'cut': {
      const c = u * 0.26;
      return [area([[c, 0, w - c, 0, w, c, w, h - c, w - c, h, c, h, 0, h - c, 0, c]])];
    }
    case 'leaf':
      return [
        area([
          [
            ...steps(40).flatMap((t) => [w * t, h / 2 - (h / 2) * Math.sin(Math.PI * t) ** 0.8]),
            ...steps(40)
              .reverse()
              .flatMap((t) => [w * t, h / 2 + (h / 2) * Math.sin(Math.PI * t) ** 0.8]),
          ],
        ]),
      ];
    case 'wave': {
      const count = Math.max(2, Math.round(w / (h * 1.1)));
      const at = (t: number) => Math.sin(t * count * Math.PI * 2) * h * 0.07;
      return [
        area([
          [
            ...steps(80).flatMap((t) => [w * t, h * 0.07 + at(t)]),
            ...steps(80)
              .reverse()
              .flatMap((t) => [w * t, h * 0.93 + at(t)]),
          ],
        ]),
      ];
    }
    case 'bubble': {
      const body = roundRect(0, 0, w, h * 0.84, h * 0.3);
      const tail = [u * 0.6, h * 0.8, u * 1.15, h * 0.8, u * 0.55, h];
      return [area([body]), area([tail])];
    }
    case 'ribbon': {
      const n = u * 0.4;
      return [area([[0, 0, w, 0, w - n, h / 2, w, h, 0, h, n, h / 2]])];
    }
    case 'banner': {
      const n = u * 0.62;
      const drop = h * 0.16;
      const left = [0, drop, n, drop, n, h, 0, h, n * 0.42, (h + drop) / 2];
      const right = left.map((value, index) => (index % 2 ? value : w - value));
      const body = [n * 0.66, 0, w - n * 0.66, 0, w - n * 0.66, h - drop, n * 0.66, h - drop];
      const foldLeft = [n * 0.66, h - drop, n, h - drop, n, h];
      const foldRight = foldLeft.map((value, index) => (index % 2 ? value : w - value));
      return [
        area([left]),
        area([right]),
        { paint: 'shade', rings: [left, right], alpha: 0.22 },
        area([body]),
        { paint: 'shade', rings: [foldLeft, foldRight], alpha: 0.35 },
      ];
    }
    case 'ticket': {
      const r = h * 0.2;
      return [
        area([
          [0, 0, w, 0, ...bite(w, h / 2, r, true, -1), w, h, 0, h, ...bite(0, h / 2, r, false, 1)],
        ]),
      ];
    }
    case 'stamp': {
      const across = Math.max(6, Math.round(w / (h * 0.2)));
      const down = 5;
      const rx = w / across / 2;
      const ry = h / down / 2;
      const r = Math.min(rx, ry) * 0.62;
      const holes: number[][] = [];
      for (let index = 0; index < across; index += 1) {
        const x = rx + index * rx * 2;
        holes.push(
          steps(8).flatMap((t) => [x - Math.cos(t * Math.PI) * r, Math.sin(t * Math.PI) * r]),
          steps(8).flatMap((t) => [x - Math.cos(t * Math.PI) * r, h - Math.sin(t * Math.PI) * r]),
        );
      }
      for (let index = 0; index < down; index += 1) {
        const y = ry + index * ry * 2;
        holes.push(bite(0, y, r, true, 1), bite(w, y, r, true, -1));
      }
      return [area([[0, 0, w, 0, w, h, 0, h], ...holes])];
    }
    case 'torn': {
      const rng = random(149);
      const count = Math.max(10, Math.round(w / (h * 0.14)));
      const edge = (y: number, amount: number) =>
        steps(count).flatMap((t) => [w * t, y + (rng() * 2 - 1) * amount]);
      const bottom = edge(h * 0.92, h * 0.07);
      const back: number[] = [];
      for (let index = bottom.length - 2; index >= 0; index -= 2) {
        back.push(bottom[index]!, bottom[index + 1]!);
      }
      return [area([[...edge(h * 0.05, h * 0.045), ...back]])];
    }
    case 'tag': {
      const n = u * 0.42;
      return [
        area([
          [n, 0, w, 0, w, h, n, h, 0, h * 0.68, 0, h * 0.32],
          circle(n * 0.72, h / 2, u * 0.1),
        ]),
      ];
    }
    case 'flag': {
      const n = u * 0.5;
      return [area([[0, 0, w, 0, w - n, h / 2, w, h, 0, h]])];
    }
    case 'shadow': {
      const d = h * 0.13;
      return [
        { paint: 'shade', rings: [roundRect(d, d, w - d, h - d, h * 0.14)], alpha: 0.28 },
        area([roundRect(0, 0, w - d, h - d, h * 0.14)]),
      ];
    }
    case 'double': {
      const d = h * 0.13;
      const inner = roundRect(d, d, w - d * 2, h - d * 2, h * 0.1);
      return [
        area([roundRect(0, 0, w, h, h * 0.18)]),
        { paint: 'edge', rings: [[...inner, inner[0]!, inner[1]!]], width: h * 0.03 },
      ];
    }
    case 'split': {
      const n = Math.min(w * 0.16, h);
      return [
        area([[0, 0, w, 0, w, h, 0, h]]),
        { paint: 'light', rings: [[0, 0, n, 0, n * 0.7, h, 0, h]], alpha: 0.4 },
      ];
    }
    case 'underline': {
      const thin = w > h * 40;
      const y = thin ? h / 2 : h * 0.86;
      const line = thin ? h * 2 : h * 0.09;
      const start = thin ? 0 : h * 0.12;
      return [
        area([[0, 0, w, 0, w, h, 0, h]], 0.88),
        { paint: 'edge', rings: [[start, y, w - start, y]], width: line },
      ];
    }
  }
}
