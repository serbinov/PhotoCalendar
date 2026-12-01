import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectDoc } from '@/types/project';
import { createEmptyProject } from './schema';

vi.mock('@/lib/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/utils')>();
  let counter = 0;
  return {
    ...actual,
    uid: (prefix = 'id') => {
      counter += 1;
      return `${prefix}_${counter}`;
    },
  };
});

type Mod = typeof import('./projectService');

let mod: Mod;

function seedDoc(): ProjectDoc {
  return createEmptyProject({
    printProfileId: 'flip-a4-portrait-wall',
    meta: { title: 'Test', productFamily: 'flip', construction: 'wall', locale: 'ru' },
    calendar: { year: 2027, firstMonth: 0, weekStartsOn: 1, highlightToday: true },
    photos: [
      {
        id: 'pho_1',
        fileName: 'a.jpg',
        mimeType: 'image/jpeg',
        width: 100,
        height: 100,
        size: 10,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    events: [
      {
        id: 'evt_1',
        kind: 'birthday',
        date: { day: 5, month: 2 },
        repeatYearly: true,
        display: 'cell',
      },
    ],
    pages: [
      {
        id: 'pg_1',
        role: 'month',
        month: 0,
        components: { kind: 'month' },
        background: '#fff',
        objects: [
          {
            id: 'obj_photo',
            kind: 'photo',
            transform: { x: 0, y: 0, w: 10, h: 10, rotation: 0 },
            opacity: 1,
            visible: true,
            locked: false,
            z: 1,
            photoId: 'pho_1',
            crop: 'cover',
            panX: 0,
            panY: 0,
            zoom: 1,
          },
          {
            id: 'obj_bday',
            kind: 'birthday',
            transform: { x: 0, y: 0, w: 10, h: 10, rotation: 0 },
            opacity: 1,
            visible: true,
            locked: false,
            z: 2,
            eventId: 'evt_1',
            person: 'Ann',
            dayLabel: '5',
            fontFamily: 'sans',
            fontSizePt: 10,
            color: '#000',
            icon: 'cake',
            iconColor: '#f00',
          },
        ],
      },
      {
        id: 'pg_2',
        role: 'cover',
        components: { kind: 'cover' },
        background: '#000',
        objects: [],
      },
    ],
  });
}

beforeEach(async () => {
  vi.resetModules();
  mod = await import('./projectService');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('serialize/deserialize', () => {
  it('round-trips a project through JSON', () => {
    const doc = seedDoc();
    const result = mod.deserializeProject(mod.serializeProject(doc));
    expect(result.ok).toBe(true);
    expect(result.migrated).toBe(false);
    expect(result.doc).toEqual(doc);
  });

  it('returns a friendly error for corrupt JSON', () => {
    const result = mod.deserializeProject('{ not json');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('invalid-json');
  });
});

describe('cloneProject', () => {
  it('gives a new id, created timestamp and localized title suffix', () => {
    vi.useFakeTimers();
    try {
      const doc = seedDoc();
      doc.createdAt = '2020-01-01T00:00:00.000Z';
      const copy = mod.cloneProject(doc);
      expect(copy.id).not.toBe(doc.id);
      expect(copy.createdAt).not.toBe(doc.createdAt);
      expect(copy.meta.title).toBe('Test (копия)');
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses the English suffix for en locale', () => {
    const doc = seedDoc();
    doc.meta.locale = 'en';
    expect(mod.cloneProject(doc).meta.title).toBe('Test (copy)');
  });

  it('remaps page, object and photo ids while keeping links consistent', () => {
    const doc = seedDoc();
    const copy = mod.cloneProject(doc);

    expect(copy.pages[0]?.id).not.toBe('pg_1');
    expect(copy.photos[0]?.id).not.toBe('pho_1');

    const originalIds = new Set<string>(['pg_1', 'pg_2', 'obj_photo', 'obj_bday', 'pho_1', 'evt_1']);
    const copyIds = [
      ...copy.pages.map((p) => p.id),
      ...copy.pages.flatMap((p) => p.objects.map((o) => o.id)),
      ...copy.photos.map((p) => p.id),
      ...copy.events.map((e) => e.id),
    ];
    for (const id of copyIds) expect(originalIds.has(id)).toBe(false);

    const photoObj = copy.pages[0]?.objects.find((o) => o.kind === 'photo');
    expect(photoObj && 'photoId' in photoObj ? photoObj.photoId : undefined).toBe(copy.photos[0]?.id);

    const bday = copy.pages[0]?.objects.find((o) => o.kind === 'birthday');
    expect(bday && 'eventId' in bday ? bday.eventId : undefined).toBe(copy.events[0]?.id);
  });

  it('does not mutate the source document', () => {
    const doc = seedDoc();
    const before = mod.serializeProject(doc);
    mod.cloneProject(doc);
    expect(mod.serializeProject(doc)).toBe(before);
  });
});

describe('page operations', () => {
  it('swapPages swaps two positions immutably', () => {
    const doc = seedDoc();
    const swapped = mod.swapPages(doc, 0, 1);
    expect(swapped.pages[0]?.id).toBe('pg_2');
    expect(swapped.pages[1]?.id).toBe('pg_1');
    expect(doc.pages[0]?.id).toBe('pg_1');
  });

  it('reorderPages moves a page', () => {
    const doc = seedDoc();
    const moved = mod.reorderPages(doc, 0, 1);
    expect(moved.pages.map((p) => p.id)).toEqual(['pg_2', 'pg_1']);
  });

  it('duplicatePage inserts a fresh copy with new ids', () => {
    const doc = seedDoc();
    const result = mod.duplicatePage(doc, 'pg_1');
    expect(result.pages).toHaveLength(3);
    const copy = result.pages[1];
    expect(copy?.id).not.toBe('pg_1');
    expect(copy?.objects.map((o) => o.id)).not.toEqual(['obj_photo', 'obj_bday']);
  });

  it('removePage drops the page immutably', () => {
    const doc = seedDoc();
    const result = mod.removePage(doc, 'pg_2');
    expect(result.pages).toHaveLength(1);
    expect(doc.pages).toHaveLength(2);
  });
});

describe('touch', () => {
  it('updates updatedAt', () => {
    const doc = seedDoc();
    const touched = mod.touch(doc, '2099-01-01T00:00:00.000Z');
    expect(touched.updatedAt).toBe('2099-01-01T00:00:00.000Z');
    expect(doc.updatedAt).not.toBe('2099-01-01T00:00:00.000Z');
  });
});
