import { describe, expect, it } from 'vitest';
import { EMOJI_FONT, STYLE_FONT } from '@/core/templates/styles';
import { isDedicatedEmojiFont } from './renderPages';

describe('isDedicatedEmojiFont', () => {
  it('detects emoji-only stacks', () => {
    expect(isDedicatedEmojiFont(EMOJI_FONT)).toBe(true);
    expect(isDedicatedEmojiFont("'PCS Emoji', sans-serif")).toBe(true);
  });

  it('ignores emoji fallbacks in body text stacks', () => {
    expect(isDedicatedEmojiFont(STYLE_FONT)).toBe(false);
    expect(isDedicatedEmojiFont("Nunito, Arial, 'PCS Emoji', sans-serif")).toBe(false);
    expect(isDedicatedEmojiFont("'PCS Lora', Georgia, serif")).toBe(false);
  });
});
