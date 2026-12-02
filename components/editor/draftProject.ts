import type { EventItem, Page, PhotoRef, ProjectDoc, TemplateRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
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
  captions?: Array<{ text: string; month: number }>;
  seed?: number;
  title?: string;
  template?: TemplateId;
  /** Design preset from the creation wizard; takes precedence over `auto`. */
  styleId?: string;
}

/**
 * Builds a brand-new project document without depending on the persistence layer.
 * `projectService` can consume this doc and persist it as-is.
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
    },
    calendar: {
      year: input.year,
      firstMonth: input.firstMonth,
      weekStartsOn: input.weekStartsOn,
      highlightToday: true,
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
