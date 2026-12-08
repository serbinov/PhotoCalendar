import type { PhotoRef } from '@/types';
import { assetPath } from '@/lib/asset';

/**
 * Demo photos are bundled in `public/photos` and are never copied into
 * IndexedDB. They are addressed by a stable id (`demo:<basename>`) and served
 * straight from the static asset URL, so the wizard starts without decoding,
 * re-encoding or writing 13 photos on every visit.
 */
export const DEMO_ID_PREFIX = 'demo:';

const DEMO_CREATED_AT = '2026-01-01T00:00:00.000Z';

interface DemoMeta {
  w: number;
  h: number;
  bytes: number;
}

const DEMO_META: Record<string, DemoMeta> = {
  architecture: { w: 1600, h: 1060, bytes: 253170 },
  art: { w: 1400, h: 933, bytes: 81944 },
  'beach-sunset': { w: 1600, h: 1067, bytes: 106282 },
  campfire: { w: 1600, h: 1067, bytes: 30670 },
  celebration: { w: 1400, h: 935, bytes: 101466 },
  'city-street': { w: 1600, h: 1000, bytes: 351798 },
  'coffee-desk': { w: 1600, h: 900, bytes: 39288 },
  'family-kids': { w: 1600, h: 1067, bytes: 114562 },
  family: { w: 1400, h: 933, bytes: 108886 },
  'field-flowers': { w: 1600, h: 1202, bytes: 116740 },
  minimal: { w: 1400, h: 934, bytes: 83682 },
  'mountain-lake': { w: 1600, h: 1067, bytes: 299132 },
  pet: { w: 1200, h: 1600, bytes: 123632 },
  planner: { w: 1400, h: 936, bytes: 44998 },
  'river-valley': { w: 1600, h: 1067, bytes: 113574 },
  'sunset-ridge': { w: 1600, h: 1067, bytes: 29992 },
  travel: { w: 1400, h: 933, bytes: 218580 },
  vineyard: { w: 1600, h: 1060, bytes: 215462 },
  'winter-snow': { w: 1600, h: 1067, bytes: 176136 },
};

function demoName(src: string): string {
  return (src.split('/').pop() ?? '').replace(/\.webp$/i, '');
}

export function isDemoPhotoId(id: string): boolean {
  return id.startsWith(DEMO_ID_PREFIX);
}

/** Same-origin URL for a bundled demo photo, or `undefined` for other ids. */
export function demoPhotoUrl(id: string): string | undefined {
  if (!isDemoPhotoId(id)) return undefined;
  const name = id.slice(DEMO_ID_PREFIX.length);
  if (!DEMO_META[name]) return undefined;
  return assetPath(`/photos/${name}.webp`);
}

/**
 * Builds metadata-only `PhotoRef`s for bundled demo photos.
 * Synchronous so the first render already has photos and thumbnails don't
 * re-render from placeholders.
 */
export function demoPhotoRefs(sources: readonly string[]): PhotoRef[] {
  const refs: PhotoRef[] = [];
  const seen = new Set<string>();
  for (const src of sources) {
    const name = demoName(src);
    const meta = DEMO_META[name];
    if (!meta) continue;
    const id = `${DEMO_ID_PREFIX}${name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    refs.push({
      id,
      fileName: `${name}.webp`,
      mimeType: 'image/webp',
      width: meta.w,
      height: meta.h,
      size: meta.bytes,
      createdAt: DEMO_CREATED_AT,
    });
  }
  return refs;
}

export async function importDemoPhotos(sources: readonly string[]): Promise<PhotoRef[]> {
  return demoPhotoRefs(sources);
}
