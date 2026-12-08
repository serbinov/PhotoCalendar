import { photoManager } from '@/core/photos/photoManager';
import { demoPhotoUrl } from '@/lib/demoPhotos';

/**
 * Resolves a photo id to a displayable URL.
 * Demo photos are served straight from the bundled assets; user photos come
 * from IndexedDB through the photo manager.
 */
export async function photoUrl(photoId: string): Promise<string | undefined> {
  const demo = demoPhotoUrl(photoId);
  if (demo) return demo;
  return photoManager.getPhotoUrl(photoId);
}

/** Loads a stored photo as an image element for canvas/PDF rendering. */
export async function loadPhotoImage(photoId: string): Promise<HTMLImageElement | undefined> {
  const url = await photoUrl(photoId);
  if (!url) return undefined;
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
}
