import { describe, expect, it } from 'vitest';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import { FREE_WATERMARK, watermarkLayout } from './watermark';

const TITLE_EM = 11.4;

describe('watermark of the free PDF', () => {
  it('names the site and the free version in English', () => {
    expect(FREE_WATERMARK).toEqual({ title: 'PhotoCalendar Studio', note: 'Free version' });
  });

  it.each(PRINT_PROFILES.flatMap(({ id, components }) => components.map((c) => ({ id, c }))))(
    'is large and stays inside the sheet: $id $c.kind',
    ({ c }) => {
      const { w, h } = c.trimMm;
      const { angle, size } = watermarkLayout(w, h, TITLE_EM);
      const halfLength = (size * TITLE_EM) / 2;
      const halfHeight = size * 1.1;
      const sin = Math.abs(Math.sin(angle));
      const cos = Math.cos(angle);
      expect(halfLength * cos + halfHeight * sin).toBeLessThan(w / 2);
      expect(halfLength * sin + halfHeight * cos).toBeLessThan(h / 2);
      expect(halfLength * 2).toBeGreaterThan(Math.min(w, h) * 0.6);
    },
  );
});
