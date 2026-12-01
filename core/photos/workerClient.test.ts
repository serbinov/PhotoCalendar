import { afterEach, describe, expect, it, vi } from 'vitest';
import { processInPool, processInPoolWith } from './workerClient';

function blob(name: string): File {
  return new File([new Uint8Array(8)], name, { type: 'image/jpeg' });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workerClient fallback', () => {
  it('resolves via the main-thread path when Worker/OffscreenCanvas are unavailable (jsdom)', async () => {
    const progress = vi.fn();
    const results = await processInPool([blob('a.jpg'), blob('b.jpg')], 2, progress);

    expect(results).toHaveLength(2);
    expect(results.map((r) => r.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(results.every((r) => r.result.blob instanceof Blob)).toBe(true);
    expect(results.every((r) => r.error === undefined)).toBe(true);
    expect(progress).toHaveBeenCalledTimes(2);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it('honours an explicit max edge and empty input', async () => {
    await expect(processInPoolWith([], { maxEdgePx: 512 })).resolves.toEqual([]);
    const [result] = await processInPoolWith([blob('c.jpg')], { maxEdgePx: 512, concurrency: 1 });
    expect(result?.result.blob).toBeInstanceOf(Blob);
  });

  it('uses the worker when Worker + OffscreenCanvas exist, falling back per item on worker errors', async () => {
    class FakeWorker {
      static instances: FakeWorker[] = [];
      listeners = new Map<string, (event: unknown) => void>();
      terminated = false;
      constructor() {
        FakeWorker.instances.push(this);
      }
      addEventListener(type: string, handler: (event: unknown) => void) {
        this.listeners.set(type, handler);
      }
      removeEventListener(type: string) {
        this.listeners.delete(type);
      }
      postMessage() {
        this.listeners.get('error')?.({});
      }
      terminate() {
        this.terminated = true;
      }
    }
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('OffscreenCanvas', class {});

    const results = await processInPoolWith([blob('d.jpg')], { concurrency: 1 });
    expect(results[0]?.result.blob).toBeInstanceOf(Blob);
    expect(FakeWorker.instances).toHaveLength(1);
    expect(FakeWorker.instances[0]?.terminated).toBe(true);
  });
});
