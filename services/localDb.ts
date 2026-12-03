import type { PhotoRef } from '@/types/project';

export const DB_NAME = 'pcs-db';
export const DB_VERSION = 1;

export const STORE_PROJECTS = 'projects';
export const STORE_PHOTOS = 'photos';
export const STORE_THUMBNAILS = 'thumbnails';
export const STORE_META = 'meta';

export const STORE_NAMES = [STORE_PROJECTS, STORE_PHOTOS, STORE_THUMBNAILS, STORE_META] as const;
export type StoreName = (typeof STORE_NAMES)[number];

export interface PhotoRecord {
  id: string;
  ref: PhotoRef;
  blob: Blob;
}

export interface ThumbnailRecord {
  id: string;
  blob: Blob;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

/** Lightweight list row; the full document is only loaded via `getProject`. */
export interface ProjectSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export class StorageUnavailableError extends Error {
  constructor(message = 'IndexedDB is not available in this environment') {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

/**
 * Structural subset of `idb`'s `IDBPDatabase` used by this module.
 * The real connection is adapted from IndexedDB; tests pass Map-backed ones.
 */
export interface IDBLike {
  get(store: string, key: unknown): Promise<unknown>;
  put(store: string, value: unknown, key?: unknown): Promise<unknown>;
  delete(store: string, key: unknown): Promise<unknown>;
  getAll(store: string): Promise<unknown[]>;
  clear(store: string): Promise<void>;
}

/** Shape of an `IDBOpenDBRequest` as far as this module needs it. */
interface OpenRequestLike {
  result: unknown;
  error?: unknown;
  onsuccess: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onupgradeneeded: ((event: unknown) => void) | null;
  onblocked?: ((event: unknown) => void) | null;
}

/** Minimal `IDBFactory`-like value, satisfied by both `indexedDB` and test shims. */
export interface IDBFactoryLike {
  open(name: string, version?: number): OpenRequestLike;
}

interface IDBDatabaseLike {
  readonly objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string, options?: { keyPath?: string }): unknown;
  transaction(storeNames: string | string[], mode?: string): IDBTransactionLike;
  close?(): void;
}

interface IDBTransactionLike {
  readonly done?: Promise<unknown>;
  readonly objectStoreNames?: { contains(name: string): boolean };
  objectStore(name: string): IDBStoreLike;
  store?(name: string): IDBStoreLike;
}

interface IDBRequestLike {
  onsuccess: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

interface IDBStoreLike {
  get(key: unknown): IDBRequestLike;
  put(value: unknown, key?: unknown): IDBRequestLike;
  delete(key: unknown): IDBRequestLike;
  getAll?(): IDBRequestLike;
  clear?(): IDBRequestLike;
}

function isIndexedDbSupported(factory: IDBFactoryLike | undefined): boolean {
  if (factory) return true;
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function upgrade(database: IDBDatabaseLike): void {
  if (!database.objectStoreNames.contains(STORE_PROJECTS)) {
    database.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
  }
  if (!database.objectStoreNames.contains(STORE_PHOTOS)) {
    database.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
  }
  if (!database.objectStoreNames.contains(STORE_THUMBNAILS)) {
    database.createObjectStore(STORE_THUMBNAILS, { keyPath: 'id' });
  }
  if (!database.objectStoreNames.contains(STORE_META)) {
    database.createObjectStore(STORE_META, { keyPath: 'key' });
  }
}

function openDatabase(factory: IDBFactoryLike): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      upgrade(request.result as IDBDatabaseLike);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexeddb-open-failed'));
  });
}

function requestResult<T>(request: IDBRequestLike): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    request.onsuccess = (event: unknown) => {
      const target = event as { target?: { result?: T } } | undefined;
      resolve(target?.target?.result);
    };
    request.onerror = () => reject(new Error('indexeddb-request-failed'));
  });
}

/**
 * Adapts a real `IDBDatabase` to `IDBLike`. Each operation gets its own
 * transaction and waits for its completion so writes are durable on resolve.
 */
function adaptDatabase(database: IDBDatabaseLike): IDBLike {
  function store(storeName: string): { store: IDBStoreLike; done: Promise<unknown> } {
    const transaction = database.transaction(storeName, 'readwrite');
    const objectStore = (transaction.store ?? transaction.objectStore.bind(transaction))(storeName);
    const done = transaction.done ?? Promise.resolve();
    return { store: objectStore, done };
  }

  return {
    async get(storeName, key) {
      const { store: objectStore } = store(storeName);
      return requestResult(objectStore.get(key));
    },
    async put(storeName, value, key) {
      const { store: objectStore, done } = store(storeName);
      const result = await requestResult(objectStore.put(value, key));
      await done;
      return result;
    },
    async delete(storeName, key) {
      const { store: objectStore, done } = store(storeName);
      await requestResult(objectStore.delete(key));
      await done;
      return undefined;
    },
    async getAll(storeName) {
      const { store: objectStore } = store(storeName);
      if (!objectStore.getAll) return [];
      return (await requestResult<unknown[]>(objectStore.getAll())) ?? [];
    },
    async clear(storeName) {
      const { store: objectStore, done } = store(storeName);
      if (objectStore.clear) await requestResult(objectStore.clear());
      await done;
    },
  };
}

/** Opens once, lazily; a failed open is not cached so callers can retry. */
function lazyConnection(factory: IDBFactoryLike | undefined): () => Promise<IDBLike> {
  let connection: Promise<IDBLike> | null = null;
  return () => {
    if (!isIndexedDbSupported(factory)) return Promise.reject(new StorageUnavailableError());
    if (!connection) {
      const source = factory ?? (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      connection = openDatabase(source as IDBFactoryLike)
        .then((database) => adaptDatabase(database as IDBDatabaseLike))
        .catch((error: unknown) => {
          connection = null;
          throw error;
        });
    }
    return connection;
  };
}

/**
 * Storage API. `getDb()` opens (and upgrades) the database on first use.
 * Pass a factory to use an alternative implementation (tests).
 */
export function createDb(factory?: IDBFactoryLike) {
  const connect = lazyConnection(factory);

  async function getDb(): Promise<IDBLike> {
    return connect();
  }

  async function putProject(doc: unknown): Promise<void> {
    const db = await connect();
    await db.put(STORE_PROJECTS, doc);
  }

  async function getProject<T = unknown>(id: string): Promise<T | undefined> {
    const db = await connect();
    return (await db.get(STORE_PROJECTS, id)) as T | undefined;
  }

  async function listProjects(): Promise<ProjectSummary[]> {
    const db = await connect();
    const rows = await db.getAll(STORE_PROJECTS);
    const summaries: ProjectSummary[] = [];
    for (const row of rows) {
      const doc = row as { id?: unknown; meta?: { title?: unknown }; updatedAt?: unknown };
      if (typeof doc?.id !== 'string') continue;
      summaries.push({
        id: doc.id,
        title: typeof doc.meta?.title === 'string' ? doc.meta.title : '',
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : '',
      });
    }
    return summaries.sort((a, b) =>
      a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
    );
  }

  async function deleteProject(id: string): Promise<void> {
    const db = await connect();
    await db.delete(STORE_PROJECTS, id);
  }

  async function putPhoto(record: PhotoRecord): Promise<void> {
    const db = await connect();
    await db.put(STORE_PHOTOS, record);
  }

  async function getPhoto(id: string): Promise<PhotoRecord | undefined> {
    const db = await connect();
    return (await db.get(STORE_PHOTOS, id)) as PhotoRecord | undefined;
  }

  async function getPhotoBlob(id: string): Promise<Blob | undefined> {
    const record = await getPhoto(id);
    return record?.blob;
  }

  async function listPhotos(): Promise<PhotoRecord[]> {
    const db = await connect();
    const rows = await db.getAll(STORE_PHOTOS);
    return rows.filter((row): row is PhotoRecord => typeof (row as PhotoRecord)?.id === 'string');
  }

  async function deletePhoto(id: string): Promise<void> {
    const db = await connect();
    await db.delete(STORE_PHOTOS, id);
  }

  async function putThumbnail(record: ThumbnailRecord): Promise<void> {
    const db = await connect();
    await db.put(STORE_THUMBNAILS, record);
  }

  async function getThumbnail(id: string): Promise<ThumbnailRecord | undefined> {
    const db = await connect();
    return (await db.get(STORE_THUMBNAILS, id)) as ThumbnailRecord | undefined;
  }

  async function deleteThumbnail(id: string): Promise<void> {
    const db = await connect();
    await db.delete(STORE_THUMBNAILS, id);
  }

  async function setMeta(key: string, value: unknown): Promise<void> {
    const db = await connect();
    await db.put(STORE_META, { key, value } satisfies MetaRecord);
  }

  async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
    const db = await connect();
    const record = (await db.get(STORE_META, key)) as MetaRecord | undefined;
    return record?.value as T | undefined;
  }

  async function deleteMeta(key: string): Promise<void> {
    const db = await connect();
    await db.delete(STORE_META, key);
  }

  async function clearAll(): Promise<void> {
    const db = await connect();
    for (const store of STORE_NAMES) {
      await db.clear(store);
    }
  }

  function isSupported(): boolean {
    return isIndexedDbSupported(factory);
  }

  return {
    getDb,
    putProject,
    getProject,
    listProjects,
    deleteProject,
    putPhoto,
    getPhoto,
    getPhotoBlob,
    listPhotos,
    deletePhoto,
    putThumbnail,
    getThumbnail,
    deleteThumbnail,
    setMeta,
    getMeta,
    deleteMeta,
    clearAll,
    isSupported,
  };
}

export type LocalDb = ReturnType<typeof createDb>;

export const localDb = createDb();
