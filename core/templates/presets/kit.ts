import type { PlanInput, ShapePlan, TextPlan } from './types';

/** Building blocks for the page compositions of the style files. */

const LINE_BOX = 1.22;

type LineRest = Pick<TextPlan, 'align' | 'color'> & Partial<TextPlan>;

export const isWide = ({ w, h }: PlanInput) => w > h * 1.05;

export const marginOf = ({ w, h, safe }: PlanInput) => Math.max(safe + 1, Math.min(w, h) * 0.058);

/** Height left for the dates between `y` and `bottom`. */
export const heightTo = (y: number, bottom: number) => Math.max(20, bottom - y);

/** 0 winter, 1 spring, 2 summer, 3 autumn. */
export const seasonOf = (month = 0) => Math.floor(((month + 1) % 12) / 3);

export function hairline(x: number, y: number, w: number, fill: string, h = 0.25): ShapePlan {
  return { shape: 'rect', x, y, w, h, fill };
}

/** Colour over the whole sheet. */
export function pageField({ w, h }: PlanInput, fill: string): ShapePlan {
  return { shape: 'rect', fill, x: 0, y: 0, w, h };
}

/** One line of text, `sizeMm` high. */
export function lineOf(x: number, y: number, w: number, sizeMm: number, rest: LineRest): TextPlan {
  return { x, y, w, h: sizeMm * LINE_BOX, sizeMm, ...rest };
}

/** One size for all twelve names: the wanted one or the largest that fits the width. */
export function titleSize(input: PlanInput, wantedMm: number, widthMm: number, em = 0.64): number {
  return Math.min(wantedMm, widthMm / (input.longestMonth * em));
}

/** Month name inside a frame; `em` is the width of an average letter of the font. */
export function monthTitle(
  input: PlanInput,
  frame: { x: number; y: number; w: number },
  wantedMm: number,
  rest: Pick<TextPlan, 'align' | 'color'>,
  em = 0.64,
): TextPlan {
  const sizeMm = titleSize(input, wantedMm, frame.w, em);
  const w = Math.min(frame.w, sizeMm * input.longestMonth * em);
  const x = rest.align === 'center' ? frame.x + (frame.w - w) / 2 : frame.x;
  return lineOf(x, frame.y, w, sizeMm, rest);
}
