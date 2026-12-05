import type { PrintFamily } from './print';
import type { CalendarLayout } from './calendar';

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
