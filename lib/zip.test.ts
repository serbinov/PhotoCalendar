import { describe, expect, it } from 'vitest';
import { createStoredZip, crc32, readStoredZip } from './zip';

const encode = (text: string) => new TextEncoder().encode(text);

describe('stored zip', () => {
  it('round-trips files including unicode names', () => {
    const zip = createStoredZip([
      { name: 'project.json', data: encode('{"ok":true}') },
      { name: 'photos/фото 1.jpg', data: new Uint8Array([1, 2, 3, 4]) },
    ]);
    expect(Array.from(zip.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const entries = readStoredZip(zip);
    expect(new TextDecoder().decode(entries.get('project.json'))).toBe('{"ok":true}');
    expect(Array.from(entries.get('photos/фото 1.jpg') ?? [])).toEqual([1, 2, 3, 4]);
  });

  it('rejects corrupted payloads', () => {
    const zip = createStoredZip([{ name: 'a.txt', data: encode('hello') }]);
    expect(() => readStoredZip(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => readStoredZip(zip.slice(0, 40))).toThrow();
    const broken = zip.slice();
    broken[35] = (broken[35] ?? 0) ^ 0xff;
    expect(() => readStoredZip(broken)).toThrow();
  });

  it('computes a stable CRC32', () => {
    expect(crc32(encode('123456789'))).toBe(0xcbf43926);
  });
});
