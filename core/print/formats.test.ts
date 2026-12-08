import { describe, expect, it } from 'vitest';
import { MULT, PAGE_FORMATS, formatLabel, orientation, rotateSize } from './formats';

describe('print formats', () => {
  it('keeps every page format positive', () => {
    for (const size of Object.values(PAGE_FORMATS)) {
      expect(size.w).toBeGreaterThan(0);
      expect(size.h).toBeGreaterThan(0);
    }
  });

  it('formats labels without trailing zeros', () => {
    expect(formatLabel({ w: 105, h: 148 })).toBe(`105${MULT}148`);
    expect(formatLabel({ w: 105.5, h: 148 })).toBe(`105.5${MULT}148`);
  });

  it('detects orientation and rotates sizes', () => {
    expect(orientation({ w: 105, h: 148 })).toBe('portrait');
    expect(orientation({ w: 148, h: 105 })).toBe('landscape');
    expect(orientation({ w: 200, h: 200 })).toBe('square');
    expect(rotateSize({ w: 105, h: 148 })).toEqual({ w: 148, h: 105 });
  });
});
