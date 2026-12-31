import type { PhotoRef } from '@/types';

/** Newly added photos, without files that are already in the calendar. */
export function onlyNewPhotos(existing: PhotoRef[], added: PhotoRef[]): PhotoRef[] {
  const key = (photo: PhotoRef) => `${photo.fileName}:${photo.width}x${photo.height}`;
  const known = new Set(existing.map(key));
  return added.filter((photo) => !known.has(key(photo)));
}

/**
 * Puts added photos on pages that repeat a photo already used earlier.
 * Pages with a unique photo or a hand-made crop stay as they are.
 */
export function fillRepeatedSlots<T extends { photoId?: string; crop?: unknown }>(
  slots: Record<string, T>,
  keys: string[],
  added: PhotoRef[],
): Record<string, T> {
  const next = { ...slots };
  const seen = new Set<string>();
  const queue = [...added];
  for (const key of keys) {
    const slot = next[key];
    if (!slot) continue;
    if (slot.photoId && !seen.has(slot.photoId)) {
      seen.add(slot.photoId);
      continue;
    }
    if (slot.crop) continue;
    const photo = queue.shift();
    if (!photo) break;
    next[key] = { ...slot, photoId: photo.id };
  }
  return next;
}
