import { describe, expect, it, vi } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { ProjectDoc } from '@/types/project';
import { createEmptyProject } from './schema';
import {
  MAX_PHOTO_BYTES,
  PACK_MANIFEST,
  openAnyFile,
  openFile,
  openPack,
  saveFile,
  savePack,
} from './projectFile';
import { serializeProject } from './projectService';

function photoDoc(): ProjectDoc {
  return createEmptyProject({
    printProfileId: 'flip-a4-portrait-wall',
    meta: { title: 'Pack', productFamily: 'flip', construction: 'wall', locale: 'ru' },
    photos: [
      {
        id: 'pho_1',
        fileName: 'one.jpg',
        mimeType: 'image/jpeg',
        width: 10,
        height: 10,
        size: 3,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'pho_2',
        fileName: 'two.png',
        mimeType: 'image/png',
        width: 10,
        height: 10,
        size: 3,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
}

const blobs: Record<string, Uint8Array> = {
  pho_1: new Uint8Array([1, 2, 3, 4]),
  pho_2: new Uint8Array([9, 8, 7]),
};

const loader = async (id: string) => blobs[id];

describe('.pcal single file', () => {
  it('round-trips through saveFile/openFile', () => {
    const doc = photoDoc();
    const bytes = saveFile(doc);
    expect(strFromU8(bytes)).toBe(serializeProject(doc));
    const result = openFile(bytes);
    expect(result.ok).toBe(true);
    expect(result.doc).toEqual(doc);
  });

  it('is detected by openAnyFile by extension', async () => {
    const doc = photoDoc();
    const result = await openAnyFile('holiday.pcal', saveFile(doc));
    expect(result.ok).toBe(true);
    expect(result.photos).toBe(0);
  });
});

describe('.pcalz pack', () => {
  it('saves and opens photos back through the injected writer', async () => {
    const doc = photoDoc();
    const pack = await savePack(doc, loader);

    const written = new Map<string, { bytes: Uint8Array; mime: string }>();
    const result = await openPack(pack, async (id, bytes, mime) => {
      written.set(id, { bytes, mime });
    });

    expect(result.doc).toEqual(doc);
    expect(result.photos).toBe(2);
    expect(Array.from(written.get('pho_1')?.bytes ?? [])).toEqual([1, 2, 3, 4]);
    expect(written.get('pho_1')?.mime).toBe('image/jpeg');
  });

  it('stores photos under photos/<id>.<ext> alongside project.json', async () => {
    const pack = await savePack(photoDoc(), loader);
    const entries = unzipSync(pack);
    expect(Object.keys(entries)).toContain(PACK_MANIFEST);
    expect(Object.keys(entries)).toContain('photos/pho_1.jpg');
    expect(Object.keys(entries)).toContain('photos/pho_2.png');
  });

  it('tolerates a missing photo blob', async () => {
    const doc = photoDoc();
    const pack = await savePack(doc, async (id) => (id === 'pho_1' ? blobs.pho_1 : undefined));
    const writer = vi.fn(async () => {});
    const result = await openPack(pack, writer);
    expect(result.photos).toBe(1);
    expect(writer).toHaveBeenCalledTimes(1);
    expect(result.doc.photos).toHaveLength(2);
  });

  it('skips oversized photo entries with a warning', async () => {
    const doc = photoDoc();
    const huge = zipSync({
      [PACK_MANIFEST]: strToU8(serializeProject(doc)),
      'photos/pho_1.jpg': blobs.pho_1 as Uint8Array,
      'photos/pho_2.png': new Uint8Array(16),
    });
    const result = await openPack(huge, async () => {}, { maxPhotoBytes: 8 });
    expect(result.photos).toBe(1);
    expect(result.warnings.some((w) => w.startsWith('oversized-entry'))).toBe(true);
  });

  it('rejects zip-slip entry names', async () => {
    const doc = photoDoc();
    const evil = zipSync({
      [PACK_MANIFEST]: strToU8(serializeProject(doc)),
      '../evil.txt': strToU8('pwn'),
    });
    await expect(openPack(evil, async () => {})).rejects.toThrow(/unsafe-entry/);
  });

  it('returns a friendly result for a corrupted zip via openAnyFile', async () => {
    const corrupt = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 1, 2, 3, 4]);
    const result = await openAnyFile('broken.pcalz', corrupt);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('corrupt-pack');
  });

  it('detects ZIP magic even with the wrong extension', async () => {
    const pack = await savePack(photoDoc(), loader);
    const result = await openAnyFile('misnamed.pcal', pack);
    expect(result.ok).toBe(true);
    expect(result.doc?.photos).toHaveLength(2);
    expect(result.photos).toBe(2);
  });
});

describe('limits', () => {
  it('exposes a 60 MB photo ceiling', () => {
    expect(MAX_PHOTO_BYTES).toBe(60 * 1024 * 1024);
  });
});
