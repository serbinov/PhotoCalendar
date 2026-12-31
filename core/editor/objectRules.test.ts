import { describe, expect, it } from 'vitest';
import type { CustomObjects, ObjectEdits, Page, ProjectDoc } from '@/types';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import {
  applyObjectEdits,
  clampTransformToPage,
  maxZ,
  minZ,
  objectBoundsMm,
  objectFrameMm,
  findObjectByKey,
  legacyObjectKeyFor,
  objectKeyFor,
  objectType,
  pageKeyForPages,
} from './objectRules';

const pageSize = { w: 210, h: 297 };

function page(): Page {
  return {
    id: 'page-1',
    role: 'month',
    month: 0,
    components: { kind: 'month' },
    background: '#ffffff',
    objects: [
      createTextNode({
        text: 'Hello',
        transform: { x: 10, y: 10, w: 50, h: 10, rotation: 0 },
        z: 1,
      }),
      createCalendarNode({
        layout: 'month',
        transform: { x: 10, y: 30, w: 180, h: 140, rotation: 0 },
        z: 2,
      }),
      createDecorNode({
        shape: 'rect',
        transform: { x: 0, y: 0, w: 210, h: 297, rotation: 0 },
        z: 0,
      }),
    ],
  };
}

function doc(): ProjectDoc {
  return {
    schemaVersion: 1,
    id: 'project-1',
    meta: {
      title: '2027',
      productFamily: 'flip',
      construction: 'wall',
      locale: 'ru',
    },
    calendar: {
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      highlightToday: true,
    },
    printProfileId: 'flip-a4-portrait-wall',
    photos: [],
    pages: [page()],
    events: [],
    customTemplates: [],
    seed: 1,
    updatedAt: '',
    createdAt: '',
  };
}

describe('object frame and page bounds', () => {
  it('uses the object transform as the frame', () => {
    const object = createDecorNode({ transform: { x: 10, y: 20, w: 30, h: 40, rotation: 0 } });
    expect(object.transform).toEqual({ x: 10, y: 20, w: 30, h: 40, rotation: 0 });
    expect(objectFrameMm(object)).toBe(object.transform);
  });

  it('keeps every object inside the sheet', () => {
    expect(clampTransformToPage({ x: -10, y: -5, w: 50, h: 40, rotation: 0 }, pageSize)).toEqual({
      x: 0,
      y: 0,
      w: 50,
      h: 40,
      rotation: 0,
    });
    expect(clampTransformToPage({ x: 200, y: 290, w: 50, h: 40, rotation: 0 }, pageSize)).toEqual({
      x: 160,
      y: 257,
      w: 50,
      h: 40,
      rotation: 0,
    });
    expect(clampTransformToPage({ x: 0, y: 0, w: 400, h: 500, rotation: 0 }, pageSize)).toEqual({
      x: 0,
      y: 0,
      w: 210,
      h: 297,
      rotation: 0,
    });
  });

  it('keeps the rotated bounding box inside the sheet', () => {
    const transforms = [
      { x: 195, y: 285, w: 80, h: 42 },
      { x: 0, y: 0, w: 210, h: 297 },
    ];
    for (const rotation of [0, 15, 30, 45, 90, 135, 180, -30]) {
      for (const transform of transforms) {
        const clamped = clampTransformToPage({ ...transform, rotation }, pageSize);
        const bounds = objectBoundsMm(clamped);
        expect(bounds.minX).toBeGreaterThanOrEqual(-0.001);
        expect(bounds.minY).toBeGreaterThanOrEqual(-0.001);
        expect(bounds.maxX).toBeLessThanOrEqual(pageSize.w + 0.001);
        expect(bounds.maxY).toBeLessThanOrEqual(pageSize.h + 0.001);
      }
    }
  });
});

describe('object metadata', () => {
  it('maps node kinds to the six editor types', () => {
    expect(objectType(createTextNode({ text: 'x' }))).toBe('text');
    expect(objectType(createCalendarNode({ layout: 'month' }))).toBe('calendar');
    expect(objectType(createDecorNode({ shape: 'ellipse' }))).toBe('shape');
  });

  it('builds stable page and object keys', () => {
    const pages = [page(), { ...page(), id: 'page-2', month: 1 }];
    expect(pageKeyForPages(pages, 0)).toBe('month:0:0');
    expect(pageKeyForPages(pages, 1)).toBe('month:1:0');
    const accent = createDecorNode({ name: 'accent' });
    const plain = createTextNode({ text: 'a' });
    const objects = [plain, accent, createTextNode({ text: 'b' }), accent];
    expect(objectKeyFor(accent, 1, objects)).toBe('decor@accent');
    expect(objectKeyFor(accent, 3, objects)).toBe('decor@accent#1');
    expect(objectKeyFor(objects[2]!, 2, objects)).toBe('text#1');
    expect(findObjectByKey(objects, 'text#1')).toBe(2);
    expect(legacyObjectKeyFor(accent, 3)).toBe('decor:3');
  });

  it('keeps an object key when other kinds are inserted before it', () => {
    const calendar = doc().pages[0]!.objects.find((node) => node.kind !== 'text')!;
    const before = [calendar];
    const after = [createDecorNode({}), createTextNode({ text: 'x' }), calendar];
    expect(objectKeyFor(calendar, 0, before)).toBe(objectKeyFor(calendar, 2, after));
  });

  it('finds min and max z-order', () => {
    const objects = [createTextNode({ text: 'a', z: 4 }), createTextNode({ text: 'b', z: -2 })];
    expect(maxZ(objects)).toBe(4);
    expect(minZ(objects)).toBe(-2);
  });
});

describe('applyObjectEdits', () => {
  it('applies transforms, property patches and custom objects', () => {
    const base = doc();
    const first = base.pages[0]!.objects[0]!;
    const key = objectKeyFor(first, 0, base.pages[0]!.objects);
    const edits: ObjectEdits = {
      'month:0:0': {
        [key]: {
          transform: { x: 0, y: 0, w: 500, h: 20, rotation: 0 },
          patch: { visible: false },
        },
      },
    };
    const custom: CustomObjects = {
      'month:0:0': [
        createDecorNode({
          shape: 'ellipse',
          transform: { x: 300, y: 300, w: 40, h: 40, rotation: 0 },
          z: 99,
        }),
      ],
    };

    const result = applyObjectEdits(base, pageSize, edits, custom);
    const text = result.pages[0]!.objects[0]!;
    expect(text.transform.x).toBe(0);
    expect(text.transform.y).toBe(0);
    expect(text.transform.w).toBe(210);
    expect(text.visible).toBe(false);
    expect(result.pages[0]!.objects).toHaveLength(4);
    const added = result.pages[0]!.objects[3]!;
    expect(added.transform.x).toBe(170);
    expect(added.transform.y).toBe(257);
    expect(added.transform.w).toBe(40);
    expect(added.transform.h).toBe(40);
  });

  it('clamps template objects into the page even without edits', () => {
    const base = doc();
    base.pages[0]!.objects.push(
      createDecorNode({
        transform: { x: 200, y: -20, w: 50, h: 40, rotation: 0 },
      }),
    );
    const result = applyObjectEdits(base, pageSize);
    const last = result.pages[0]!.objects.at(-1)!;
    expect(last.transform).toEqual({ x: 160, y: 0, w: 50, h: 40, rotation: 0 });
  });

  it('refits a stored photo crop when the frame aspect changes', () => {
    const base = doc();
    base.photos = [
      {
        id: 'photo-1',
        fileName: 'photo.jpg',
        mimeType: 'image/jpeg',
        width: 200,
        height: 100,
        size: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const photo = createPhotoNode({
      photoId: 'photo-1',
      transform: { x: 10, y: 10, w: 100, h: 50, rotation: 0 },
      crop: 'cover',
      cropRect: { x: 0.25, y: 0.25, w: 0.5, h: 0.25 },
    });
    base.pages[0]!.objects = [photo];
    const edits: ObjectEdits = {
      'month:0:0': {
        [objectKeyFor(photo, 0, [photo])]: {
          transform: { x: 10, y: 10, w: 100, h: 100, rotation: 0 },
        },
      },
    };

    const result = applyObjectEdits(base, pageSize, edits);
    const next = result.pages[0]!.objects[0]!;
    if (next.kind !== 'photo' || !next.cropRect) throw new Error('expected a cropped photo');
    expect((next.cropRect.w * 2) / next.cropRect.h).toBeCloseTo(1);
    expect(next.cropRect.x + next.cropRect.w / 2).toBeCloseTo(0.5);
    expect(next.cropRect.y + next.cropRect.h / 2).toBeCloseTo(0.5);
  });
});

describe('calendar moved by hand on a month with notes', () => {
  function withNote(): ProjectDoc {
    const base = doc();
    const month = page();
    month.objects[1] = {
      ...month.objects[1]!,
      transform: { x: 10, y: 30, w: 180, h: 140, rotation: 0 },
    };
    month.objects.push(
      createTextNode({
        name: 'month-note',
        text: '15 · Аня',
        transform: { x: 10, y: 250, w: 180, h: 10, rotation: 0 },
        z: 1,
      }),
    );
    return { ...base, pages: [month] };
  }
  const calendarOf = (result: ProjectDoc) =>
    result.pages[0]!.objects.find((node) => node.kind === 'calendar')!.transform;
  const move = (y: number, h: number): ObjectEdits => ({
    [pageKeyForPages(withNote().pages, 0)]: {
      'calendar#0': { transform: { x: 10, y, w: 180, h, rotation: 0 } },
    },
  });

  it('stops above the notes', () => {
    const placed = calendarOf(applyObjectEdits(withNote(), pageSize, move(100, 190)));
    expect(placed.y).toBe(100);
    expect(placed.y + placed.h).toBeLessThanOrEqual(249);
  });

  it('is left alone when it does not reach the notes', () => {
    expect(calendarOf(applyObjectEdits(withNote(), pageSize, move(40, 120))).h).toBe(120);
  });
});
