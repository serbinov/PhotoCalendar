import type { PhotoRef } from '@/types';
import { photoManager } from '@/core/photos/photoManager';
import { assetPath } from '@/lib/asset';

const MAX_EDGE_PX = 1600;

function loadElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`demo-photo-load-failed: ${src}`));
    image.src = src;
  });
}

async function localImageToFile(src: string): Promise<File | null> {
  if (typeof document === 'undefined') return null;
  const image = await loadElement(assetPath(src));
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) return null;

  const scale = Math.min(1, MAX_EDGE_PX / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  if (!blob) return null;
  const name = src.split('/').pop() ?? 'demo.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}

/**
 * Copies bundled demo photos into local IndexedDB so a project can reference
 * real photo ids. Uses only same-origin files and canvas — no network calls.
 */
export async function importDemoPhotos(sources: readonly string[]): Promise<PhotoRef[]> {
  const files: File[] = [];
  for (const src of sources) {
    try {
      const file = await localImageToFile(src);
      if (file) files.push(file);
    } catch {
      // Skip an unreadable demo photo; the layout falls back to placeholders.
    }
  }
  if (!files.length) return [];
  const result = await photoManager.importFiles(files, { maxEdgePx: MAX_EDGE_PX });
  return result.added;
}
