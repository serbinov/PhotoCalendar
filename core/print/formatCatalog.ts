import type { PrintFamily } from '@/types/print';

export const FORMAT_FAMILIES: readonly PrintFamily[] = ['flip', 'desk', 'poster'];

export const FORMAT_CATALOG: Record<PrintFamily, readonly string[]> = {
  flip: ['flip-a4-portrait-wall', 'flip-a4-landscape-wall', 'flip-a5-portrait-wall'],
  desk: ['flip-desk-a5-210x148', 'flip-desk-euro-210x99', 'flip-desk-a6-148x105'],
  poster: ['poster-a3-year', 'poster-a2-year', 'poster-a0-year'],
};
