import type { DrawnShape } from './editor';

export type WeekStartsOn = 0 | 1;

export interface CalendarDay {
  /** Day of month (1..31). For padding cells this is the day of the adjacent month. */
  date: number;
  /** Day of week with JS semantics: 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number;
  /** True only when the day belongs to the rendered month. */
  isCurrentMonth: boolean;
  /** True for Saturday and Sunday. */
  isWeekend: boolean;
  /** True when this cell is today in local time. */
  isToday: boolean;
  /** ISO date (YYYY-MM-DD) for stable keys and event lookups. */
  iso: string;
  /** Year of the actual date shown (may differ for padding cells). */
  year: number;
  /** Zero-based month of the actual date shown (may be -1 or 12 for padding). */
  month: number;
}

export interface CalendarMonth {
  year: number;
  /** Zero-based month (0 = January). */
  month: number;
  /** Always `weekCount * 7` cells (42 by default). */
  days: CalendarDay[];
  weekLength: number;
  weekCount: number;
  weekStartsOn: WeekStartsOn;
}

export interface CalendarOptions {
  /** First column of the week. Default 1 (Monday). */
  weekStartsOn?: WeekStartsOn;
  /** Reference date for `isToday`; defaults to the current local date. */
  today?: Date;
  /** Number of week rows. Default 6 → 42 cells. */
  weeks?: number;
}

export interface YearCalendar {
  year: number;
  months: CalendarMonth[];
  weekStartsOn: WeekStartsOn;
}

export interface CalendarSpec {
  year: number;
  firstMonth: number;
  weekStartsOn: WeekStartsOn;
  highlightToday: boolean;
}

/** Shared placement and appearance of the calendar block. */
export interface CalendarLayout {
  /** Relative width of the calendar block, 0.4..3. */
  scaleX: number;
  /** Relative height of the calendar block, 0.4..3. */
  scaleY: number;
  /** Horizontal shift as a fraction of the page width, -1..1. */
  offsetX: number;
  /** Vertical shift as a fraction of the page height, -1..1. */
  offsetY: number;
  /** Let the calendar fill the available page area; photos give way. */
  fullPage: boolean;
  /** Photo fills the page and the calendar is drawn above it. */
  photoUnderCalendar?: boolean;
  /** Page background fill; falls back to the style palette. */
  backgroundColor?: string;
  /** Draw the page background; when false the sheet is white. */
  backgroundVisible?: boolean;
  /** Day-number color; falls back to the theme. */
  textColor?: string;
  /** Weekend color; falls back to the theme. */
  weekendColor?: string;
  /** Grid line color; falls back to the theme. */
  gridLineColor?: string;
  /** Day font scale relative to the theme size, 0.4..3. */
  fontScale?: number;
  /** Canvas font stack for the calendar. */
  fontFamily?: string;
  /** Force bold day numbers. */
  fontBold?: boolean;
  /** Force italic day numbers. */
  fontItalic?: boolean;
  /** Outline birthday and holiday cells. */
  outlineEvents?: boolean;
  /** Outline color for special days. */
  eventColor?: string;
  /** Which layer is on top when the photo covers the page. */
  layerOrder?: 'calendar-front' | 'photo-front';
  /** Vertical gap between calendar rows, mm. */
  rowGapMm?: number;
  /** Horizontal gap between calendar columns, mm. */
  columnGapMm?: number;
  /** Emoji shown next to the month name. */
  emoji?: string;
  /** Month badge width multiplier, 0.5..2.4. */
  badgeScaleX?: number;
  /** Month badge height multiplier, 0.5..2.4. */
  badgeScaleY?: number;
  /** Month badge horizontal shift as a fraction of page width. */
  badgeOffsetX?: number;
  /** Month badge vertical shift as a fraction of page height. */
  badgeOffsetY?: number;
  /** Month badge shape. */
  badgeStyle?: BadgeStyle;
  /** Hide the month badge completely. */
  badgeHidden?: boolean;
  /** Month badge text color. */
  badgeTextColor?: string;
  /** Month badge fill color. */
  badgeColor?: string;
  /** Month badge text scale, 0.5..2. */
  badgeFontScale?: number;
  /** Month badge font stack; falls back to the calendar font. */
  badgeFontFamily?: string;
  /** Month badge bold text. */
  badgeBold?: boolean;
  /** Month badge italic text. */
  badgeItalic?: boolean;
  /** Notes/birthdays block horizontal shift as a fraction of page width. */
  notesOffsetX?: number;
  /** Notes/birthdays block vertical shift as a fraction of page height. */
  notesOffsetY?: number;
  /** Notes/birthdays block width multiplier. */
  notesScaleX?: number;
  /** Notes/birthdays block height multiplier. */
  notesScaleY?: number;
  /** Holidays block horizontal shift as a fraction of page width. */
  holidayOffsetX?: number;
  /** Holidays block vertical shift as a fraction of page height. */
  holidayOffsetY?: number;
  /** Holidays block width multiplier. */
  holidayScaleX?: number;
  /** Holidays block height multiplier. */
  holidayScaleY?: number;
  /** Free style blocks: subtitle and botanical sprigs on family month pages. */
  familyBlocks?: Record<string, FamilyBlockLayout>;
  /** Photo block horizontal shift as a fraction of page width. */
  photoOffsetX?: number;
  /** Photo block vertical shift as a fraction of page height. */
  photoOffsetY?: number;
  /** Photo block width multiplier. */
  photoScaleX?: number;
  /** Photo block height multiplier. */
  photoScaleY?: number;
  /** Year poster: a small photo above every month, or one large photo for the whole sheet. */
  posterLayout?: 'months' | 'single';
  /** Print every photo in black and white. */
  photoGrayscale?: boolean;
  /** Notes/birthdays font stack; falls back to the style font. */
  notesFontFamily?: string;
  /** Notes font scale relative to the block, 0.5..2.5. */
  notesFontScale?: number;
  /** Notes text color; birthdays fall back to the accent, captions to the ink color. */
  notesColor?: string;
  notesBold?: boolean;
  notesItalic?: boolean;
  notesUnderline?: boolean;
  showGridLines?: boolean;
  showAdjacentDays?: boolean;
  highlightToday?: boolean;
  /** Draw a border around every visible block on month pages. */
  blockOutline?: boolean;
  blockOutlineColor?: string;
  blockOutlineWidthMm?: number;
  /** Free placement for the wizard: offsets win over the outline bounds, with a safety overlap. */
  offsetLimited?: boolean;
}

export interface FamilyBlockLayout {
  offsetX?: number;
  offsetY?: number;
  scaleX?: number;
  scaleY?: number;
  text?: string;
  fontFamily?: string;
  color?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
}

export type BadgeStyle = 'plain' | 'pill' | 'bar' | 'rounded' | 'outline' | 'oval' | DrawnShape;

export const DEFAULT_CALENDAR_LAYOUT: CalendarLayout = {
  scaleX: 1,
  scaleY: 1,
  offsetX: 0,
  offsetY: 0,
  fullPage: false,
  photoUnderCalendar: false,
  backgroundVisible: false,
  fontScale: 1,
  outlineEvents: true,
  layerOrder: 'calendar-front',
  rowGapMm: 0,
  columnGapMm: 0,
  emoji: '',
  showAdjacentDays: false,
  highlightToday: false,
};
