import { uid } from '@/lib/utils';
import type { PhotoRef } from '@/types/project';
import { createDb, localDb, type LocalDb } from '@/services/localDb';
import { downscaleImage, makeThumbnail, readExif } from './imagePipeline';

export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
export const DEFAULT_MAX_EDGE_PX = 4096;

export const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type RejectionReason = 'unsupported-format' | 'too-large';

export interface RejectedFile {
  name: string;
  reason: RejectionReason;
}

export interface ImportResult {
  added: PhotoRef[];
  rejected: RejectedFile[];
}

export interface ImportOptions {
  maxEdgePx?: number;
  onProgress?: (done: number, total: number) => void;
}

export type PersistStatus = 'granted' | 'denied' | 'unsupported';

export interface StorageEstimate {
  usage: number;
  quota: number;
}

export interface PhotoManagerOptions {
  db?: LocalDb;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
}

interface NavigatorWithStorage {
  storage?: {
    persist?: () => Promise<boolean>;
    estimate?: () => Promise<{ usage?: number; quota?: number }>;
  };
}

const EXTENSION_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

function mimeOf(file: File): string {
  const type = typeof file.type === 'string' ? file.type.toLowerCase() : '';
  if (type) return type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME[extension] ?? '';
}

function isAcceptedMime(mime: string): boolean {
  return (ACCEPTED_MIME_TYPES as readonly string[]).includes(mime);
}

function batchKey(file: File): string {
  return `${file.size}|${file.name}|${file.lastModified ?? 0}`;
}

/** Walks arbitrary page-ish structures looking for `kind: 'photo'` nodes. */
export function usageCount(photoId: string, pages: unknown[]): number {
  let count = 0;
  const visit = (value: unknown, depth: number): void => {
    if (depth > 32 || value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    const node = value as Record<string, unknown>;
    if (node['kind'] === 'photo' && node['photoId'] === photoId) count += 1;
    for (const key of Object.keys(node)) {
      if (key === 'kind' || key === 'photoId') continue;
      visit(node[key], depth + 1);
    }
  };
  for (const page of pages) visit(page, 0);
  return count;
}

function resolveNavigator(): NavigatorWithStorage | undefined {
  if (typeof navigator === 'undefined' || !navigator) return undefined;
  return navigator as unknown as NavigatorWithStorage;
}

export function createPhotoManager(options: PhotoManagerOptions = {}) {
  const db = options.db ?? localDb;
  const createUrl =
    options.createObjectUrl ??
    ((blob: Blob) =>
      typeof URL !== 'undefined' ? URL.createObjectURL(blob) : `memory:${uid('photo')}`);
  const revokeUrl = options.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
  const urlCache = new Map<string, string>();

  function dropUrl(id: string): void {
    const url = urlCache.get(id);
    if (!url) return;
    try {
      revokeUrl(url);
    } catch {
      // ignore: object URL may not be revocable in this environment
    }
    urlCache.delete(id);
  }

  async function importFiles(files: File[], opts: ImportOptions = {}): Promise<ImportResult> {
    const maxEdgePx = opts.maxEdgePx ?? DEFAULT_MAX_EDGE_PX;
    const total = files.length;
    const added: PhotoRef[] = [];
    const rejected: RejectedFile[] = [];
    const seen = new Set<string>();

    if (total === 0) {
      opts.onProgress?.(0, 0);
      return { added, rejected };
    }

    let done = 0;
    for (const file of files) {
      try {
        const name = file.name ?? '';
        const mime = mimeOf(file);
        if (!isAcceptedMime(mime)) {
          rejected.push({ name, reason: 'unsupported-format' });
          continue;
        }
        if (file.size > MAX_PHOTO_BYTES) {
          rejected.push({ name, reason: 'too-large' });
          continue;
        }
        const key = batchKey(file);
        if (seen.has(key)) continue;
        seen.add(key);

        const exif = await readExif(file);
        const scaled = await downscaleImage(file, { maxEdgePx, type: 'image/jpeg', quality: 0.9 });
        const storedBlob = scaled.blob !== file ? scaled.blob : file;
        const size = await scaledDimensions(storedBlob, scaled.width, scaled.height);

        if (typeof createImageBitmap === 'function' && !(size.width > 0 && size.height > 0)) {
          rejected.push({ name, reason: 'unsupported-format' });
          continue;
        }

        const id = uid('photo');
        const ref: PhotoRef = {
          id,
          fileName: name,
          mimeType: mime,
          width: size.width,
          height: size.height,
          size: storedBlob.size,
          createdAt: new Date().toISOString(),
        };
        if (exif.capturedAt) ref.capturedAt = exif.capturedAt;
        if (exif.camera) ref.camera = exif.camera;

        const thumbnail = await makeThumbnail(storedBlob);
        await db.putPhoto({ id, ref, blob: storedBlob });
        await db.putThumbnail({ id, blob: thumbnail });
        added.push(ref);
      } catch {
        rejected.push({ name: file.name ?? '', reason: 'unsupported-format' });
      } finally {
        done += 1;
        opts.onProgress?.(done, total);
      }
    }

    return { added, rejected };
  }

  async function scaledDimensions(
    blob: Blob,
    width: number,
    height: number,
  ): Promise<{ width: number; height: number }> {
    if (width > 0 && height > 0) return { width, height };
    if (typeof createImageBitmap !== 'function') return { width, height };
    try {
      const bitmap = await createImageBitmap(blob);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return size;
    } catch {
      return { width, height };
    }
  }

  async function getPhotoRefs(): Promise<PhotoRef[]> {
    const records = await db.listPhotos();
    return records.map((record) => record.ref);
  }

  async function getPhotoUrl(id: string): Promise<string | undefined> {
    const cached = urlCache.get(id);
    if (cached) return cached;
    const blob = await db.getPhotoBlob(id);
    if (!blob) return undefined;
    const url = createUrl(blob);
    urlCache.set(id, url);
    return url;
  }

  async function getThumbnailUrl(id: string): Promise<string | undefined> {
    const cached = urlCache.get(`thumb:${id}`);
    if (cached) return cached;
    const thumbnail = await db.getThumbnail(id);
    if (!thumbnail) return undefined;
    const url = createUrl(thumbnail.blob);
    urlCache.set(`thumb:${id}`, url);
    return url;
  }

  async function removePhoto(id: string): Promise<void> {
    await db.deletePhoto(id);
    await db.deleteThumbnail(id);
    dropUrl(id);
    dropUrl(`thumb:${id}`);
  }

  function releaseUrls(): void {
    for (const id of [...urlCache.keys()]) dropUrl(id);
  }

  async function requestPersistentStorage(): Promise<PersistStatus> {
    const nav = resolveNavigator();
    const storage = nav?.storage;
    if (!storage || typeof storage.persist !== 'function') return 'unsupported';
    try {
      return (await storage.persist()) ? 'granted' : 'denied';
    } catch {
      return 'unsupported';
    }
  }

  async function storageEstimate(): Promise<StorageEstimate | undefined> {
    const nav = resolveNavigator();
    const storage = nav?.storage;
    if (!storage || typeof storage.estimate !== 'function') return undefined;
    try {
      const estimate = await storage.estimate();
      return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
    } catch {
      return undefined;
    }
  }

  async function getPhotoBlob(id: string): Promise<Blob | undefined> {
    return db.getPhotoBlob(id);
  }

  /** Stores a photo blob supplied by a project bundle without re-encoding. */
  async function savePhotoBlob(ref: PhotoRef, blob: Blob): Promise<void> {
    await db.putPhoto({ id: ref.id, ref, blob });
  }

  return {
    importFiles,
    getPhotoRefs,
    getPhotoUrl,
    getThumbnailUrl,
    getPhotoBlob,
    savePhotoBlob,
    removePhoto,
    usageCount,
    requestPersistentStorage,
    storageEstimate,
    releaseUrls,
    isStorageSupported: () => db.isSupported(),
  };
}

export type PhotoManager = ReturnType<typeof createPhotoManager>;

export const photoManager: PhotoManager = createPhotoManager();

/** Convenience re-export so callers can build isolated managers in tests. */
export { createDb };
