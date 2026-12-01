import type { Locale } from '@/lib/locales';

export type Vars = Record<string, string | number | boolean | undefined>;

export interface CalendarTheme {
  id: string;
  nameKey: string;
  headerColor: string;
  dayColor: string;
  mutedColor: string;
  weekendColor: string;
  todayColor: string;
  gridLineColor: string;
  bg: string;
  accent: string;
}

export const CALENDAR_THEMES: CalendarTheme[] = [
  {
    id: 'classic',
    nameKey: 'themeName.classic',
    headerColor: '#1f2937',
    dayColor: '#111827',
    mutedColor: '#9ca3af',
    weekendColor: '#e11d48',
    todayColor: '#512dcb',
    gridLineColor: '#e5e7eb',
    bg: '#ffffff',
    accent: '#512dcb',
  },
  {
    id: 'crayon',
    nameKey: 'themeName.crayon',
    headerColor: '#c2410c',
    dayColor: '#1f2937',
    mutedColor: '#d6bfae',
    weekendColor: '#d946ef',
    todayColor: '#059669',
    gridLineColor: '#f3e8dc',
    bg: '#fffaf0',
    accent: '#f97316',
  },
  {
    id: 'mono',
    nameKey: 'themeName.mono',
    headerColor: '#000000',
    dayColor: '#111111',
    mutedColor: '#9ca3af',
    weekendColor: '#374151',
    todayColor: '#000000',
    gridLineColor: '#e5e7eb',
    bg: '#ffffff',
    accent: '#111111',
  },
];

export function findCalendarTheme(id: string): CalendarTheme {
  return CALENDAR_THEMES.find((theme) => theme.id === id) ?? CALENDAR_THEMES[0]!;
}

export function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6;
}

export function contrastText(hex: string): string {
  return isLightColor(hex) ? '#111827' : '#ffffff';
}

/** Deterministic HSL palette derived from a hue. */
export function paletteFromHue(hue: number): string[] {
  const h = ((hue % 360) + 360) % 360;
  return [0, 40, 80, 150, 210, 320].map((offset) => `hsl(${(h + offset) % 360} 45% 55%)`);
}

export function resolveVars(template: string, vars: Vars): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined
      ? String(vars[key])
      : match,
  );
}

export function defaultVars(input: {
  year: number;
  firstName?: string;
  author?: string;
  studio?: string;
  locale: Locale;
}): Record<string, string | number> {
  const { year, firstName, author, studio } = input;
  return {
    year,
    author: author ?? '',
    studio: studio ?? '',
    name: firstName ?? '',
    child: firstName ?? '',
    title: firstName ? `${firstName} ${year}` : String(year),
  };
}
