import { describe, expect, it } from 'vitest';
import { CALENDAR_STYLES, findStyle, STYLE_PRESETS } from './index';

describe('style presets', () => {
  it('keeps one preset per style in separate modules', () => {
    expect(STYLE_PRESETS).toHaveLength(7);
    expect(CALENDAR_STYLES.map((style) => style.id)).toEqual([
      'classic',
      'warm',
      'family',
      'botanical',
      'bold',
      'mono',
      'pastel',
    ]);
    expect(new Set(CALENDAR_STYLES.map((style) => style.id)).size).toBe(7);
  });

  it('has a complete palette and layout for every preset', () => {
    for (const preset of STYLE_PRESETS) {
      expect(preset.style.palette.bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(preset.style.palette.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(preset.layout.scaleX).toBeGreaterThan(0);
      expect(preset.layout.badgeStyle).toBeTruthy();
    }
  });

  it('falls back to the first style for unknown ids', () => {
    expect(findStyle('missing').id).toBe('classic');
    expect(findStyle('warm').id).toBe('warm');
  });
});
