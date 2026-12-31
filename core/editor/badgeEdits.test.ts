import { describe, expect, it } from 'vitest';
import type { ObjectEdits } from '@/types';
import { createDecorNode, createTextNode } from './nodeFactory';
import { DEFAULT_CALENDAR_LAYOUT } from '@/types/calendar';
import { badgeTitleEdits, dropPatchFields, repairBadgeVisibility } from './badgeEdits';

const place = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0 });
const plate = createDecorNode({ name: 'month-badge-fill', transform: place(10, 20, 100, 20) });
const title = createTextNode({
  text: 'Май',
  name: 'month-badge-text',
  transform: place(11, 22, 98, 16),
});

describe('badgeEdits', () => {
  it('moves and stretches the title together with its plate', () => {
    const [update] = badgeTitleEdits([plate, title], plate, { transform: place(30, 50, 50, 40) });
    expect(update?.key).toBe('text@month-badge-text');
    expect(update?.edit.transform).toEqual(place(30.5, 54, 49, 32));
  });

  it('leaves the title alone for other objects, colours and a locked title', () => {
    const edit = { transform: place(0, 0, 10, 10) };
    expect(badgeTitleEdits([plate, title], title, edit)).toEqual([]);
    expect(badgeTitleEdits([plate, title], plate, { patch: { fill: '#000000' } })).toEqual([]);
    expect(badgeTitleEdits([plate, { ...title, locked: true }], plate, edit)).toEqual([]);
  });

  it('shows the plate on every month when an old project kept it on one', () => {
    const edits: ObjectEdits = {
      'month:9:0': {
        'decor@month-badge-fill': { visible: true },
        'text@month-badge-text': { visible: true, patch: { align: 'left' } },
      },
    };
    const hidden = { ...DEFAULT_CALENDAR_LAYOUT, badgeHidden: true };
    const result = repairBadgeVisibility(edits, hidden);
    expect(result.layout.badgeHidden).toBe(false);
    expect(result.edits).toEqual({
      'month:9:0': { 'text@month-badge-text': { patch: { align: 'left' } } },
    });
    expect(repairBadgeVisibility({}, hidden).layout).toBe(hidden);
  });

  it('drops only the listed fields of the badge', () => {
    const edits: ObjectEdits = {
      'month-0': {
        'decor@month-badge-fill': { patch: { shape: 'rect', fill: '#111111' } },
        'decor#0': { patch: { shape: 'ellipse' } },
      },
      'month-1': { 'decor@month-badge-fill': { patch: { shape: 'rect' } } },
    };
    expect(dropPatchFields(edits, 'month-badge-', ['shape'])).toEqual({
      'month-0': {
        'decor@month-badge-fill': { patch: { fill: '#111111' } },
        'decor#0': { patch: { shape: 'ellipse' } },
      },
      'month-1': {},
    });
    expect(dropPatchFields(edits, 'month-badge-', ['radiusMm'])).toBe(edits);
  });
});
