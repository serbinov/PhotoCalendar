import { describe, expect, it } from 'vitest';
import type { PhotoRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import { buildStyledPages, CALENDAR_STYLES } from '@/core/templates/styles';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import { cellCounterparts, clampTransformToRect, syncedCellEdits } from './cellSync';

const poster = PRINT_PROFILES.find((profile) => profile.id === 'poster-a3-year') as PrintProfile;

function photo(id: string): PhotoRef {
  return {
    id,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    width: 1200,
    height: 900,
    size: 1000,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function posterObjects(styleId = 'warm') {
  const pages = buildStyledPages({
    profile: poster,
    styleId,
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    photos: Array.from({ length: 12 }, (_, index) => photo(`p${index}`)),
    title: 'Тест',
  });
  return pages[0]!.objects;
}

describe('poster month cells', () => {
  it('tags every month label, photo and calendar with its cell', () => {
    for (const style of CALENDAR_STYLES) {
      const objects = posterObjects(style.id);
      for (const slot of ['label', 'photo-0', 'calendar-0']) {
        const months = objects.filter((node) => node.cell?.slot === slot).map((n) => n.cell!.index);
        expect(new Set(months).size, `${style.id} ${slot}`).toBe(12);
      }
      for (const node of objects) {
        if (!node.cell) continue;
        const { bounds } = node.cell;
        expect(node.transform.x).toBeGreaterThanOrEqual(bounds.x - 0.001);
        expect(node.transform.x + node.transform.w).toBeLessThanOrEqual(
          bounds.x + bounds.w + 0.001,
        );
      }
    }
  });

  it('keeps month labels off the weekday row', () => {
    const objects = posterObjects();
    const labels = objects.filter((node) => node.cell?.slot === 'label');
    for (const label of labels) {
      const calendar = objects.find(
        (node) => node.cell?.slot === 'calendar-0' && node.cell.index === label.cell!.index,
      )!;
      expect(label.transform.y + label.transform.h).toBeLessThanOrEqual(
        calendar.transform.y + 0.001,
      );
    }
  });

  it('moves the same object in every other month by the same offset inside its cell', () => {
    const objects = posterObjects();
    const index = objects.findIndex((node) => node.cell?.slot === 'label' && node.cell.index === 3);
    const node = objects[index]!;
    const moved = { ...node.transform, x: node.transform.x + 5, y: node.transform.y - 2 };
    const synced = syncedCellEdits(objects, index, {
      transform: moved,
      patch: { color: '#123456' },
    });
    expect(synced).toHaveLength(11);
    for (const item of synced) {
      const cell = item.node.cell!;
      expect(item.edit.transform!.x - cell.x).toBeCloseTo(moved.x - node.cell!.x, 5);
      expect(item.edit.transform!.y - cell.y).toBeCloseTo(moved.y - node.cell!.y, 5);
      expect(item.edit.patch).toEqual({ color: '#123456' });
    }
  });

  it('keeps every icon next to its own month name when one icon moves', () => {
    const objects = posterObjects();
    const index = objects.findIndex((node) => node.cell?.slot === 'emoji');
    const icon = objects[index]!;
    const synced = syncedCellEdits(objects, index, {
      transform: { ...icon.transform, x: icon.transform.x - 1 },
    });
    expect(synced).toHaveLength(11);
    for (const item of synced) {
      expect(item.edit.transform!.x - item.node.transform.x).toBeCloseTo(-1, 5);
    }
  });

  it('never copies text, photos or crops to other months', () => {
    const objects = posterObjects();
    const label = objects.findIndex((node) => node.cell?.slot === 'label');
    const photoIndex = objects.findIndex((node) => node.cell?.slot === 'photo-0');
    const textEdits = syncedCellEdits(objects, label, {
      patch: { text: 'Новый', fontSizePt: 12 } as never,
    });
    expect(textEdits.every((item) => !('text' in (item.edit.patch ?? {})))).toBe(true);
    const photoEdits = syncedCellEdits(objects, photoIndex, { patch: { photoId: 'x' } as never });
    expect(photoEdits).toHaveLength(0);
    expect(cellCounterparts(objects, photoIndex)).toHaveLength(11);
  });

  it('clamps a transform inside a rectangle', () => {
    const rect = { x: 100, y: 50, w: 40, h: 30 };
    const clamped = clampTransformToRect({ x: 135, y: 40, w: 10, h: 5, rotation: 0 }, rect);
    expect(clamped.x).toBeCloseTo(130, 5);
    expect(clamped.y).toBeCloseTo(50, 5);
  });
});
