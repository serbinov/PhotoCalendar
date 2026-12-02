import { photoManager } from '@/core/photos/photoManager';

/** Loads a stored photo as an image element for canvas/PDF rendering. */
export async function loadPhotoImage(photoId: string): Promise<HTMLImageElement | undefined> {
  const url = await photoManager.getPhotoUrl(photoId);
  if (!url) return undefined;
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
}
