import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhotoRef } from '@/types/project';
import type { LocalDb } from '@/services/localDb';
import { createPhotoManager, MAX_PHOTO_BYTES, usageCount } from './photoManager';

vi.mock('exifr', () => ({
  parse: vi.fn(async () => ({
    Make: 'Nikon',
    Model: 'Z6',
    DateTimeOriginal: new Date('2023-03-01T00:00:00.000Z'),
  })),
}));

interface MemDb extends LocalDb {
  photos: Map<string, { id: string; ref: PhotoRef; blob: Blob }>;
  thumbs: Map<string, { id: string; blob: Blob }>;
  meta: Map<string, unknown>;
}

function memoryDb(): MemDb {
  const photos = new Map<string, { id: string; ref: PhotoRef; blob: Blob }>();
  const thumbs = new Map<string, { id: string; blob: Blob }>();
  const meta = new Map<string, unknown>();
  const projects = new Map<string, unknown>();

  const db: MemDb = {
    photos,
    thumbs,
    meta,
    getDb: async () => {
      throw new Error('not used in tests');
    },
    putProject: async (doc) => {
      projects.set((doc as { id: string }).id, doc);
    },
    getProject: async <T>(id: string) => projects.get(id) as T | undefined,
    listProjects: async () => [],
    deleteProject: async (id) => {
      projects.delete(id);
    },
    putPhoto: async (record) => {
      photos.set(record.id, record);
    },
    getPhoto: async (id) => photos.get(id),
    getPhotoBlob: async (id) => photos.get(id)?.blob,
    listPhotos: async () => [...photos.values()],
    deletePhoto: async (id) => {
      photos.delete(id);
    },
    putThumbnail: async (record) => {
      thumbs.set(record.id, record);
    },
    getThumbnail: async (id) => thumbs.get(id),
    deleteThumbnail: async (id) => {
      thumbs.delete(id);
    },
    setMeta: async (key, value) => {
      meta.set(key, value);
    },
    getMeta: async <T>(key: string) => meta.get(key) as T | undefined,
    deleteMeta: async (key) => {
      meta.delete(key);
    },
    clearAll: async () => {
      photos.clear();
      thumbs.clear();
      meta.clear();
      projects.clear();
    },
    isSupported: () => true,
  };
  return db;
}

interface FakeFileInit {
  type?: string;
  size?: number;
  lastModified?: number;
}

function fakeFile(name: string, init: FakeFileInit = {}): File {
  const bytes = new Uint8Array(Math.min(init.size ?? 8, 64));
  return {
    name,
    type: init.type ?? 'image/jpeg',
    size: init.size ?? 8,
    lastModified: init.lastModified ?? 1_700_000_000_000,
    arrayBuffer: async () => bytes.buffer,
  } as unknown as File;
}

let urlSeq = 0;
function fakeUrls() {
  return {
    createObjectUrl: vi.fn(() => `blob:test/${++urlSeq}`),
    revokeObjectUrl: vi.fn(),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('photoManager.importFiles', () => {
  it('imports supported photos, rejects HEIC and oversized files, and dedupes the batch', async () => {
    const db = memoryDb();
    const urls = fakeUrls();
    const manager = createPhotoManager({ db, ...urls });
    const progress = vi.fn();

    const dup = fakeFile('same.jpg', { lastModified: 5 });
    const result = await manager.importFiles(
      [
        fakeFile('a.jpg'),
        fakeFile('b.png', { type: 'image/png' }),
        fakeFile('unsupported.heic', { type: 'image/heic' }),
        fakeFile('legacy.heic', { type: 'application/octet-stream' }),
        fakeFile('huge.jpg', { size: MAX_PHOTO_BYTES + 1 }),
        dup,
        fakeFile('same.jpg', { lastModified: 5 }),
      ],
      { onProgress: progress },
    );

    expect(result.added.map((r) => r.fileName)).toEqual(['a.jpg', 'b.png', 'same.jpg']);
    expect(result.rejected).toContainEqual({
      name: 'unsupported.heic',
      reason: 'unsupported-format',
    });
    expect(result.rejected).toContainEqual({ name: 'legacy.heic', reason: 'unsupported-format' });
    expect(result.rejected).toContainEqual({ name: 'huge.jpg', reason: 'too-large' });
    expect(result.rejected).toHaveLength(3);
    expect(progress).toHaveBeenLastCalledWith(7, 7);
    expect(db.photos.size).toBe(3);
    expect(db.thumbs.size).toBe(3);
    expect(result.added[0]).toMatchObject({ mimeType: 'image/jpeg', camera: 'Nikon Z6' });
  });

  it('reports zero progress for an empty batch', async () => {
    const manager = createPhotoManager({ db: memoryDb(), ...fakeUrls() });
    const progress = vi.fn();
    await expect(manager.importFiles([], { onProgress: progress })).resolves.toEqual({
      added: [],
      rejected: [],
    });
    expect(progress).toHaveBeenCalledWith(0, 0);
  });
});

describe('photoManager photo lifecycle', () => {
  it('returns refs, caches object URLs, and releases them on remove', async () => {
    const db = memoryDb();
    const urls = fakeUrls();
    const manager = createPhotoManager({ db, ...urls });
    const { added } = await manager.importFiles([fakeFile('x.jpg')]);
    const ref = added[0]!;

    expect((await manager.getPhotoRefs()).map((r) => r.id)).toEqual([ref.id]);

    const first = await manager.getPhotoUrl(ref.id);
    const second = await manager.getPhotoUrl(ref.id);
    expect(first).toBe(second);
    expect(urls.createObjectUrl).toHaveBeenCalledTimes(1);
    expect(await manager.getPhotoUrl('missing')).toBeUndefined();

    await manager.removePhoto(ref.id);
    expect(db.photos.has(ref.id)).toBe(false);
    expect(db.thumbs.has(ref.id)).toBe(false);
    expect(urls.revokeObjectUrl).toHaveBeenCalledWith(first);
    expect(await manager.getPhotoUrl(ref.id)).toBeUndefined();
  });

  it('releaseUrls revokes every cached URL', async () => {
    const db = memoryDb();
    const urls = fakeUrls();
    const manager = createPhotoManager({ db, ...urls });
    const { added } = await manager.importFiles([fakeFile('y.jpg'), fakeFile('z.jpg')]);
    await Promise.all(added.map((r) => manager.getPhotoUrl(r.id)));
    manager.releaseUrls();
    expect(urls.revokeObjectUrl).toHaveBeenCalledTimes(2);
  });
});

describe('usageCount', () => {
  it('walks nested page objects for matching photo nodes', () => {
    const pages = [
      {
        id: 'p1',
        objects: [
          { kind: 'photo', photoId: 'photo-1' },
          { kind: 'text', text: 'hi' },
        ],
      },
      {
        id: 'p2',
        objects: [
          { kind: 'photo', photoId: 'photo-2' },
          { kind: 'photo', photoId: 'photo-1' },
        ],
      },
      { id: 'p3', nested: { deep: [{ kind: 'photo', photoId: 'photo-1' }] } },
    ] as unknown[];
    expect(usageCount('photo-1', pages)).toBe(3);
    expect(usageCount('photo-2', pages)).toBe(1);
    expect(usageCount('nope', pages)).toBe(0);
    expect(usageCount('photo-1', [null, 42, 'x'] as unknown[])).toBe(0);
  });
});

describe('photoManager storage guards', () => {
  it('returns unsupported when navigator.storage is unavailable', async () => {
    const manager = createPhotoManager({ db: memoryDb(), ...fakeUrls() });
    expect(await manager.requestPersistentStorage()).toBe('unsupported');
    expect(await manager.storageEstimate()).toBeUndefined();
  });

  it('maps persist() to granted/denied and reads the estimate', async () => {
    const manager = createPhotoManager({ db: memoryDb(), ...fakeUrls() });
    const persist = vi.fn(async () => true);
    const estimate = vi.fn(async () => ({ usage: 1234, quota: 9999 }));
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persist, estimate },
    });

    expect(await manager.requestPersistentStorage()).toBe('granted');
    expect(await manager.storageEstimate()).toEqual({ usage: 1234, quota: 9999 });

    persist.mockResolvedValueOnce(false);
    expect(await manager.requestPersistentStorage()).toBe('denied');
  });
});
