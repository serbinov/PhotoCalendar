import type { PhotoRef, ProjectDoc } from '@/types';
import { PROJECT_FILE_VERSION, parseProjectFile } from './projectFile';
import { createStoredZip, readStoredZip } from './zip';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const BUNDLE_MANIFEST = 'manifest.json';
export const BUNDLE_PROJECT = 'project.json';

interface BundlePhotoMeta {
  id: string;
  fileName: string;
  mimeType: string;
}

interface BundleManifest {
  version: typeof PROJECT_FILE_VERSION;
  photos: BundlePhotoMeta[];
}

export interface BundlePhoto extends BundlePhotoMeta {
  data: Uint8Array;
}

export interface ProjectBundle {
  doc: ProjectDoc;
  photos: BundlePhoto[];
}

export type BundleParseResult =
  | { ok: true; bundle: ProjectBundle }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'unsupported'; version: number };

/**
 * Builds a `.pcalz` ZIP: project.json + manifest.json + `photos/<id>` blobs.
 * Demo photos have no stored blob and are intentionally skipped — they resolve
 * from bundled assets on any device.
 */
export async function buildProjectBundle(
  doc: ProjectDoc,
  getBlob: (photoId: string) => Promise<Blob | undefined>,
): Promise<Uint8Array> {
  const photos: BundlePhoto[] = [];
  for (const ref of doc.photos) {
    const blob = await getBlob(ref.id);
    if (!blob) continue;
    photos.push({
      id: ref.id,
      fileName: ref.fileName,
      mimeType: blob.type || ref.mimeType,
      data: new Uint8Array(await blob.arrayBuffer()),
    });
  }
  const manifest: BundleManifest = {
    version: PROJECT_FILE_VERSION,
    photos: photos.map(({ id, fileName, mimeType }) => ({ id, fileName, mimeType })),
  };
  const entries = [
    { name: BUNDLE_PROJECT, data: encoder.encode(JSON.stringify(doc)) },
    { name: BUNDLE_MANIFEST, data: encoder.encode(JSON.stringify(manifest)) },
    ...photos.map((photo) => ({ name: `photos/${photo.id}`, data: photo.data })),
  ];
  return createStoredZip(entries);
}

function parseManifest(text: string): BundleManifest | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record['version'] !== PROJECT_FILE_VERSION) return null;
  if (!Array.isArray(record['photos'])) return null;
  const photos: BundlePhotoMeta[] = [];
  for (const item of record['photos']) {
    if (!item || typeof item !== 'object') return null;
    const meta = item as Record<string, unknown>;
    if (
      typeof meta['id'] !== 'string' ||
      !meta['id'] ||
      typeof meta['fileName'] !== 'string' ||
      typeof meta['mimeType'] !== 'string'
    ) {
      return null;
    }
    photos.push({ id: meta['id'], fileName: meta['fileName'], mimeType: meta['mimeType'] });
  }
  return { version: PROJECT_FILE_VERSION, photos };
}

/** Reads a `.pcalz` ZIP; returns a validated doc plus photo blobs. */
export function parseProjectBundle(bytes: Uint8Array): BundleParseResult {
  let entries: Map<string, Uint8Array>;
  try {
    entries = readStoredZip(bytes);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const projectBytes = entries.get(BUNDLE_PROJECT);
  const manifestBytes = entries.get(BUNDLE_MANIFEST);
  if (!projectBytes || !manifestBytes) return { ok: false, reason: 'invalid' };
  const project = parseProjectFile(decoder.decode(projectBytes));
  if (!project.ok) return project;
  const manifest = parseManifest(decoder.decode(manifestBytes));
  if (!manifest) return { ok: false, reason: 'invalid' };
  const photos: BundlePhoto[] = [];
  for (const meta of manifest.photos) {
    const data = entries.get(`photos/${meta.id}`);
    if (!data) continue;
    photos.push({ ...meta, data });
  }
  return { ok: true, bundle: { doc: project.doc, photos } };
}

/** Gives imported photos fresh ids and rewrites every reference in the doc. */
export function rewriteImportedPhotos(
  doc: ProjectDoc,
  copies: Array<{ oldId: string; newRef: PhotoRef }>,
): ProjectDoc {
  const idMap = new Map(copies.map(({ oldId, newRef }) => [oldId, newRef.id]));
  const replace = (value: unknown, depth = 0): unknown => {
    if (depth > 32) return value;
    if (typeof value === 'string') return idMap.get(value) ?? value;
    if (Array.isArray(value)) return value.map((item) => replace(item, depth + 1));
    if (value && typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) result[key] = replace(item, depth + 1);
      return result;
    }
    return value;
  };
  const rewritten = replace(doc) as ProjectDoc;
  const byNewId = new Map(copies.map(({ newRef }) => [newRef.id, newRef]));
  return {
    ...rewritten,
    photos: rewritten.photos.map((ref) => byNewId.get(ref.id) ?? ref),
  };
}
