import { detectContentRect, type ContentRect } from '@/core/photo-analysis/autoCrop';

const MAX_EDGE_PX = 240;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('photo-content-load-failed'));
    image.src = src;
  });
}

/**
 * Detects the usable part of a photo (trims scan/letterbox borders) from a
 * small canvas copy. Browser-only; returns null when the image cannot be read.
 */
export async function detectPhotoContent(src: string): Promise<ContentRect | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const image = await loadImage(src);
    const width = Math.max(1, Math.round(image.naturalWidth || image.width));
    const height = Math.max(1, Math.round(image.naturalHeight || image.height));
    if (width < 4 || height < 4) return null;
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(width, height));
    const sampleW = Math.max(4, Math.round(width * scale));
    const sampleH = Math.max(4, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, sampleW, sampleH);
    const data = context.getImageData(0, 0, sampleW, sampleH).data;
    return detectContentRect(sampleW, sampleH, data);
  } catch {
    return null;
  }
}
