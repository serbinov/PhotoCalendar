import type { CalendarNode, ObjNode, Page, PageRole, PrintComponentRef, ProjectDoc } from '@/types';
import type { PrintProfile } from '@/types/print';
import { findProfile } from '@/core/print/printProfiles';
import { findCalendarTheme, type CalendarTheme } from './calendarThemes';
import {
  createCalendarNode,
  createQrNode,
  createTextNode,
  createDecorNode,
} from '@/core/editor/nodeFactory';
import { generateCalendar } from '@/core/calendar/calendarEngine';
import { monthTitle } from '@/core/calendar/calendarLayout';
import type { Locale } from '@/lib/locales';
import { uid } from '@/lib/utils';

export interface BuildContext {
  profile: PrintProfile;
  year: number;
  firstMonth: number;
  weekStartsOn: 0 | 1;
  locale: Locale;
  author?: string;
  studio?: string;
  title?: string;
  contacts?: string;
  qrUrl?: string;
  themeId?: string;
  /** Photo ids to distribute across month pages. */
  photoIds?: string[];
  /** Fill a photo frame on month pages. */
  monthPhotoFrame?: boolean;
}

export function themeFor(ctx: BuildContext): CalendarTheme {
  return findCalendarTheme(ctx.themeId ?? 'classic');
}

function page(role: PageRole, component: PrintComponentRef, background: string): Page {
  return { id: uid('page'), role, components: component, objects: [], background };
}

function pageSize(ctx: BuildContext): { w: number; h: number } {
  return ctx.profile.pageTrimMm;
}

/** Title text used on cover/final pages, resolving `{year}` / `{author}`. */
export function coverTitle(ctx: BuildContext): string {
  const prefix = ctx.title ?? ctx.author ?? '';
  return prefix ? `${prefix} · ${ctx.year}` : String(ctx.year);
}

export function buildCoverPage(ctx: BuildContext): Page {
  const size = pageSize(ctx);
  const pad = ctx.profile.safeMm;
  const result = page('cover', { kind: 'cover' }, '#ffffff');
  const { accent } = themeFor(ctx);
  result.objects.push(
    createDecorNode({
      shape: 'rect',
      fill: accent,
      transform: { x: 0, y: size.h * 0.62, w: size.w, h: size.h * 0.38, rotation: 0 },
      opacity: 0.12,
    }),
    createTextNode({
      text: String(ctx.year),
      fontFamily: 'Inter, sans-serif',
      fontSizePt: Math.min(160, size.h * 0.28),
      color: '#111827',
      bold: true,
      align: 'center',
      transform: { x: pad, y: size.h * 0.1, w: size.w - pad * 2, h: size.h * 0.3, rotation: 0 },
    }),
    createTextNode({
      text: ctx.title ?? ctx.author ?? ctx.studio ?? '',
      fontSizePt: 22,
      color: '#374151',
      align: 'center',
      transform: { x: pad, y: size.h * 0.42, w: size.w - pad * 2, h: 16, rotation: 0 },
    }),
  );
  return result;
}

export function buildMonthPage(ctx: BuildContext, month: number): Page {
  const size = pageSize(ctx);
  const theme = themeFor(ctx);
  const pad = ctx.profile.safeMm;
  const result = page('month', { kind: 'month' }, '#ffffff');
  result.month = month;

  const calendarHeight = size.h * (ctx.monthPhotoFrame ? 0.5 : 0.78);
  const calendarY = size.h - calendarHeight - pad;
  const calendarNode = createCalendarNode({
    layout: 'month',
    month,
    weekStartsOn: ctx.weekStartsOn,
    color: theme.dayColor,
    mutedColor: theme.mutedColor,
    weekendColor: theme.weekendColor,
    todayColor: theme.todayColor,
    headerColor: theme.headerColor,
    gridLineColor: theme.gridLineColor,
    showGridLines: true,
    transform: { x: pad, y: calendarY, w: size.w - pad * 2, h: calendarHeight, rotation: 0 },
  });
  result.objects.push(calendarNode);

  if (ctx.monthPhotoFrame) {
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: theme.gridLineColor,
        transform: { x: pad, y: pad, w: size.w - pad * 2, h: calendarY - pad * 2, rotation: 0 },
        opacity: 0.35,
      }),
    );
  }
  return result;
}

export function buildPosterPage(ctx: BuildContext): Page {
  const size = pageSize(ctx);
  const theme = themeFor(ctx);
  const pad = ctx.profile.safeMm;
  const result = page('poster', { kind: 'poster' }, '#ffffff');
  result.objects.push(
    createCalendarNode({
      layout: 'year',
      weekStartsOn: ctx.weekStartsOn,
      color: theme.dayColor,
      mutedColor: theme.mutedColor,
      weekendColor: theme.weekendColor,
      todayColor: theme.todayColor,
      headerColor: theme.headerColor,
      gridLineColor: theme.gridLineColor,
      showGridLines: false,
      yearGrid: { cols: 4, rows: 3 },
      transform: { x: pad, y: size.h * 0.16, w: size.w - pad * 2, h: size.h * 0.78, rotation: 0 },
    }),
    createTextNode({
      text: String(ctx.year),
      fontSizePt: Math.min(120, size.h * 0.1),
      bold: true,
      color: theme.headerColor,
      align: 'center',
      transform: { x: pad, y: size.h * 0.03, w: size.w - pad * 2, h: size.h * 0.1, rotation: 0 },
    }),
  );
  return result;
}

export function buildFinalPage(ctx: BuildContext): Page {
  const size = pageSize(ctx);
  const pad = ctx.profile.safeMm;
  const result = page('final', { kind: 'final' }, '#ffffff');
  result.objects.push(
    createTextNode({
      text: ctx.locale === 'ru' ? 'Спасибо!' : 'Thank you!',
      fontSizePt: 34,
      bold: true,
      color: '#111827',
      align: 'center',
      transform: { x: pad, y: size.h * 0.16, w: size.w - pad * 2, h: 20, rotation: 0 },
    }),
    createTextNode({
      text: ctx.studio ?? ctx.author ?? '',
      fontSizePt: 16,
      color: '#4b5563',
      align: 'center',
      transform: { x: pad, y: size.h * 0.26, w: size.w - pad * 2, h: 14, rotation: 0 },
    }),
  );
  if (ctx.contacts) {
    result.objects.push(
      createTextNode({
        text: ctx.contacts,
        fontSizePt: 12,
        color: '#6b7280',
        align: 'center',
        transform: { x: pad, y: size.h * 0.42, w: size.w - pad * 2, h: 12, rotation: 0 },
      }),
    );
  }
  if (ctx.qrUrl) {
    result.objects.push(
      createQrNode({
        value: ctx.qrUrl,
        transform: { x: (size.w - 30) / 2, y: size.h * 0.62, w: 30, h: 30, rotation: 0 },
      }),
    );
  }
  return result;
}

export function buildBasePage(ctx: BuildContext): Page {
  const size =
    ctx.profile.components.find((c) => c.kind === 'base')?.trimMm ?? ctx.profile.pageTrimMm;
  const result = page('base', { kind: 'base' }, '#ffffff');
  result.objects.push(
    createTextNode({
      text: ctx.studio ?? 'PhotoCalendar',
      fontSizePt: 16,
      color: '#111827',
      align: 'center',
      transform: { x: 5, y: size.h * 0.4, w: size.w - 10, h: 12, rotation: 0 },
    }),
  );
  return result;
}

export function buildRibbonPage(ctx: BuildContext, month: number): Page {
  const size =
    ctx.profile.components.find((c) => c.kind === 'ribbon')?.trimMm ?? ctx.profile.pageTrimMm;
  const theme = themeFor(ctx);
  const result = page('ribbon', { kind: 'ribbon' }, '#ffffff');
  result.month = month;
  const calendar = generateCalendar(ctx.year, month, ctx.weekStartsOn);
  result.objects.push(
    createTextNode({
      text: monthTitle(ctx.year, month, ctx.locale),
      fontSizePt: 14,
      bold: true,
      color: theme.headerColor,
      transform: { x: 5, y: 5, w: size.w - 10, h: 8, rotation: 0 },
    }),
    createCalendarNode({
      layout: 'month',
      month,
      weekStartsOn: ctx.weekStartsOn,
      color: theme.dayColor,
      mutedColor: theme.mutedColor,
      weekendColor: theme.weekendColor,
      showGridLines: true,
      yearGrid: { cols: calendar.weekLength, rows: calendar.weekCount },
      transform: { x: 5, y: 16, w: size.w - 10, h: size.h - 21, rotation: 0 },
    }),
  );
  return result;
}

export interface BuildPagesResult {
  pages: Page[];
}

/**
 * Builds the page list dictated by a print profile:
 * cover → 12 months (or base + ribbon) → final → backing.
 */
export function buildPagesForProfile(ctx: BuildContext): BuildPagesResult {
  const pages: Page[] = [];
  const profile = ctx.profile;
  const kinds = new Set(profile.components.map((c) => c.kind));

  if (kinds.has('base') && kinds.has('ribbon')) {
    pages.push(buildBasePage(ctx));
    for (let i = 0; i < 12; i += 1) {
      const month = (ctx.firstMonth + i) % 12;
      pages.push(buildRibbonPage(ctx, month));
    }
    return { pages };
  }

  if (kinds.has('poster')) {
    pages.push(buildPosterPage(ctx));
    return { pages };
  }

  if (profile.block.hasCover) pages.push(buildCoverPage(ctx));
  for (let i = 0; i < 12; i += 1) {
    const month = (ctx.firstMonth + i) % 12;
    pages.push(buildMonthPage(ctx, month));
  }
  if (profile.block.hasFinal) pages.push(buildFinalPage(ctx));
  return { pages };
}

/** Applies a named theme to every calendar node on the page. */
export function applyThemeToPage(pageData: Page, theme: CalendarTheme): Page {
  const objects: ObjNode[] = pageData.objects.map((node) => {
    if (node.kind !== 'calendar') return node;
    const calendar: CalendarNode = {
      ...node,
      color: theme.dayColor,
      mutedColor: theme.mutedColor,
      weekendColor: theme.weekendColor,
      todayColor: theme.todayColor,
      headerColor: theme.headerColor,
      gridLineColor: theme.gridLineColor,
    };
    return calendar;
  });
  return { ...pageData, objects };
}

/** Resolves a profile safely for template builders. */
export function resolveProfile(doc: Pick<ProjectDoc, 'printProfileId'>): PrintProfile {
  const profile = findProfile(doc.printProfileId);
  if (!profile) throw new Error(`Unknown print profile: ${doc.printProfileId}`);
  return profile;
}
