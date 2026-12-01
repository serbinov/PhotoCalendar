'use client';

import type { SizeMm } from '@/core/print/formats';

export const CANVAS_DPI = 96;
export const MM_TO_CANVAS_PX = CANVAS_DPI / 25.4;

export function mmToCanvas(mm: number): number {
  return Math.round(mm * MM_TO_CANVAS_PX);
}

export function canvasPageSize(size: SizeMm, zoom: number): { width: number; height: number } {
  return { width: mmToCanvas(size.w) * zoom, height: mmToCanvas(size.h) * zoom };
}

/** Visual page margin for the bleed area around the trim. */
export const STAGE_PADDING_PX = 48;
