/// <reference lib="webworker" />

export interface ImageWorkerRequest {
  type: 'process';
  file: Blob;
  maxEdgePx: number;
  quality?: number;
}

export type ImageWorkerResponse =
  | { type: 'done'; blob: Blob; width: number; height: number }
  | { type: 'error'; message: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null;
  postMessage(message: ImageWorkerResponse): void;
}

async function process(request: ImageWorkerRequest): Promise<ImageWorkerResponse> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    return { type: 'error', message: 'offscreen-canvas-unavailable' };
  }
  const bitmap = await createImageBitmap(request.file, { imageOrientation: 'from-image' });
  const edge = Math.max(bitmap.width, bitmap.height);
  if (edge <= request.maxEdgePx || edge === 0) {
    const blob = request.file;
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return { type: 'done', blob, ...size };
  }
  const scale = request.maxEdgePx / edge;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return { type: 'error', message: 'offscreen-canvas-unavailable' };
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: request.quality ?? 0.9 });
  return { type: 'done', blob, width, height };
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = (event) => {
  const request = event.data;
  if (!request || request.type !== 'process') return;
  process(request)
    .then((result) => scope.postMessage(result))
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      scope.postMessage({ type: 'error', message });
    });
};
