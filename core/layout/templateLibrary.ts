import type { LayoutRole, LayoutTemplate } from './templateTypes';

const MONTH_PORTRAIT: LayoutTemplate[] = [
  {
    id: 'hero-top',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0, y: 0, w: 1, h: 0.56 }],
    calendarBox: { x: 0.05, y: 0.63, w: 0.9, h: 0.32 },
  },
  {
    id: 'frame',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0.08, y: 0.06, w: 0.84, h: 0.47 }],
    calendarBox: { x: 0.08, y: 0.59, w: 0.84, h: 0.35 },
  },
  {
    id: 'side',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0, y: 0, w: 0.47, h: 1 }],
    calendarBox: { x: 0.53, y: 0.1, w: 0.43, h: 0.8 },
  },
  {
    id: 'calendar-top',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0, y: 0.64, w: 1, h: 0.36 }],
    calendarBox: { x: 0.05, y: 0.08, w: 0.9, h: 0.5 },
  },
  {
    id: 'sticker',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0.12, y: 0.1, w: 0.76, h: 0.44 }],
    calendarBox: { x: 0.1, y: 0.58, w: 0.8, h: 0.35 },
  },
  {
    id: 'panorama',
    role: 'month',
    orientation: 'portrait',
    slots: [{ x: 0, y: 0, w: 1, h: 0.66 }],
    calendarBox: { x: 0.05, y: 0.7, w: 0.9, h: 0.25 },
  },
];

const MONTH_LANDSCAPE: LayoutTemplate[] = [
  {
    id: 'hero-top',
    role: 'month',
    orientation: 'landscape',
    slots: [{ x: 0, y: 0, w: 1, h: 0.52 }],
    calendarBox: { x: 0.05, y: 0.6, w: 0.9, h: 0.35 },
  },
  {
    id: 'side-left',
    role: 'month',
    orientation: 'landscape',
    slots: [{ x: 0, y: 0, w: 0.46, h: 1 }],
    calendarBox: { x: 0.51, y: 0.1, w: 0.45, h: 0.82 },
  },
  {
    id: 'side-right',
    role: 'month',
    orientation: 'landscape',
    slots: [{ x: 0.54, y: 0, w: 0.46, h: 1 }],
    calendarBox: { x: 0.04, y: 0.1, w: 0.45, h: 0.82 },
  },
  {
    id: 'calendar-top',
    role: 'month',
    orientation: 'landscape',
    slots: [{ x: 0, y: 0.62, w: 1, h: 0.38 }],
    calendarBox: { x: 0.05, y: 0.06, w: 0.9, h: 0.52 },
  },
  {
    id: 'frame',
    role: 'month',
    orientation: 'landscape',
    slots: [{ x: 0.06, y: 0.06, w: 0.88, h: 0.46 }],
    calendarBox: { x: 0.08, y: 0.58, w: 0.84, h: 0.36 },
  },
];

const COVER: LayoutTemplate[] = [
  {
    id: 'cover-full',
    role: 'cover',
    orientation: 'any',
    slots: [{ x: 0, y: 0, w: 1, h: 1 }],
    titleBox: { x: 0.08, y: 0.78, w: 0.84, h: 0.14 },
    emojiBox: { x: 0.78, y: 0.05, w: 0.14, h: 0.08 },
  },
  {
    id: 'cover-split',
    role: 'cover',
    orientation: 'any',
    slots: [{ x: 0, y: 0, w: 1, h: 0.64 }],
    titleBox: { x: 0.1, y: 0.7, w: 0.8, h: 0.16 },
    emojiBox: { x: 0.78, y: 0.68, w: 0.14, h: 0.08 },
  },
  {
    id: 'cover-framed',
    role: 'cover',
    orientation: 'any',
    slots: [{ x: 0.1, y: 0.12, w: 0.8, h: 0.58 }],
    titleBox: { x: 0.1, y: 0.74, w: 0.8, h: 0.12 },
    emojiBox: { x: 0.44, y: 0.04, w: 0.12, h: 0.06 },
  },
  {
    id: 'cover-side',
    role: 'cover',
    orientation: 'any',
    slots: [{ x: 0, y: 0, w: 0.58, h: 1 }],
    titleBox: { x: 0.62, y: 0.3, w: 0.34, h: 0.4 },
    emojiBox: { x: 0.68, y: 0.18, w: 0.16, h: 0.08 },
  },
];

const FINAL: LayoutTemplate[] = [
  {
    id: 'final-frame',
    role: 'final',
    orientation: 'any',
    slots: [{ x: 0.14, y: 0.3, w: 0.72, h: 0.4 }],
    titleBox: { x: 0.1, y: 0.74, w: 0.8, h: 0.1 },
    emojiBox: { x: 0.36, y: 0.12, w: 0.28, h: 0.14 },
  },
];

const RIBBON: LayoutTemplate[] = [
  {
    id: 'ribbon-left',
    role: 'ribbon',
    orientation: 'landscape',
    slots: [{ x: 0, y: 0, w: 0.5, h: 1 }],
    calendarBox: { x: 0.54, y: 0.08, w: 0.42, h: 0.84 },
  },
  {
    id: 'ribbon-right',
    role: 'ribbon',
    orientation: 'landscape',
    slots: [{ x: 0.5, y: 0, w: 0.5, h: 1 }],
    calendarBox: { x: 0.04, y: 0.08, w: 0.42, h: 0.84 },
  },
  {
    id: 'ribbon-top',
    role: 'ribbon',
    orientation: 'landscape',
    slots: [{ x: 0, y: 0, w: 1, h: 0.48 }],
    calendarBox: { x: 0.05, y: 0.56, w: 0.9, h: 0.4 },
  },
];

const BASE: LayoutTemplate[] = [
  {
    id: 'base-full',
    role: 'base',
    orientation: 'any',
    slots: [],
    titleBox: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
    emojiBox: { x: 0.36, y: 0.18, w: 0.28, h: 0.18 },
  },
];

export interface TemplateSet {
  months: LayoutTemplate[];
  cover: LayoutTemplate[];
  final: LayoutTemplate[];
  ribbon: LayoutTemplate[];
  base: LayoutTemplate[];
}

export function templateSetFor(aspect: number): TemplateSet {
  return {
    months: aspect >= 1 ? MONTH_LANDSCAPE : MONTH_PORTRAIT,
    cover: COVER,
    final: FINAL,
    ribbon: RIBBON,
    base: BASE,
  };
}

export function templatesForRole(role: LayoutRole, aspect: number): LayoutTemplate[] {
  const set = templateSetFor(aspect);
  if (role === 'month') return set.months;
  if (role === 'cover') return set.cover;
  if (role === 'final') return set.final;
  if (role === 'ribbon') return set.ribbon;
  if (role === 'base') return set.base;
  return [];
}

export function findTemplate(role: LayoutRole, aspect: number, id: string): LayoutTemplate {
  const templates = templatesForRole(role, aspect);
  return templates.find((template) => template.id === id) ?? templates[0]!;
}

export const ALL_TEMPLATE_IDS = {
  monthsPortrait: MONTH_PORTRAIT.map((template) => template.id),
  monthsLandscape: MONTH_LANDSCAPE.map((template) => template.id),
  cover: COVER.map((template) => template.id),
  final: FINAL.map((template) => template.id),
  ribbon: RIBBON.map((template) => template.id),
};
