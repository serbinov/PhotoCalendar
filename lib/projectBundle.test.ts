import { describe, expect, it } from 'vitest';
import type { PhotoRef, ProjectDoc } from '@/types';
import { PROJECT_FILE_VERSION } from './projectFile';
import { buildProjectBundle, parseProjectBundle, rewriteImportedPhotos } from './projectBundle';

function photo(id: string): PhotoRef {
  return {
    id,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    width: 100,
    height: 80,
    size: 3,
    createdAt: '2027-01-01T00:00:00.000Z',
  };
}

function doc(): ProjectDoc {
  return {
    schemaVersion: PROJECT_FILE_VERSION,
    id: 'project-1',
    meta: { title: 'Ивановы', productFamily: 'flip', construction: 'wire-wall' },
    printProfileId: 'flip-a4-portrait-wall',
    photos: [photo('p1')],
    pages: [
      {
        id: 'page-1',
        objects: [{ id: 'node-1', kind: 'photo', photoId: 'p1' }],
      },
    ],
    events: [],
    calendar: { year: 2027 },
  } as unknown as ProjectDoc;
}

function fakeBlob(bytes: number[], type = 'image/jpeg'): Blob {
  return {
    type,
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  } as Blob;
}

describe('project bundle', () => {
  it('builds and parses a bundle with photos', async () => {
    const bytes = await buildProjectBundle(doc(), async (id) =>
      id === 'p1' ? fakeBlob([9, 8, 7]) : undefined,
    );
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    const result = parseProjectBundle(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.doc.meta.title).toBe('Ивановы');
    expect(result.bundle.photos).toHaveLength(1);
    expect(Array.from(result.bundle.photos[0]!.data)).toEqual([9, 8, 7]);
  });

  it('skips photos without stored blobs', async () => {
    const bytes = await buildProjectBundle(doc(), async () => undefined);
    const result = parseProjectBundle(bytes);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.bundle.photos).toEqual([]);
  });

  it('rejects non-bundle payloads', () => {
    expect(parseProjectBundle(new Uint8Array([1, 2, 3]))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rewrites photo ids across the document', () => {
    const newRef: PhotoRef = { ...photo('p2'), size: 3 };
    const rewritten = rewriteImportedPhotos(doc(), [{ oldId: 'p1', newRef }]);
    expect(rewritten.photos[0]?.id).toBe('p2');
    expect(JSON.stringify(rewritten.pages)).toContain('"photoId":"p2"');
  });
});
