import { describe, expect, it } from 'vitest';
import { createTextNode } from './nodeFactory';
import { textContentBoundsMm, textDisplayFrameMm, textTransformFromFrame } from './textBounds';

const measure = (value: string) => value.length;

function textNode(overrides: Parameters<typeof createTextNode>[0] = { text: 'abcd' }) {
  return createTextNode({
    ...overrides,
    text: overrides.text ?? 'abcd',
    fontSizePt: 10,
    lineHeight: 1.2,
    align: overrides.align ?? 'left',
    verticalAlign: overrides.verticalAlign ?? 'top',
    transform: overrides.transform ?? { x: 10, y: 20, w: 100, h: 30, rotation: 0 },
  });
}

describe('text content bounds', () => {
  it('fits a single line to its glyphs', () => {
    const bounds = textContentBoundsMm(textNode(), measure);
    expect(bounds.x).toBe(10);
    expect(bounds.y).toBe(20);
    expect(bounds.w).toBe(4);
    expect(bounds.h).toBeCloseTo(4.232, 2);
  });

  it('respects center and right alignment', () => {
    const center = textContentBoundsMm(textNode({ text: 'abcd', align: 'center' }), measure);
    expect(center.x).toBeCloseTo(58, 2);
    const right = textContentBoundsMm(textNode({ text: 'abcd', align: 'right' }), measure);
    expect(right.x).toBeCloseTo(106, 2);
  });

  it('respects vertical alignment and line count', () => {
    const middle = textContentBoundsMm(
      textNode({ text: 'ab\ncd', verticalAlign: 'middle' }),
      measure,
    );
    expect(middle.w).toBe(2);
    expect(middle.h).toBeCloseTo(8.465, 2);
    expect(middle.y).toBeCloseTo(20 + (30 - 8.465) / 2, 2);
    const bottom = textContentBoundsMm(
      textNode({ text: 'ab\ncd', verticalAlign: 'bottom' }),
      measure,
    );
    expect(bottom.y).toBeCloseTo(30 - 8.465 + 20, 2);
  });
});

describe('text display frame', () => {
  it('follows the glyphs without touching the layout box', () => {
    const node = textNode({
      text: 'МАРТ 2027',
      align: 'center',
      verticalAlign: 'middle',
      transform: { x: 10, y: 20, w: 100, h: 30, rotation: 0 },
    });
    const frame = textDisplayFrameMm(node, measure);
    expect(frame.w).toBe('МАРТ 2027'.length);
    expect(frame.x).toBeCloseTo(10 + (100 - 9) / 2);
    expect(node.transform.w).toBe(100);
  });

  it('falls back to the layout box for empty text', () => {
    const empty = textNode({ text: '' });
    expect(textDisplayFrameMm(empty, measure)).toEqual(empty.transform);
  });

  it('keeps the glyph frame for rotated text', () => {
    const rotated = textNode({
      text: 'abcd',
      transform: { x: 10, y: 20, w: 100, h: 30, rotation: 15 },
    });
    const frame = textDisplayFrameMm(rotated, measure);
    expect(frame.w).toBe(4);
    expect(frame.h).toBeCloseTo(4.232, 2);
    expect(frame.rotation).toBe(15);
  });

  it('keeps a usable minimum frame for very short text', () => {
    const node = textNode({ text: '1' });
    const frame = textDisplayFrameMm(node, measure);
    expect(frame.w).toBe(2);
    expect(frame.h).toBeCloseTo(4.232, 2);
  });

  it('maps a moved frame back to the layout box', () => {
    const transform = { x: 10, y: 20, w: 100, h: 30, rotation: 0 };
    const frame = { x: 40, y: 30, w: 20, h: 6, rotation: 0 };
    expect(textTransformFromFrame(transform, frame, { x: 50, y: 35 }, 1)).toEqual({
      ...transform,
      x: 20,
      y: 25,
    });
  });

  it('scales the layout box with the frame', () => {
    const transform = { x: 10, y: 20, w: 100, h: 30, rotation: 0 };
    const frame = { x: 40, y: 30, w: 20, h: 6, rotation: 0 };
    const result = textTransformFromFrame(transform, frame, { x: 40, y: 30 }, 2);
    expect(result).toEqual({ ...transform, x: -20, y: 10, w: 200, h: 60 });
  });
});
