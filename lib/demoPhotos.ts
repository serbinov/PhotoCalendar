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
  architecture: { w: 1200, h: 795, bytes: 163086 },
  art: { w: 1200, h: 800, bytes: 69212 },
  'beach-sunset': { w: 1200, h: 800, bytes: 68854 },
  campfire: { w: 1200, h: 800, bytes: 22546 },
  celebration: { w: 1200, h: 801, bytes: 91408 },
  'city-street': { w: 1200, h: 750, bytes: 221072 },
  'coffee-desk': { w: 1200, h: 675, bytes: 28428 },
  'family-kids': { w: 1200, h: 800, bytes: 76236 },
  family: { w: 1200, h: 800, bytes: 86938 },
  'field-flowers': { w: 1200, h: 902, bytes: 91334 },
  minimal: { w: 1200, h: 801, bytes: 67432 },
  'mountain-lake': { w: 1200, h: 800, bytes: 195374 },
  pet: { w: 900, h: 1200, bytes: 89986 },
  planner: { w: 1200, h: 802, bytes: 41364 },
  'river-valley': { w: 1200, h: 800, bytes: 73910 },
  'sunset-ridge': { w: 1200, h: 800, bytes: 19862 },
  travel: { w: 1200, h: 800, bytes: 178124 },
  vineyard: { w: 1200, h: 795, bytes: 136134 },
  'winter-snow': { w: 1200, h: 800, bytes: 104376 },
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

/** Lightweight 600 px variant for thumbnails and step-1 previews. */
export function demoPhotoThumbUrl(id: string): string | undefined {
  if (!isDemoPhotoId(id)) return undefined;
  const name = id.slice(DEMO_ID_PREFIX.length);
  if (!DEMO_META[name]) return undefined;
  return assetPath(`/photos/thumbs/${name}.webp`);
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
