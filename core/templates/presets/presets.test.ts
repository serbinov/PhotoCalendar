import { describe, expect, it } from 'vitest';
import { CALENDAR_STYLES, findStyle } from './index';

describe('style presets', () => {
  it('keeps one preset per style in separate modules', () => {
    expect(CALENDAR_STYLES).toHaveLength(19);
    expect(CALENDAR_STYLES.map((style) => style.id)).toEqual([
      'classic',
      'warm',
      'family',
      'botanical',
      'bold',
      'artwork',
      'mono',
      'pastel',
      'editorial',
      'coastal',
      'loft',
      'vintage',
      'luxe',
      'holidays',
      'polaroid',
      'swiss',
      'cinema',
      'herbarium',
      'almanac',
    ]);
    expect(new Set(CALENDAR_STYLES.map((style) => style.id)).size).toBe(19);
  });

  it('has a complete palette and layout for every preset', () => {
    for (const style of CALENDAR_STYLES) {
      expect(style.palette.bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(style.palette.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(style.layout.scaleX).toBeGreaterThan(0);
      expect(style.layout.badgeStyle).toBeTruthy();
    }
  });

  it('falls back to the first style for unknown ids', () => {
    expect(findStyle('missing').id).toBe('classic');
    expect(findStyle('warm').id).toBe('warm');
  });
});
