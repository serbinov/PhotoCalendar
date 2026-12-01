import { downscaleImage, type DownscaleResult } from './imagePipeline';
import type { ImageWorkerRequest, ImageWorkerResponse } from './imageWorker';

export interface ProcessPoolOptions {
  concurrency?: number;
  onProgress?: (done: number, total: number) => void;
}

export interface ProcessPoolResult {
  file: File | Blob;
  name: string;
  result: DownscaleResult;
  error?: string;
}

export interface WorkerInput {
  file: Blob;
  maxEdgePx: number;
}

interface PoolInput {
  maxEdgePx: number;
  concurrency: number;
  onProgress?: (done: number, total: number) => void;
}

function workersAvailable(): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
}

/**
 * Lazily constructs the worker. The `new URL(..., import.meta.url)` expression
 * is only evaluated when this function runs, so importing the module in jsdom
 * (or on the server) is side-effect free.
 */
function createWorker(): Worker | null {
  if (!workersAvailable()) return null;
  try {
    return new Worker(new URL('./imageWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

function runInWorker(worker: Worker, input: WorkerInput): Promise<DownscaleResult> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const message = event.data;
      cleanup();
      if (message?.type === 'done') {
        resolve({ blob: message.blob, width: message.width, height: message.height });
      } else {
        reject(new Error(message?.message ?? 'worker-failed'));
      }
    };
    const onError = () => {
      cleanup();
      reject(new Error('worker-crashed'));
    };
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    const request: ImageWorkerRequest = { type: 'process', file: input.file, maxEdgePx: input.maxEdgePx };
    worker.postMessage(request);
  });
}

async function mainThread(input: WorkerInput): Promise<DownscaleResult> {
  return downscaleImage(input.file, { maxEdgePx: input.maxEdgePx, type: 'image/jpeg', quality: 0.9 });
}

/**
 * Processes images with a small worker pool, falling back to the main thread
 * when Web Workers or OffscreenCanvas are not available.
 * `files` may be `File[]` (names are reported) or plain blobs.
 */
export async function processInPool(
  files: Array<File | Blob>,
  concurrency = 2,
  onProgress?: (done: number, total: number) => void,
): Promise<ProcessPoolResult[]> {
  return runPool(files, { maxEdgePx: 4096, concurrency, onProgress });
}

export interface ProcessInPoolOptions extends ProcessPoolOptions {
  maxEdgePx?: number;
}

/** Same as `processInPool`, with the target long edge configurable. */
export async function processInPoolWith(
  files: Array<File | Blob>,
  options: ProcessInPoolOptions = {},
): Promise<ProcessPoolResult[]> {
  return runPool(files, {
    maxEdgePx: options.maxEdgePx ?? 4096,
    concurrency: options.concurrency ?? 2,
    onProgress: options.onProgress,
  });
}

async function runPool(files: Array<File | Blob>, options: PoolInput): Promise<ProcessPoolResult[]> {
  const { maxEdgePx, onProgress } = options;
  const total = files.length;
  const results: ProcessPoolResult[] = new Array(total);
  let next = 0;
  let done = 0;

  const worker = createWorker();
  const limit = Math.max(1, Math.min(options.concurrency, total || 1));

  async function work(): Promise<void> {
    while (next < total) {
      const index = next;
      next += 1;
      const file = files[index] as File | Blob;
      const name = typeof (file as File).name === 'string' ? (file as File).name : '';
      const input: WorkerInput = { file, maxEdgePx };
      try {
        const result = worker
          ? await runInWorker(worker, input).catch(() => mainThread(input))
          : await mainThread(input);
        results[index] = { file, name, result };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        results[index] = { file, name, result: { blob: file, width: 0, height: 0 }, error: message };
      } finally {
        done += 1;
        onProgress?.(done, total);
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: limit }, () => work()));
  } finally {
    worker?.terminate();
  }

  return results;
}
