import { describe, expect, it } from 'vitest';
import type { Page } from '@/types';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { objectLabelKey } from './objectLabels';

const MONTHS = ['январь', 'февраль', 'март'];

function monthPage(): Page {
  return {
    id: 'page-1',
    role: 'month',
    month: 1,
    components: { kind: 'month' },
    background: '#ffffff',
    objects: [
      createPhotoNode({ photoId: 'p', transform: { x: 0, y: 0, w: 210, h: 150, rotation: 0 } }),
      createDecorNode({ shape: 'rect', transform: { x: 0, y: 140, w: 100, h: 20, rotation: 0 } }),
      createTextNode({ text: 'Февраль', transform: { x: 10, y: 145, w: 60, h: 10, rotation: 0 } }),
      createCalendarNode({
        layout: 'month',
        transform: { x: 10, y: 170, w: 190, h: 100, rotation: 0 },
      }),
      createTextNode({ text: '8 · Мама', transform: { x: 10, y: 280, w: 60, h: 6, rotation: 0 } }),
      createDecorNode({ shape: 'rect', transform: { x: 150, y: 10, w: 20, h: 20, rotation: 0 } }),
    ],
  };
}

describe('objectLabelKey', () => {
  it('names month page objects by their role', () => {
    const page = monthPage();
    const keys = page.objects.map((node) => objectLabelKey(node, page, MONTHS));
    expect(keys).toEqual(['photo', 'monthBadge', 'monthTitle', 'calendar', 'notes', null]);
  });

  it('uses template names and recognises a year', () => {
    const page = { ...monthPage(), role: 'cover' as const, month: undefined };
    const year = createTextNode({ text: '2027' });
    const caption = createTextNode({ text: 'Семья', name: 'cover-caption' });
    const sprig = createDecorNode({ name: 'family-sprig-left' });
    expect(objectLabelKey(year, page, MONTHS)).toBe('year');
    expect(objectLabelKey(caption, page, MONTHS)).toBe('coverCaption');
    expect(objectLabelKey(sprig, page, MONTHS)).toBe('sprig');
    const fern = createDecorNode({ name: 'cover-decor', shape: 'sprigFern' });
    const sun = createDecorNode({ name: 'cover-decor', shape: 'ellipse' });
    expect(objectLabelKey(fern, page, MONTHS)).toBe('sprig');
    expect(objectLabelKey(sun, page, MONTHS)).toBe('decor');
  });

  it('names poster month labels and icons by their cell slot', () => {
    const page = { ...monthPage(), role: 'poster' as const, month: undefined };
    const cell = { index: 4, x: 0, y: 0, w: 50, h: 50, bounds: { x: 0, y: 0, w: 50, h: 50 } };
    const label = createTextNode({
      text: 'Май',
      transform: { x: 8, y: 0, w: 20, h: 5, rotation: 0 },
    });
    const icon = createTextNode({ text: '✿', transform: { x: 0, y: 0, w: 6, h: 5, rotation: 0 } });
    label.cell = { ...cell, slot: 'label' };
    icon.cell = { ...cell, slot: 'emoji' };
    expect(objectLabelKey(label, page, MONTHS)).toBe('monthTitle');
    expect(objectLabelKey(icon, page, MONTHS)).toBe('monthIcon');
  });

  it('names the notes block when entries start with an icon', () => {
    const page = monthPage();
    const notes = createTextNode({
      text: '🎂 9 · Бабушка',
      transform: { x: 10, y: 280, w: 60, h: 6, rotation: 0 },
    });
    expect(objectLabelKey(notes, page, MONTHS)).toBe('notes');
  });
});
