import { describe, expect, it } from 'vitest';
import type { ObjectEdits, Page } from '@/types';
import { createCalendarNode, createPhotoNode, createTextNode } from '@/core/editor/nodeFactory';
import { dropPlacement, resetEditsAcrossMonths, syncEditsAcrossMonths } from './monthSync';
import { pageKeyForPages } from './objectRules';

function monthPage(month: number): Page {
  return {
    id: `page-${month}`,
    role: 'month',
    month,
    components: { kind: 'month' },
    background: '#ffffff',
    objects: [
      createTextNode({
        text: `Month ${month}`,
        transform: { x: 10, y: 10, w: 50, h: 10, rotation: 0 },
        z: 1,
      }),
      createCalendarNode({
        layout: 'month',
        transform: { x: 10, y: 30, w: 180, h: 140, rotation: 0 },
        z: 2,
      }),
    ],
  };
}

const pages: Page[] = [
  { ...monthPage(0), role: 'cover' },
  monthPage(1),
  monthPage(2),
  monthPage(3),
];
const keyOf = (index: number) => pageKeyForPages(pages, index);
const moved = { x: 20, y: 40, w: 90, h: 100, rotation: 0 };

describe('syncEditsAcrossMonths', () => {
  it('moves the same object on every other month and leaves the cover alone', () => {
    const result = syncEditsAcrossMonths({}, pages, 1, [
      { key: 'calendar#0', edit: { transform: moved } },
    ]);
    expect(Object.keys(result).sort()).toEqual([keyOf(2), keyOf(3)].sort());
    expect(result[keyOf(2)]!['calendar#0']).toEqual({ transform: moved });
  });

  it('keeps a month with notes shorter by the same share', () => {
    const withNotes = pages.map((page, index) =>
      index === 2
        ? {
            ...page,
            objects: page.objects.map((node) =>
              node.kind === 'calendar'
                ? { ...node, transform: { ...node.transform, h: 70 } }
                : node,
            ),
          }
        : page,
    );
    const result = syncEditsAcrossMonths({}, withNotes, 1, [
      { key: 'calendar#0', edit: { transform: moved } },
    ]);
    expect(result[keyOf(2)]!['calendar#0']!.transform).toEqual({ ...moved, h: 50 });
    expect(result[keyOf(3)]!['calendar#0']!.transform).toEqual(moved);
  });

  it('keeps the own text of each month and copies the look', () => {
    const edits: ObjectEdits = {
      [keyOf(2)]: { 'text#0': { patch: { text: 'Март', color: '#111111' } } },
    };
    const result = syncEditsAcrossMonths(edits, pages, 1, [
      {
        key: 'text#0',
        edit: { transform: moved, patch: { text: 'Январь', fontSizePt: 18, color: '#ff0000' } },
      },
    ]);
    expect(result[keyOf(2)]!['text#0']).toEqual({
      transform: moved,
      patch: { text: 'Март', color: '#ff0000', fontSizePt: 18 },
    });
  });

  it('hides, locks and fades the same object on every month', () => {
    const edit = { visible: false, locked: true, opacity: 0.5 };
    const result = syncEditsAcrossMonths({}, pages, 1, [{ key: 'text#0', edit }]);
    expect(result).toEqual({ [keyOf(2)]: { 'text#0': edit }, [keyOf(3)]: { 'text#0': edit } });
  });

  it('leaves the photo and the notes of other months alone', () => {
    const own = pages.map((page) => ({
      ...page,
      objects: [
        createPhotoNode({ photoId: 'p' }),
        createTextNode({ text: 'ДР', name: 'month-note' }),
      ],
    }));
    for (const key of ['photo#0', 'text@month-note']) {
      expect(syncEditsAcrossMonths({}, own, 1, [{ key, edit: { visible: false } }]), key).toEqual(
        {},
      );
    }
  });

  it('ignores a new text and edits made on the cover', () => {
    expect(
      syncEditsAcrossMonths({}, pages, 1, [{ key: 'text#0', edit: { patch: { text: 'Осень' } } }]),
    ).toEqual({});
    expect(
      syncEditsAcrossMonths({}, pages, 0, [{ key: 'text#0', edit: { transform: moved } }]),
    ).toEqual({});
  });
});

describe('resetEditsAcrossMonths', () => {
  it('returns the object to the style layout on other months, keeping their other edits', () => {
    const edits: ObjectEdits = {
      [keyOf(2)]: {
        'text#0': { transform: moved, visible: false, patch: { text: 'Март', color: '#111111' } },
      },
      [keyOf(3)]: { 'text#0': { transform: moved } },
    };
    const result = resetEditsAcrossMonths(edits, pages, 1, pages[1]!.objects[0]!, 0);
    expect(result[keyOf(2)]!['text#0']).toEqual({ patch: { text: 'Март' } });
    expect(result[keyOf(3)]).toEqual({});
  });
});

describe('dropPlacement', () => {
  const edits: ObjectEdits = {
    [keyOf(0)]: { 'text#0': { transform: moved } },
    [keyOf(1)]: {
      'text#0': { transform: moved, patch: { text: 'Май', fontSizePt: 18 } },
      'calendar#0': { transform: moved },
    },
  };

  it('forgets positions of the chosen roles and keeps texts', () => {
    expect(dropPlacement(edits, ['month'])).toEqual({
      [keyOf(0)]: { 'text#0': { transform: moved } },
      [keyOf(1)]: { 'text#0': { patch: { text: 'Май' } } },
    });
  });

  it('returns the same edits when nothing has to change', () => {
    expect(dropPlacement(edits, [])).toBe(edits);
    expect(dropPlacement(edits, ['poster'])).toBe(edits);
    expect(dropPlacement(undefined, ['month'])).toBeUndefined();
  });
});
