import { describe, expect, it } from 'vitest';
import { qrBit, qrMatrix } from './qr';

describe('qrMatrix', () => {
  it('returns null for empty input', () => {
    expect(qrMatrix('')).toBeNull();
  });

  it('builds a square matrix of valid QR sizes', () => {
    const matrix = qrMatrix('https://vk.com/krasochno');
    expect(matrix).not.toBeNull();
    expect(matrix!.data).toHaveLength(matrix!.size * matrix!.size);
    expect(matrix!.size % 2).toBe(1);
    expect(matrix!.size).toBeGreaterThanOrEqual(21);
  });

  it('is deterministic and encodes different values differently', () => {
    const a = qrMatrix('https://vk.com');
    const b = qrMatrix('https://vk.com');
    const c = qrMatrix('https://t.me/krasochno');
    expect(a!.data).toEqual(b!.data);
    expect(a!.data).not.toEqual(c!.data);
  });

  it('reads bits with qrBit and defaults out-of-range to false', () => {
    const m = qrMatrix('hello')!;
    expect(typeof qrBit(m, 0, 0)).toBe('boolean');
    expect(qrBit(m, m.size + 5, m.size + 5)).toBe(false);
  });
});
