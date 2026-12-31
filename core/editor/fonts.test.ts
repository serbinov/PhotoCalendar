import { describe, expect, it } from 'vitest';
import { FAMILY_MONO, FAMILY_SERIF, STYLE_FONT } from '@/core/templates/presets/fonts';
import { EMOJI_FONT, withEvenDigits } from './fonts';

describe('withEvenDigits', () => {
  it('puts digits of one height in front of fonts with hanging digits', () => {
    expect(withEvenDigits(STYLE_FONT)).toBe(`'PCS Digits Sans', ${STYLE_FONT}`);
    expect(withEvenDigits(FAMILY_SERIF)).toBe(`'PCS Digits Display', ${FAMILY_SERIF}`);
    expect(withEvenDigits("Georgia, 'Times New Roman', serif")).toMatch(/^'PCS Digits Serif', /);
  });

  it('leaves fonts with even digits alone', () => {
    for (const family of [FAMILY_MONO, EMOJI_FONT, "'PCS Lora', Georgia, serif", 'Verdana']) {
      expect(withEvenDigits(family)).toBe(family);
    }
  });
});
