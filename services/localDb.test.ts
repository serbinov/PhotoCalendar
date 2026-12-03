import { describe, expect, it } from 'vitest';
import type { PhotoRef } from '@/types/project';
import {
  createDb,
  DB_NAME,
  DB_VERSION,
  STORE_NAMES,
  StorageUnavailableError,
  type IDBFactoryLike,
} from './localDb';

/**
 * fake-indexeddb is not a dependency, so the IndexedDB contract is exercised
 * with two small adapters: a Map-backed `IDBLike` (most tests) and a
 * Map-backed `IDBFactory` shim to test the real open/upgrade + request path.
 */

// ---------------------------------------------------------------------------
// Adapter A: minimal ES in-memory IDBFactory (open + object stores)
// ---------------------------------------------------------------------------

interface RequestLike {
  result: unknown;
  error?: unknown;
  onsuccess: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onupgradeneeded: ((event: unknown) => void) | null;
  onblocked?: ((event: unknown) => void) | null;
}

class MapStore {
  constructor(
    readonly rows = new Map<unknown, unknown>(),
    readonly keyPath: string | null = null,
  ) {}

  get(key: unknown): RequestLike {
    return settle(this.rows.get(key));
  }

  put(value: unknown, key?: unknown): RequestLike {
    const resolved = this.keyPath ? (value as Record<string, unknown>)[this.keyPath] : key;
    this.rows.set(resolved, value);
    return settle(resolved);
  }

  delete(key: unknown): RequestLike {
    this.rows.delete(key);
    return settle(undefined);
  }

  getAll(): RequestLike {
    return settle([...this.rows.values()]);
  }

  clear(): RequestLike {
    this.rows.clear();
    return settle(undefined);
  }
}

function settle(result: unknown): RequestLike {
  const request: RequestLike = { result, onsuccess: null, onerror: null, onupgradeneeded: null };
  queueMicrotask(() => request.onsuccess?.({ target: request }));
  return request;
}

class FactoryShim implements IDBFactoryLike {
  readonly openedStores = new Map<string, MapStore>();

  open(_name: string, _version?: number): RequestLike {
    const connection = new ShimConnection(this);
    const request: RequestLike = {
      result: connection,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
    queueMicrotask(() => {
      request.onupgradeneeded?.({ target: request });
      queueMicrotask(() => request.onsuccess?.({ target: request }));
    });
    return request;
  }
}

class ShimConnection {
  readonly stores: MapStore[] = [];
  readonly storeMap = new Map<string, MapStore>();
  readonly objectStoreNames = { contains: (name: string) => this.storeMap.has(name) };

  constructor(private readonly factory: FactoryShim) {}

  createObjectStore(name: string, options?: { keyPath?: string }): void {
    const store = new MapStore(new Map(), options?.keyPath ?? null);
    this.stores.push(store);
    this.storeMap.set(name, store);
    this.factory.openedStores.set(name, store);
  }

  transaction(): { done: Promise<void>; objectStore: (name: string) => MapStore } {
    return { done: Promise.resolve(), objectStore: (name) => this.storeMap.get(name) as MapStore };
  }

  close(): void {}
}

function makeRef(overrides: Partial<PhotoRef> = {}): PhotoRef {
  return {
    id: 'p1',
    fileName: 'beach.jpg',
    mimeType: 'image/jpeg',
    width: 3000,
    height: 2000,
    size: 1024,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('localDb', () => {
  it('declares the DB identity and four stores', () => {
    expect(DB_NAME).toBe('pcs-db');
    expect(DB_VERSION).toBe(1);
    expect(STORE_NAMES).toEqual(['projects', 'photos', 'thumbnails', 'meta']);
  });

  it('throws StorageUnavailableError when no IndexedDB exists', async () => {
    const db = createDb();
    expect(db.isSupported()).toBe(false);
    await expect(db.getDb()).rejects.toBeInstanceOf(StorageUnavailableError);
    await expect(db.listPhotos()).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it('opens/upgrades through an injected IDBFactory and persists photos + thumbnails', async () => {
    const db = createDb(new FactoryShim());
    const ref = makeRef();
    const blob = new Blob(['full'], { type: 'image/jpeg' });
    await db.putPhoto({ id: ref.id, ref, blob });
    await db.putThumbnail({ id: ref.id, blob: new Blob(['thumb'], { type: 'image/jpeg' }) });

    expect((await db.getPhoto(ref.id))?.ref).toEqual(ref);
    expect(await db.getPhotoBlob(ref.id)).toBe(blob);
    expect(await db.listPhotos()).toHaveLength(1);
    expect(await db.getThumbnail(ref.id)).toMatchObject({ id: ref.id });

    await db.deletePhoto(ref.id);
    await db.deleteThumbnail(ref.id);
    expect(await db.getPhoto(ref.id)).toBeUndefined();
    expect(await db.getThumbnail(ref.id)).toBeUndefined();
  });

  it('round-trips an opaque ProjectDoc-shaped project and lists summaries newest-first', async () => {
    const db = createDb(new FactoryShim());
    const doc = {
      id: 'proj-1',
      schemaVersion: 1,
      meta: { title: 'Summer 2027' },
      pages: [],
      updatedAt: '2026-05-01T10:00:00.000Z',
    };
    await db.putProject(doc);
    await db.putProject({
      id: 'proj-2',
      meta: { title: 'Older' },
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await db.putProject({
      id: 'proj-3',
      meta: { title: 'Newest' },
      updatedAt: '2026-07-01T00:00:00.000Z',
    });

    expect(await db.getProject('proj-1')).toEqual(doc);
    expect(await db.getProject('missing')).toBeUndefined();
    expect((await db.listProjects()).map((p) => p.id)).toEqual(['proj-3', 'proj-1', 'proj-2']);
    expect((await db.listProjects())[0]).toEqual({
      id: 'proj-3',
      title: 'Newest',
      updatedAt: '2026-07-01T00:00:00.000Z',
    });

    await db.deleteProject('proj-1');
    expect((await db.listProjects()).map((p) => p.id)).toEqual(['proj-3', 'proj-2']);
  });

  it('keeps generic key/value meta and clears every store', async () => {
    const db = createDb(new FactoryShim());
    await db.setMeta('activeProjectId', 'proj-9');
    await db.setMeta('schemaVersion', 3);
    expect(await db.getMeta('activeProjectId')).toBe('proj-9');
    expect(await db.getMeta<number>('schemaVersion')).toBe(3);
    await db.deleteMeta('schemaVersion');
    expect(await db.getMeta('schemaVersion')).toBeUndefined();

    await db.putPhoto({ id: 'x', ref: makeRef({ id: 'x' }), blob: new Blob(['x']) });
    await db.clearAll();
    expect(await db.getMeta('activeProjectId')).toBeUndefined();
    expect(await db.listPhotos()).toEqual([]);
  });
});
