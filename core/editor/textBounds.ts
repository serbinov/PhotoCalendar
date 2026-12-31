import type { ObjectTransform, TextNode } from '@/types';
import { fontWeightOf, withEvenDigits } from '@/core/editor/fonts';
import { stripVariationSelectors, wrapTextWithRuns } from './textRuns';

let measureCanvas: HTMLCanvasElement | null = null;

export interface TextContentBoundsMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Tight bounds of the rendered text inside a text box, in millimetres.
 * Line width uses the same wrapping as the canvas renderer; the box may be
 * wider than the content, so the frame follows the glyphs, not the empty box.
 */
export function textContentBoundsMm(
  node: TextNode,
  measure?: (value: string) => number,
): TextContentBoundsMm {
  const transform = node.transform;
  const fallback = { x: transform.x, y: transform.y, w: transform.w, h: transform.h };
  if (typeof document === 'undefined' && !measure) return fallback;

  const fontMm = Math.max(0.1, node.fontSizePt * (25.4 / 72));
  const context =
    measure ??
    (() => {
      if (typeof document === 'undefined') return null;
      if (!measureCanvas) measureCanvas = document.createElement('canvas');
      const canvas = measureCanvas.getContext('2d');
      if (!canvas) return null;
      canvas.font = `${node.italic ? 'italic ' : ''}${fontWeightOf(node.bold, node.fontWeight)} ${fontMm}px ${withEvenDigits(node.fontFamily)}`;
      return (value: string) => canvas.measureText(stripVariationSelectors(value)).width;
    })();
  if (!context) return fallback;

  const lines = wrapTextWithRuns(node.text, node.runs, transform.w, context, node.color);
  const lineHeight = fontMm * node.lineHeight;
  const maxWidth = Math.max(0.1, ...lines.map((line) => line.width));
  const height = Math.max(lineHeight, lines.length * lineHeight);
  const x =
    transform.x +
    (node.align === 'center'
      ? (transform.w - maxWidth) / 2
      : node.align === 'right'
        ? transform.w - maxWidth
        : 0);
  const y =
    transform.y +
    (node.verticalAlign === 'middle'
      ? (transform.h - height) / 2
      : node.verticalAlign === 'bottom'
        ? transform.h - height
        : 0);

  return { x, y, w: maxWidth, h: height };
}

const MIN_DISPLAY_MM = 2;

/** Frame shown around a text in the editor; the stored layout box stays untouched. */
export function textDisplayFrameMm(
  node: TextNode,
  measure?: (value: string) => number,
): ObjectTransform {
  const transform = node.transform;
  if (!node.text.trim()) return transform;
  const bounds = textContentBoundsMm(node, measure);
  const width = Math.max(bounds.w, MIN_DISPLAY_MM);
  const height = Math.max(bounds.h, MIN_DISPLAY_MM);
  return {
    ...transform,
    x: bounds.x - (width - bounds.w) / 2,
    y: bounds.y - (height - bounds.h) / 2,
    w: width,
    h: height,
  };
}

/** Maps a moved or scaled display frame back onto the text layout box. */
export function textTransformFromFrame(
  transform: ObjectTransform,
  frame: ObjectTransform,
  next: { x: number; y: number },
  scale: number,
): ObjectTransform {
  return {
    ...transform,
    x: next.x - (frame.x - transform.x) * scale,
    y: next.y - (frame.y - transform.y) * scale,
    w: transform.w * scale,
    h: transform.h * scale,
  };
}
