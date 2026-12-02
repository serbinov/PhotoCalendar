import type { PhotoRef } from '@/types';
import { photoManager } from '@/core/photos/photoManager';
import {
  analyzePixels,
  withFocus,
  type FocusPoint,
  type PhotoAnalysis,
} from '@/core/photo-analysis/photoAnalyzer';

const MAX_EDGE = 320;
const cache = new Map<string, PhotoAnalysis>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('photo-analyze-load-failed'));
    image.src = src;
  });
}

async function analyzeOne(ref: PhotoRef): Promise<PhotoAnalysis | null> {
  const cached = cache.get(ref.id);
  if (cached) return cached;
  const url = await photoManager.getPhotoUrl(ref.id);
  if (!url) return null;
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth || ref.width;
    const height = image.naturalHeight || ref.height;
    if (!width || !height) return null;
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const analysis = analyzePixels(ref.id, width, height, pixels);
    cache.set(ref.id, analysis);
    return analysis;
  } catch {
    return null;
  }
}

/**
 * Analyzes the photo set locally (canvas only, no uploads). Focus overrides
 * are applied on top of cached pixel statistics.
 */
export async function analyzePhotos(
  photos: PhotoRef[],
  focusById: Record<string, FocusPoint> = {},
  onProgress?: (done: number, total: number) => void,
): Promise<PhotoAnalysis[]> {
  const result: PhotoAnalysis[] = [];
  let done = 0;
  for (const photo of photos) {
    const analysis = await analyzeOne(photo);
    if (analysis) {
      const focus = focusById[photo.id];
      result.push(focus ? withFocus(analysis, focus) : analysis);
    }
    done += 1;
    onProgress?.(done, photos.length);
  }
  return result;
}

export function clearAnalysisCache(): void {
  cache.clear();
}
