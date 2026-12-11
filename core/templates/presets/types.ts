import type { CalendarLayout } from '@/types/calendar';

export type StyleId = 'classic' | 'warm' | 'family' | 'botanical' | 'bold' | 'mono' | 'pastel';

export type CoverVariant = 'full' | 'split' | 'framed' | 'family';
export type MonthVariant = 'photo-top' | 'photo-side' | 'framed' | 'calendar-top' | 'family';
export type DecorKind = 'line' | 'sun' | 'leaves' | 'brush' | 'bar' | 'confetti' | 'none';

export interface StylePalette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accent2: string;
  line: string;
  onAccent: string;
}

export interface StyleDef {
  id: StyleId;
  nameKey: string;
  blurbKey: string;
  emoji: string;
  photo: string;
  palette: StylePalette;
  cover: CoverVariant;
  month: MonthVariant;
  decor: DecorKind;
}

export interface StylePreset {
  style: StyleDef;
  layout: Partial<CalendarLayout>;
}
