import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import type { ProjectDoc } from '@/types/project';
import { deserializeProject, serializeProject } from './projectService';

export const PCAL_EXTENSION = '.pcal';
export const PCALZ_EXTENSION = '.pcalz';
export const PCAL_MIME = 'application/json';
export const PCALZ_MIME = 'application/zip';
export const PACK_MANIFEST = 'project.json';
export const MAX_PHOTO_BYTES = 60 * 1024 * 1024;

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04] as const;

export type PhotoLoader = (id: string) => Promise<Uint8Array | undefined>;
export type PhotoWriter = (id: string, bytes: Uint8Array, mime: string) => Promise<void>;

export interface OpenPackResult {
  doc: ProjectDoc;
  photos: number;
  warnings: string[];
}

export interface OpenAnyFileResult {
  ok: boolean;
  doc?: ProjectDoc;
  photos: number;
  error?: string;
  warnings: string[];
}

export interface SavePackOptions {
  maxPhotoBytes?: number;
}

function hasZipMagic(bytes: Uint8Array): boolean {
  if (bytes.length < ZIP_MAGIC.length) return false;
  return ZIP_MAGIC.every((byte, index) => bytes[index] === byte);
}

function extOf(name: string): string {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  return dot === -1 ? '' : lower.slice(dot);
}

function isUnsafeEntryName(name: string): boolean {
  if (!name) return true;
  if (name.includes('..')) return true;
  if (/^[a-zA-Z]:/.test(name)) return true;
  if (name.startsWith('/') || name.startsWith('\\')) return true;
  return false;
}

function extensionFor(mime: string, fileName: string | undefined): string {
  const fromName = fileName ? extOf(fileName) : '';
  if (fromName && fromName.length > 1 && fromName.length <= 6) return fromName;
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/avif': '.avif',
    'image/heic': '.heic',
  };
  return map[mime] ?? '.bin';
}

function photoEntryName(doc: ProjectDoc, photoId: string): string {
  const photo = doc.photos.find((item) => item.id === photoId);
  const ext = extensionFor(photo?.mimeType ?? '', photo?.fileName);
  return `photos/${photoId}${ext}`;
}

export function saveFile(doc: ProjectDoc): Uint8Array {
  return strToU8(serializeProject(doc));
}

export async function savePack(
  doc: ProjectDoc,
  getPhotoBlob: PhotoLoader,
  options: SavePackOptions = {},
): Promise<Uint8Array> {
  const maxBytes = options.maxPhotoBytes ?? MAX_PHOTO_BYTES;
  const entries: Record<string, Uint8Array> = {
    [PACK_MANIFEST]: strToU8(serializeProject(doc)),
  };

  for (const photo of doc.photos) {
    if (!photo.id) continue;
    let bytes: Uint8Array | undefined;
    try {
      bytes = await getPhotoBlob(photo.id);
    } catch {
      bytes = undefined;
    }
    if (!bytes || bytes.byteLength > maxBytes) continue;
    entries[photoEntryName(doc, photo.id)] = bytes;
  }

  return zipSync(entries, { level: 1 });
}

export async function openPack(
  bytes: Uint8Array,
  writePhoto: PhotoWriter,
  options: SavePackOptions = {},
): Promise<OpenPackResult> {
  const maxBytes = options.maxPhotoBytes ?? MAX_PHOTO_BYTES;
  const warnings: string[] = [];

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch (error) {
    throw new Error(`corrupt-pack: ${error instanceof Error ? error.message : String(error)}`);
  }

  for (const name of Object.keys(files)) {
    if (isUnsafeEntryName(name)) {
      throw new Error(`unsafe-entry: ${name}`);
    }
  }

  const manifestRaw = files[PACK_MANIFEST];
  if (!manifestRaw) {
    throw new Error('missing-manifest');
  }

  const parsed = deserializeProject(strFromU8(manifestRaw));
  if (!parsed.ok || !parsed.doc) {
    throw new Error(`corrupt-manifest: ${parsed.error ?? 'invalid-document'}`);
  }
  const doc = parsed.doc;
  if (parsed.migrated) warnings.push('migrated');

  let photos = 0;
  for (const [name, data] of Object.entries(files)) {
    if (name === PACK_MANIFEST) continue;
    if (!name.startsWith('photos/')) {
      warnings.push(`unexpected-entry: ${name}`);
      continue;
    }
    if (data.byteLength > maxBytes) {
      warnings.push(`oversized-entry: ${name}`);
      continue;
    }
    const base = name.slice('photos/'.length);
    const dot = base.lastIndexOf('.');
    const id = dot === -1 ? base : base.slice(0, dot);
    if (!id) {
      warnings.push(`ambiguous-entry: ${name}`);
      continue;
    }
    const ref = doc.photos.find((photo) => photo.id === id);
    try {
      await writePhoto(id, data, ref?.mimeType ?? 'application/octet-stream');
      photos += 1;
    } catch (error) {
      warnings.push(`write-failed: ${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return { doc, photos, warnings };
}

export function openFile(bytes: Uint8Array): { ok: boolean; doc?: ProjectDoc; error?: string } {
  let text: string;
  try {
    text = strFromU8(bytes);
  } catch (error) {
    return { ok: false, error: `invalid-bytes: ${error instanceof Error ? error.message : String(error)}` };
  }
  const parsed = deserializeProject(text);
  if (!parsed.ok || !parsed.doc) {
    return { ok: false, error: parsed.error ?? 'invalid-document' };
  }
  return { ok: true, doc: parsed.doc };
}

export async function openAnyFile(
  name: string,
  bytes: Uint8Array,
  writePhoto: PhotoWriter = async () => {},
): Promise<OpenAnyFileResult> {
  const ext = extOf(name);
  const isZip = hasZipMagic(bytes) || ext === PCALZ_EXTENSION;

  if (isZip) {
    try {
      const result = await openPack(bytes, writePhoto);
      return { ok: true, doc: result.doc, photos: result.photos, warnings: result.warnings };
    } catch (error) {
      return {
        ok: false,
        photos: 0,
        error: error instanceof Error ? error.message : String(error),
        warnings: [],
      };
    }
  }

  if (ext === PCAL_EXTENSION || !ext) {
    const result = openFile(bytes);
    if (!result.ok) return { ok: false, photos: 0, error: result.error, warnings: [] };
    return { ok: true, doc: result.doc, photos: 0, warnings: [] };
  }

  return { ok: false, photos: 0, error: `unsupported-extension: ${ext}`, warnings: [] };
}
