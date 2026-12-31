import type { PrintTarget } from '@/core/print/printShops';
import type {
  CoverPhotoSpec,
  CoverTextSpec,
  CustomObjects,
  ObjectEdits,
  PosterOffsets,
  EventItem,
  Page,
  PhotoRef,
  ProjectDoc,
  TemplateRef,
} from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { DEFAULT_CALENDAR_LAYOUT } from '@/types/calendar';
import { buildPagesForProfile } from '@/core/templates/templateEngine';
import { autoCompose } from '@/core/templates/autoCompose';
import { buildKrasochnoPages } from '@/core/templates/krasochno';
import { buildStyledPages } from '@/core/templates/styles';
import { uid } from '@/lib/utils';

export type TemplateId = 'classic' | 'krasochno';

export interface DraftInput {
  profile: PrintProfile;
  year: number;
  firstMonth: number;
  weekStartsOn: 0 | 1;
  locale: Locale;
  auto: boolean;
  author?: string;
  studio?: string;
  photos?: PhotoRef[];
  slotPhotos?: { cover?: PhotoRef; months: Array<PhotoRef | undefined> };
  events?: EventItem[];
  hiddenHolidays?: string[];
  captions?: Array<{ text: string; month: number }>;
  seed?: number;
  title?: string;
  template?: TemplateId;
  /** Design preset from the creation wizard; takes precedence over `auto`. */
  styleId?: string;
  printMargins?: PrintTarget;
  coverTexts?: CoverTextSpec[];
  coverPhoto?: CoverPhotoSpec;
  posterOffsets?: PosterOffsets;
  objectEdits?: ObjectEdits;
  customObjects?: CustomObjects;
  calendarLayout?: CalendarLayout;
}

/**
 * Builds a brand-new project document without depending on the persistence layer.
 */
export function createDraftProject(input: DraftInput): ProjectDoc {
  let pages: Page[];
  let seed = input.seed ?? 1;
  if (input.styleId) {
    pages = buildStyledPages({
      profile: input.profile,
      styleId: input.styleId,
      year: input.year,
      firstMonth: input.firstMonth,
      weekStartsOn: input.weekStartsOn,
      locale: input.locale,
      photos: input.photos,
      slotPhotos: input.slotPhotos,
      author: input.author,
      studio: input.studio,
      title: input.title,
      events: input.events,
      captions: input.captions,
      hiddenHolidays: input.hiddenHolidays,
      calendarLayout: input.calendarLayout ?? DEFAULT_CALENDAR_LAYOUT,
    });
  } else if (input.template === 'krasochno') {
    pages = buildKrasochnoPages({
      profile: input.profile,
      year: input.year,
      weekStartsOn: input.weekStartsOn,
      locale: input.locale,
      photos: input.photos,
      author: input.author,
      studio: input.studio,
      title: input.title,
    });
  } else if (input.auto) {
    const result = autoCompose({
      profile: input.profile,
      year: input.year,
      firstMonth: input.firstMonth,
      weekStartsOn: input.weekStartsOn,
      locale: input.locale,
      author: input.author,
      studio: input.studio,
      photos: input.photos,
      events: input.events,
      seed: input.seed,
      title: input.title,
    });
    pages = result.pages;
    seed = result.seed;
  } else {
    pages = buildPagesForProfile({
      profile: input.profile,
      year: input.year,
      firstMonth: input.firstMonth,
      weekStartsOn: input.weekStartsOn,
      locale: input.locale,
      author: input.author,
      studio: input.studio,
      title: input.title,
      monthPhotoFrame: Boolean(input.photos && input.photos.length > 0),
      photoIds: input.photos?.map((p) => p.id),
    }).pages;
  }

  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: uid('project'),
    meta: {
      title: input.title ?? `${input.year}`,
      productFamily: input.profile.family,
      construction: input.profile.construction,
      locale: input.locale,
      author: input.author,
      studio: input.studio,
      ...(input.styleId ? { styleId: input.styleId } : {}),
      ...(input.printMargins ? { printMargins: input.printMargins } : {}),
      ...(input.coverTexts ? { coverTexts: input.coverTexts } : {}),
      ...(input.coverPhoto ? { coverPhoto: input.coverPhoto } : {}),
      ...(input.posterOffsets ? { posterOffsets: input.posterOffsets } : {}),
      ...(input.objectEdits ? { objectEdits: input.objectEdits } : {}),
      ...(input.customObjects ? { customObjects: input.customObjects } : {}),
      ...(input.captions ? { captions: input.captions } : {}),
      ...(input.hiddenHolidays?.length ? { hiddenHolidays: input.hiddenHolidays } : {}),
    },
    calendar: {
      year: input.year,
      firstMonth: input.firstMonth,
      weekStartsOn: input.weekStartsOn,
      highlightToday: true,
      layout: input.calendarLayout ?? DEFAULT_CALENDAR_LAYOUT,
    },
    printProfileId: input.profile.id,
    photos: input.photos ?? [],
    pages,
    events: input.events ?? [],
    customTemplates: [] as TemplateRef[],
    seed,
    createdAt: now,
    updatedAt: now,
  };
}
