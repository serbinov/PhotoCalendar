import type { PrintFamily } from '@/types/print';

export const FORMAT_FAMILIES: readonly PrintFamily[] = ['flip', 'desk', 'poster'];

/** Types on the size step, from the largest sheets to the smallest. */
export const FAMILIES_BY_SIZE: readonly PrintFamily[] = ['poster', 'flip', 'desk'];

/** Sizes on offer, in the order they stand in the photo of each type. */
export const FORMAT_CATALOG: Record<PrintFamily, readonly string[]> = {
  flip: ['flip-a2-portrait-wall', 'flip-a3-portrait-wall', 'flip-a4-portrait-wall'],
  desk: ['flip-desk-a5-210x148', 'flip-desk-euro-210x99', 'flip-desk-115x160'],
  poster: ['poster-a0-year', 'poster-a1-year', 'poster-a2-year'],
};

/** Size selected when a type is chosen. */
export const DEFAULT_FORMAT: Record<PrintFamily, string> = {
  flip: 'flip-a4-portrait-wall',
  desk: 'flip-desk-115x160',
  poster: 'poster-a2-year',
};
