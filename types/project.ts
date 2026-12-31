import type { PrintTarget } from '@/core/print/printShops';
import type { PrintFamily } from './print';
import type { CalendarLayout } from './calendar';
import type { CustomObjects, ObjectEdits } from './editor';

export interface PhotoRef {
  id: string;
  fileName: string;
  mimeType: string;
  /** Original pixel size. */
  width: number;
  height: number;
  /** Bytes of the local stored copy. */
  size: number;
  /** Capture date from EXIF, ISO string. */
  capturedAt?: string;
  /** Camera model from EXIF. */
  camera?: string;
  createdAt: string;
}

export type EventKind = 'birthday' | 'anniversary' | 'holiday' | 'custom';
export type EventDisplay = 'cell' | 'label';

export interface EventDate {
  day: number;
  /** 0-based month. */
  month: number;
  year?: number;
}

export interface EventItem {
  id: string;
  kind: EventKind;
  person?: string;
  date: EventDate;
  repeatYearly: boolean;
  /** A public holiday, printed like a weekend. */
  dayOff?: boolean;
  color?: string;
  icon?: string;
  label?: string;
  display: EventDisplay;
  objectId?: string;
  /** Optional short note shown in the events panel. */
  note?: string;
}

export interface TemplateRef {
  id: string;
  name: string;
  role: 'cover' | 'month' | 'final' | 'poster';
  createdAt: string;
  /** Serialized page (objects without photos) for re-use. */
  page: Omit<import('./editor').Page, 'id'>;
}

export interface CoverTextSpec {
  id: string;
  text: string;
  /** Position and size as fractions of the page. */
  x: number;
  y: number;
  w: number;
  h: number;
  fontFamily: string;
  fontSizePt: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  letterSpacing?: number;
  /** When false the year/caption text follows the project year/title. */
  textEdited?: boolean;
  hidden?: boolean;
  align: 'left' | 'center' | 'right';
}

export interface CoverPhotoSpec {
  /** Position and size as fractions of the page. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PosterOffset {
  dx: number;
  dy: number;
}

export type PosterOffsets = Record<string, PosterOffset>;

export interface ProjectDoc {
  schemaVersion: number;
  id: string;
  meta: {
    title: string;
    productFamily: PrintFamily;
    construction: string;
    locale: string;
    author?: string;
    studio?: string;
    /** Design preset id used by the creation wizard (see CALENDAR_STYLES). */
    styleId?: string;
    /** Print shop the files are prepared for, or plain with-bleed / trim-only. */
    printMargins?: PrintTarget;
    /** Editable cover texts (year, caption and user-added). */
    coverTexts?: CoverTextSpec[];
    /** Cover photo frame override. */
    coverPhoto?: CoverPhotoSpec;
    /** Per-element offsets on the year poster (photo-0..11, calendar-0..11). */
    posterOffsets?: PosterOffsets;
    /** Free object edits on top of generated template pages. */
    objectEdits?: ObjectEdits;
    /** User-created objects per page key. */
    customObjects?: CustomObjects;
    /** Free captions shown under the month grid. */
    captions?: Array<{ text: string; month: number }>;
    /** Built-in holidays switched off, by id. */
    hiddenHolidays?: string[];
  };
  calendar: {
    year: number;
    firstMonth: number;
    weekStartsOn: 0 | 1;
    highlightToday: boolean;
    layout?: CalendarLayout;
  };
  printProfileId: string;
  photos: PhotoRef[];
  pages: import('./editor').Page[];
  events: EventItem[];
  customTemplates: TemplateRef[];
  /** Reproducibility seed for auto composition. */
  seed: number;
  updatedAt: string;
  createdAt: string;
}
