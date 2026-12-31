import { describe, expect, it } from 'vitest';
import {
  HOLIDAY_SHAPES,
  BOTANY_SHAPES,
  BRUSH_SHAPES,
  FIGURE_SHAPES,
  isFramedShape,
  LABEL_SHAPES,
  MARKER_SHAPES,
  paintedLayers,
  shapeLayers,
} from './drawnShapes';
import ru from '@/locales/ru.json';

const ALL = [
  ...BRUSH_SHAPES,
  ...MARKER_SHAPES,
  ...FIGURE_SHAPES,
  ...LABEL_SHAPES,
  ...BOTANY_SHAPES,
  ...HOLIDAY_SHAPES,
];
const SIZES = [
  [110, 24],
  [60, 8],
  [20, 20],
  [12, 30],
] as const;

describe('drawnShapes', () => {
  it('has unique shapes with a name each', () => {
    expect(new Set(ALL).size).toBe(ALL.length);
    for (const shape of ALL) expect(ru.badgeStyle[shape], shape).toBeTruthy();
  });

  it('stays inside its box at any proportion', () => {
    for (const shape of ALL) {
      for (const [w, h] of SIZES) {
        const layers = shapeLayers(shape, w, h);
        expect(layers.length, shape).toBeGreaterThan(0);
        for (const layer of layers) {
          for (const ring of layer.rings) {
            expect(ring.length % 2, shape).toBe(0);
            const outside = ring.filter((value, index) => {
              const max = index % 2 ? h : w;
              return !(value >= -max * 0.03 && value <= max * 1.03);
            });
            expect(outside, `${shape} ${w}x${h}`).toEqual([]);
          }
        }
      }
    }
  });

  it('draws the same shape every time', () => {
    for (const shape of ALL) expect(shapeLayers(shape, 80, 20)).toEqual(shapeLayers(shape, 80, 20));
  });

  it('keeps line shapes visible without a stroke colour', () => {
    for (const shape of ALL.filter(isFramedShape)) {
      const layers = paintedLayers(shape, 80, 20, { fill: '#aa0000', stroke: 'transparent' });
      expect(layers.length, shape).toBeGreaterThan(0);
      expect(layers.every((layer) => layer.color === '#aa0000' && layer.paint === 'edge')).toBe(
        true,
      );
    }
  });
});
