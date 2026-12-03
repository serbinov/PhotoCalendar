import type { PhotoFilters } from '@/types/editor';
import type { PhotoRef } from '@/types/project';

export interface ExifData {
  capturedAt?: string;
  camera?: string;
  orientation?: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface FrameMm {
  w: number;
  h: number;
}

export type CanvasMimeType = 'image/jpeg' | 'image/webp';

export interface DownscaleOptions {
  maxEdgePx: number;
  type?: CanvasMimeType;
  quality?: number;
}

export interface DownscaleResult {
  blob: Blob;
  width: number;
  height: number;
}

export interface PrintWarnings {
  dpi: number;
  low: boolean;
  veryLow: boolean;
}

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

interface DecodedBitmap extends ImageBitmap {
  width: number;
  height: number;
}

type GlobalWithCanvas = typeof globalThis & {
  OffscreenCanvas?: typeof OffscreenCanvas;
  createImageBitmap?: (file: Blob) => Promise<ImageBitmap>;
};

function globalScope(): GlobalWithCanvas {
  return globalThis as GlobalWithCanvas;
}

/** Longest edge of the image, guarding against zero/negative dimensions. */
export function longestEdge(size: Size): number {
  return Math.max(size.width, size.height, 0);
}

/**
 * Reads EXIF metadata through `exifr`. Orientation is returned only as a raw
 * tag; at decode time we rely on `imageOrientation: 'from-image'` (see
 * `decodeSource`) so that pixels are already upright. Never throws.
 */
export async function readExif(file: Blob): Promise<ExifData> {
  try {
    const { parse } = await import('exifr');
    const raw = (await parse(file, {
      tiff: true,
      ifd0: { pick: ['Make', 'Model', 'Orientation'] },
      exif: { pick: ['DateTimeOriginal', 'CreateDate'] },
    })) as Record<string, unknown> | undefined;
    if (!raw) return {};

    const result: ExifData = {};
    const createDate = raw['CreateDate'];
    const original = raw['DateTimeOriginal'];
    const date =
      original instanceof Date ? original : createDate instanceof Date ? createDate : undefined;
    if (date && !Number.isNaN(date.getTime())) result.capturedAt = date.toISOString();

    const make = typeof raw['Make'] === 'string' ? raw['Make'].trim() : '';
    const model = typeof raw['Model'] === 'string' ? raw['Model'].trim() : '';
    const camera = [make, model].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (camera) result.camera = camera;

    const orientation = raw['Orientation'] ?? raw['orientation'];
    if (typeof orientation === 'number' && Number.isFinite(orientation))
      result.orientation = orientation;

    return result;
  } catch {
    return {};
  }
}

const DECODE_TIMEOUT_MS = 50;

/**
 * jsdom does not wire `Image` decoding (load never fires), so skip the
 * `<img>` path there instead of waiting on a decode that cannot complete.
 */
function hasHtmlImageDecoder(): boolean {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('image-decode-timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function decodeSource(file: Blob): Promise<DecodedSource | null> {
  const scope = globalScope();
  if (typeof scope.createImageBitmap === 'function') {
    try {
      const bitmap = (await scope.createImageBitmap(file, {
        imageOrientation: 'from-image',
      } as ImageBitmapOptions)) as DecodedBitmap;
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path.
    }
  }

  const doc = typeof document !== 'undefined' ? document : undefined;
  if (!doc || !hasHtmlImageDecoder()) return null;
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;

  const url = URL.createObjectURL(file);
  try {
    const image = await withTimeout(
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('image-decode-failed'));
        img.src = url;
      }),
      DECODE_TIMEOUT_MS,
    );
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    return { source: image, width, height, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

/** Dimensions of a decoded image. Returns `{ 0, 0 }` when decoding is impossible (jsdom). */
export async function loadImageSize(file: Blob): Promise<Size> {
  try {
    const decoded = await decodeSource(file);
    if (!decoded) return { width: 0, height: 0 };
    const size = { width: decoded.width, height: decoded.height };
    decoded.close();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}

function createCanvas(
  width: number,
  height: number,
): {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
} | null {
  const scope = globalScope();
  if (typeof scope.OffscreenCanvas === 'function') {
    const canvas = new scope.OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (context) return { canvas, context };
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context) return { canvas, context };
  }
  return null;
}

function canvasToBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  type: CanvasMimeType,
  quality: number,
): Promise<Blob | null> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type, quality }).catch(() => null);
  }
  const htmlCanvas = canvas as HTMLCanvasElement;
  if (typeof htmlCanvas.toBlob !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    htmlCanvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function scaledSize(size: Size, maxEdgePx: number): Size {
  const edge = longestEdge(size);
  if (edge <= maxEdgePx || edge === 0) return size;
  const scale = maxEdgePx / edge;
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/**
 * Shrinks an image so its longest edge is at most `maxEdgePx`.
 * No-op (returns the original blob) when the image already fits, when the
 * dimensions cannot be determined, or when no canvas implementation exists.
 */
export async function downscaleImage(file: Blob, opts: DownscaleOptions): Promise<DownscaleResult> {
  const original: DownscaleResult = { blob: file, width: 0, height: 0 };
  if (!opts || opts.maxEdgePx <= 0) return original;

  const decoded = await decodeSource(file).catch(() => null);
  if (!decoded) return original;

  try {
    original.width = decoded.width;
    original.height = decoded.height;

    const edge = longestEdge({ width: decoded.width, height: decoded.height });
    if (edge === 0 || edge <= opts.maxEdgePx) return original;

    const target = scaledSize({ width: decoded.width, height: decoded.height }, opts.maxEdgePx);
    const surface = createCanvas(target.width, target.height);
    if (!surface) return original;

    surface.context.imageSmoothingEnabled = true;
    surface.context.imageSmoothingQuality = 'high';
    surface.context.drawImage(decoded.source, 0, 0, target.width, target.height);

    const blob = await canvasToBlob(surface.canvas, opts.type ?? 'image/jpeg', opts.quality ?? 0.9);
    if (!blob) return original;
    return { blob, width: target.width, height: target.height };
  } catch {
    return original;
  } finally {
    decoded.close();
  }
}

/** Small preview blob (jpeg 0.8) used by grids and pickers. */
export async function makeThumbnail(file: Blob, maxEdgePx = 480): Promise<Blob> {
  const result = await downscaleImage(file, { maxEdgePx, type: 'image/jpeg', quality: 0.8 });
  return result.blob;
}

function safeNumber(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Effective print resolution assuming cover-fit: the image is scaled until its
 * shorter axis covers the matching frame axis, so the limiting (worse) ratio wins.
 * Pixels per inch = pixels / (millimetres / 25.4).
 */
export function dpiForPrint(widthPx: number, heightPx: number, frameMm: FrameMm): number {
  const w = safeNumber(widthPx);
  const h = safeNumber(heightPx);
  const fw = safeNumber(frameMm.w);
  const fh = safeNumber(frameMm.h);
  if (w === 0 || h === 0 || fw === 0 || fh === 0) return 0;
  const byWidth = w / (fw / 25.4);
  const byHeight = h / (fh / 25.4);
  return Math.min(byWidth, byHeight);
}

export function printWarnings(ref: PhotoRef, frameMm: FrameMm, minDpi = 200): PrintWarnings {
  const dpi = dpiForPrint(ref.width, ref.height, frameMm);
  return {
    dpi: Math.round(dpi),
    low: dpi > 0 && dpi < minDpi,
    veryLow: dpi > 0 && dpi < minDpi / 2,
  };
}

export function defaultPhotoFilters(): PhotoFilters {
  return {
    brightness: 1,
    contrast: 1,
    saturation: 1,
    blur: 0,
    grayscale: 0,
    sepia: 0,
    hueRotate: 0,
  };
}

function formatValue(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** CSS `filter` value for the editor preview and print/PDF export. */
export function cssFilterFor(filters: PhotoFilters | undefined): string {
  if (!filters) return 'none';
  const parts: string[] = [];
  if (filters.brightness !== 1) parts.push(`brightness(${formatValue(filters.brightness)})`);
  if (filters.contrast !== 1) parts.push(`contrast(${formatValue(filters.contrast)})`);
  if (filters.saturation !== 1) parts.push(`saturate(${formatValue(filters.saturation)})`);
  if (filters.blur > 0) parts.push(`blur(${formatValue(filters.blur)}px)`);
  if (filters.grayscale > 0) parts.push(`grayscale(${formatValue(filters.grayscale)})`);
  if (filters.sepia > 0) parts.push(`sepia(${formatValue(filters.sepia)})`);
  if (filters.hueRotate !== 0) parts.push(`hue-rotate(${formatValue(filters.hueRotate)}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}
