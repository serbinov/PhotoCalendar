import { photoManager } from '@/core/photos/photoManager';
import { demoPhotoThumbUrl, demoPhotoUrl } from '@/lib/demoPhotos';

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

/** Same as `photoUrl` but prefers the 600 px variant for bundled demo photos. */
export async function photoThumbUrl(photoId: string): Promise<string | undefined> {
  const demo = demoPhotoThumbUrl(photoId);
  if (demo) return demo;
  return photoManager.getPhotoUrl(photoId);
}

function loadImageElement(url: string | undefined): Promise<HTMLImageElement | undefined> {
  if (!url) return Promise.resolve(undefined);
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
}

/** Loads a stored photo as an image element for canvas/PDF rendering. */
export async function loadPhotoImage(photoId: string): Promise<HTMLImageElement | undefined> {
  return loadImageElement(await photoUrl(photoId));
}

/** Loads a thumbnail-sized image for previews that do not need print resolution. */
export async function loadThumbPhotoImage(photoId: string): Promise<HTMLImageElement | undefined> {
  return loadImageElement(await photoThumbUrl(photoId));
}
