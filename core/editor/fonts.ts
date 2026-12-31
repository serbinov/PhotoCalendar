/** Unicode glyph stack with the bundled monochrome emoji font (Noto Emoji, OFL). */
export const EMOJI_FONT = "'PCS Emoji', 'Noto Sans Symbols 2', 'Segoe UI Symbol', sans-serif";

/** Fonts whose own digits hang below the line, with the bundled even digits for each. */
export const EVEN_DIGITS: ReadonlyArray<{ font: RegExp; digits: string }> = [
  { font: /^\s*['"]?Raleway['"]?\s*(?:,|$)/i, digits: 'PCS Digits Sans' },
  { font: /^\s*['"]?PCS Playfair['"]?\s*(?:,|$)/i, digits: 'PCS Digits Display' },
  { font: /^\s*['"]?Georgia['"]?\s*(?:,|$)/i, digits: 'PCS Digits Serif' },
];

/** Puts digits of one height in front of a font that has none. */
export function withEvenDigits(fontFamily: string): string {
  const match = EVEN_DIGITS.find(({ font }) => font.test(fontFamily));
  return match ? `'${match.digits}', ${fontFamily}` : fontFamily;
}

/** Weight to draw with: the exact one of the style while it agrees with the bold switch. */
export function fontWeightOf(bold: boolean, exact?: number): number {
  if (bold) return Math.max(700, exact ?? 700);
  return exact !== undefined && exact < 600 ? exact : 400;
}
