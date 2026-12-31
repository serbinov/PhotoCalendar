import type { DecorativeNode, Page, PhotoRef } from '@/types';
import type { BadgeStyle, CalendarLayout } from '@/types/calendar';
import type { HolidayTheme } from '@/core/events/holidays';
import type { StyledContext } from '../pageParts';

export type StyleId =
  | 'classic'
  | 'warm'
  | 'family'
  | 'botanical'
  | 'bold'
  | 'artwork'
  | 'mono'
  | 'pastel'
  | 'editorial'
  | 'coastal'
  | 'loft'
  | 'vintage'
  | 'luxe'
  | 'holidays'
  | 'polaroid'
  | 'swiss'
  | 'cinema'
  | 'herbarium'
  | 'almanac';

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
  /** Second bright colour for the cover, note cards and drawn details. */
  highlight?: string;
}

/** Type rules shared by every page of a style. */
export interface StyleType {
  /** Covers, page headings and month names. */
  display: string;
  displayWeight: number;
  /** Dates, captions, notes and small labels. */
  text: string;
  /** Edge or axis of the titles. */
  align: 'left' | 'center';
  /** Dates and weekday names in their columns, `center` by default. */
  dateAlign?: 'left' | 'center';
  dayWeight: number;
  /** Day size against the usual size for the same frame. */
  dayScale?: number;
  /** The same for the small grids of the year pages. */
  miniDayScale?: number;
  /** Weekday names against the day size. */
  weekdayScale?: number;
  weekdayColor?: string;
  /** Tint behind Saturday and Sunday. */
  weekendFill?: string;
}

/** Page compositions: only geometry in millimetres and colours, no nodes. */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlanInput {
  w: number;
  h: number;
  /** Inset that keeps text clear of the binding. */
  top: number;
  safe: number;
  palette: StylePalette;
  /** Letters in the longest month name, so every month gets the same title size. */
  longestMonth: number;
  /** Zero-based month, for details that follow the season. */
  month?: number;
  /** Theme of the month in a style that prints the holidays. */
  holiday?: HolidayTheme;
  caption?: string;
}

export interface ShapePlan extends Rect {
  shape: DecorativeNode['shape'];
  fill: string;
  radiusMm?: number;
  opacity?: number;
  rotation?: number;
}

export interface PhotoPlan extends Rect {
  radiusMm?: number;
  arch?: boolean;
}

export interface TextPlan extends Rect {
  /** Letter height box in millimetres. */
  sizeMm: number;
  align: 'left' | 'center' | 'right';
  color: string;
  /** Captions use the text font; headings use the display one. */
  font?: 'display' | 'text';
  weight?: number;
  /** One colour per character. */
  colors?: string[];
}

export interface MonthPlan {
  photo: PhotoPlan;
  title: TextPlan;
  /** Coloured band the title is printed on, when it is larger than the title itself. */
  plate?: Rect;
  year?: TextPlan;
  subtitle?: TextPlan;
  /** Dates and, under them, the notes of the month. */
  calendar: Rect;
  cards?: [Rect, Rect];
  /** Behind the photo and the dates. */
  shapes: ShapePlan[];
  /** On top of the photo. */
  over?: ShapePlan[];
  /** Page tint of the season. */
  background?: string;
}

export interface CoverPlan {
  photo: PhotoPlan;
  year: TextPlan;
  caption: TextPlan;
  under: ShapePlan[];
  over: ShapePlan[];
}

/** Compositions filled by the shared page builder. */
export interface PlannedPages {
  cover: (input: PlanInput) => CoverPlan;
  month: (input: PlanInput) => MonthPlan;
}

/** Pages a style draws on its own, object by object. */
export interface DrawnPages {
  drawCover: (
    result: Page,
    ctx: StyledContext,
    style: StyleDef,
    photo: PhotoRef | undefined,
    title: string,
  ) => void;
  drawMonth: (
    result: Page,
    ctx: StyledContext,
    style: StyleDef,
    month: number,
    photo: PhotoRef | undefined,
  ) => void;
  drawYear: (
    result: Page,
    ctx: StyledContext,
    style: StyleDef,
    size: { w: number; h: number },
    top: number,
    poster?: boolean,
  ) => void;
}

/** What a style file describes. */
export interface StyleSpec {
  id: StyleId;
  emoji: string;
  photo: string;
  palette: StylePalette;
  /** `weekdayColor` names a palette colour. */
  type: Omit<StyleType, 'weekdayColor'> & { weekdayColor?: keyof StylePalette };
  /** Month name: the plate behind it and its palette colour. */
  title: { plate: BadgeStyle; color: keyof StylePalette };
  /** Palette colour of the headings on the year pages, `accent` by default. */
  yearHeading?: keyof StylePalette;
  /** Dates as plain numbers, a planner grid with room for events or a handwritten table. */
  dates?: 'plain' | 'planner' | 'handwritten';
  /** Prints the public holidays of the year without typing them in. */
  holidays?: boolean;
  /** Outline of the small photos on the year pages; the radius is a share of the shorter side. */
  smallPhoto?: { arch?: boolean; radius?: number };
  /** Editor settings the style starts with, on top of the shared ones. */
  layout?: Partial<CalendarLayout>;
  pages: PlannedPages | DrawnPages;
}

export interface StyleDef extends Omit<StyleSpec, 'type' | 'layout'> {
  nameKey: string;
  blurbKey: string;
  type: StyleType;
  layout: Partial<CalendarLayout>;
}
