import type { EventItem, ObjNode, Page, PhotoRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { createPhotoNode, createTextNode } from '@/core/editor/nodeFactory';
import { eventsToLabels } from '@/core/events/eventEngine';
import { createBirthdayNode } from '@/core/editor/nodeFactory';
import { buildPagesForProfile, type BuildContext } from './templateEngine';
import { findCalendarTheme, paletteFromHue } from './calendarThemes';
import { CALENDAR_THEMES } from './calendarThemes';

/** Deterministic PRNG (mulberry32) so regeneration is reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickSeed(input?: number): number {
  if (typeof input === 'number' && Number.isFinite(input)) return Math.floor(Math.abs(input)) || 1;
  return Math.floor(Math.random() * 1_000_000) + 1;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const a = copy[i]!;
    const b = copy[j]!;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

export interface AutoComposeInput {
  profile: PrintProfile;
  year: number;
  firstMonth?: number;
  weekStartsOn?: 0 | 1;
  locale: Locale;
  author?: string;
  studio?: string;
  title?: string;
  contacts?: string;
  qrUrl?: string;
  photos?: PhotoRef[];
  events?: EventItem[];
  /** Deterministic seed; omitted → random. Returned in the result. */
  seed?: number;
  /** Theme id; omitted → deterministic pick from the theme catalog. */
  themeId?: string;
}

export interface AutoComposeResult {
  pages: Page[];
  seed: number;
  themeId: string;
  palette: string[];
  usedPhotoIds: string[];
}

function monthPhotoFrameFor(
  profile: PrintProfile,
  pageData: Page,
): { x: number; y: number; w: number; h: number } | null {
  const calendar = pageData.objects.find((o) => o.kind === 'calendar');
  if (!calendar) return null;
  const pad = profile.safeMm;
  const top = pad;
  const bottom = calendar.transform.y - pad;
  if (bottom - top < 20) return null;
  return { x: pad, y: top, w: profile.pageTrimMm.w - pad * 2, h: bottom - top };
}

/**
 * One-click composition: builds all pages, distributes photos and places birthday labels.
 * Deterministic for a given seed.
 */
export function autoCompose(input: AutoComposeInput): AutoComposeResult {
  const seed = pickSeed(input.seed);
  const rand = mulberry32(seed);
  const photos = input.photos ?? [];
  const events = input.events ?? [];

  const themeId =
    input.themeId ??
    (photos.length ? CALENDAR_THEMES[Math.floor(rand() * CALENDAR_THEMES.length)]!.id : 'classic');
  const theme = findCalendarTheme(themeId);
  const palette = paletteFromHue(Math.floor(rand() * 360));

  const ctx: BuildContext = {
    profile: input.profile,
    year: input.year,
    firstMonth: input.firstMonth ?? 0,
    weekStartsOn: input.weekStartsOn ?? 1,
    locale: input.locale,
    author: input.author,
    studio: input.studio,
    title: input.title,
    contacts: input.contacts,
    qrUrl: input.qrUrl,
    themeId,
    monthPhotoFrame: photos.length > 0,
  };

  const { pages } = buildPagesForProfile(ctx);
  const shuffled = shuffle(photos, rand);
  const usedPhotoIds: string[] = [];
  let photoCursor = 0;

  for (const pageData of pages) {
    if (pageData.role !== 'month') continue;
    const month = pageData.month ?? 0;
    const frame = monthPhotoFrameFor(input.profile, pageData);
    if (frame && shuffled.length > 0) {
      const photo = shuffled[photoCursor % shuffled.length]!;
      photoCursor += 1;
      usedPhotoIds.push(photo.id);
      pageData.objects.push(
        createPhotoNode({
          photoId: photo.id,
          transform: { ...frame, rotation: 0 },
          crop: 'cover',
        }),
      );
    }

    const labels = eventsToLabels(events, input.year, month, input.locale, {
      maxWidthMm: input.profile.pageTrimMm.w - input.profile.safeMm * 4,
    }).filter((label) => {
      const ev = events.find((e) => e.id === label.eventId);
      return ev?.display === 'label';
    });

    let offsetY = 0;
    for (const label of labels) {
      const node = createBirthdayNode({
        eventId: label.eventId,
        person: label.person,
        dayLabel: label.text,
        color: theme.weekendColor,
        transform: {
          x: input.profile.safeMm,
          y: input.profile.safeMm + offsetY,
          w: Math.min(label.w, input.profile.pageTrimMm.w * 0.4),
          h: Math.max(6, label.h),
          rotation: 0,
        },
      });
      pageData.objects.push(node as ObjNode);
      offsetY += Math.max(6, label.h) + 1.5;
    }
  }

  // Re-order objects so backgrounds/photo frames stay behind calendar and labels.
  for (const pageData of pages) {
    pageData.objects = pageData.objects.map((o, index) => ({ ...o, z: index }));
  }

  return { pages, seed, themeId, palette, usedPhotoIds };
}

export function defaultContactsFor(studio: string | undefined, locale: Locale): string | undefined {
  if (!studio) return undefined;
  return locale === 'ru' ? `${studio} · @красочно` : `${studio} · @studio`;
}

export function coverPlaceholderTitle(year: number, author: string | undefined): string {
  return author ? `${author} ${year}` : String(year);
}

export { createTextNode };
