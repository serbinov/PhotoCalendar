import { describe, expect, it } from 'vitest';
import type { EventItem } from '@/types/project';
import { createEvent } from './eventEngine';
import {
  layoutBirthdayBlock,
  layoutBirthdayLabels,
  resolveOverlaps,
  type RectMm,
} from './eventLayout';

const make = (count: number): EventItem[] =>
  Array.from({ length: count }, (_, i) =>
    createEvent({
      id: `e${i}`,
      person: `Person ${String(i).padStart(2, '0')}`,
      day: (i % 28) + 1,
      month: i % 12,
    }),
  );

function assertInside(rects: RectMm[], frameW: number): void {
  for (const rect of rects) {
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.w).toBeLessThanOrEqual(frameW + 1e-9);
  }
}

function assertNoOverlap(rects: RectMm[], gap: number): void {
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i]!;
      const b = rects[j]!;
      const overlap =
        a.x < b.x + b.w + gap &&
        b.x < a.x + a.w + gap &&
        a.y < b.y + b.h + gap &&
        b.y < a.y + a.h + gap;
      expect(overlap).toBe(false);
    }
  }
}

describe('layoutBirthdayLabels', () => {
  it('places labels inside the frame without overlaps', () => {
    const frame = { w: 80, h: 120 };
    const { labels, overflow } = layoutBirthdayLabels(make(6), frame, { gapMm: 1 });
    expect(overflow).toBe(0);
    expect(labels).toHaveLength(6);
    assertInside(labels, frame.w);
    assertNoOverlap(labels, 1);
    for (const label of labels) {
      expect(label.y + label.h).toBeLessThanOrEqual(frame.h);
    }
  });

  it('is deterministic for the same input', () => {
    const frame = { w: 70, h: 90 };
    const a = layoutBirthdayLabels(make(10), frame);
    const b = layoutBirthdayLabels([...make(10)].reverse(), frame);
    expect(a).toEqual(b);
  });

  it('reports overflow when there are too many labels', () => {
    const frame = { w: 40, h: 30 };
    const { labels, overflow } = layoutBirthdayLabels(make(50), frame, {
      maxWidthMm: 30,
      lineHeightMm: 4,
      gapMm: 1,
    });
    expect(overflow).toBeGreaterThan(0);
    expect(labels.length + overflow).toBe(50);
    for (const label of labels) {
      expect(label.y + label.h).toBeLessThanOrEqual(frame.h);
    }
  });
});

describe('layoutBirthdayBlock', () => {
  it('reserves a title area and stacks entries', () => {
    const frame = { w: 60, h: 80 };
    const layout = layoutBirthdayBlock(make(4), frame, {
      titleHeightMm: 6,
      lineHeightMm: 4,
      gapMm: 1,
    });
    expect(layout.title).not.toBeNull();
    expect(layout.overflow).toBe(0);
    expect(layout.items).toHaveLength(4);
    expect(layout.items[0]!.y).toBeGreaterThanOrEqual(6);
    assertInside(layout.items, frame.w);
    assertNoOverlap(layout.items, 1);
  });

  it('adds "+N more" when entries exceed the limit', () => {
    const frame = { w: 60, h: 200 };
    const layout = layoutBirthdayBlock(make(10), frame, { maxEntries: 6 });
    expect(layout.items).toHaveLength(6);
    expect(layout.overflow).toBe(4);
    const more = layout.rows.find((row) => row.kind === 'more');
    expect(more?.text).toContain('+4 more');
  });

  it('reports overflow when the frame is too short', () => {
    const frame = { w: 60, h: 20 };
    const layout = layoutBirthdayBlock(make(12), frame, {
      titleHeightMm: 4,
      lineHeightMm: 4,
      gapMm: 1,
    });
    expect(layout.overflow).toBeGreaterThan(0);
    expect(layout.items.length + layout.overflow).toBe(12);
  });
});

describe('resolveOverlaps', () => {
  it('separates overlapping rects deterministically', () => {
    const input = [
      { id: 'a', x: 0, y: 0, w: 20, h: 10 },
      { id: 'b', x: 5, y: 2, w: 20, h: 10 },
      { id: 'c', x: 5, y: 5, w: 20, h: 10 },
    ];
    const first = resolveOverlaps(input, 1);
    const second = resolveOverlaps(input, 1);
    expect(first.positions).toEqual(second.positions);
    expect(first.positions.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(first.positions[0]).toEqual(input[0]);
    const rects = first.positions;
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i]!;
        const b = rects[j]!;
        const overlap =
          a.x < b.x + b.w + 1 && b.x < a.x + a.w + 1 && a.y < b.y + b.h + 1 && b.y < a.y + a.h + 1;
        expect(overlap).toBe(false);
      }
    }
  });

  it('keeps disjoint rects untouched', () => {
    const input = [
      { id: 'a', x: 0, y: 0, w: 10, h: 10 },
      { id: 'b', x: 30, y: 0, w: 10, h: 10 },
    ];
    expect(resolveOverlaps(input, 2).positions).toEqual(input);
  });
});
