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
  });
});
