import ru from '@/locales/ru.json';
import en from '@/locales/en.json';
import {
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
  LOCALES,
  type Locale,
  type Messages,
} from './locales';

const catalogs: Record<Locale, Messages> = { ru, en };

export type TParams = Record<string, string | number>;

function lookup(messages: Messages, path: string): string | undefined {
  const segments = path.split('.');
  let node: unknown = messages;
  for (const segment of segments) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[segment];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Substitutes `{name}` placeholders; unknown placeholders stay visible for QA. */
export function interpolate(template: string, params?: TParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

export function translate(locale: Locale, key: string, params?: TParams): string {
  const primary = lookup(catalogs[locale], key);
  if (primary !== undefined) return interpolate(primary, params);
  const fallback = lookup(catalogs[FALLBACK_LOCALE], key);
  if (fallback !== undefined) return interpolate(fallback, params);
  return key;
}

/** Flattens a catalog into dotted keys — used by tests to detect raw keys in UI. */
export function flattenCatalog(locale: Locale): string[] {
  const result: string[] = [];
  const walk = (node: unknown, prefix: string) => {
    if (typeof node !== 'object' || node === null) {
      result.push(prefix);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      walk(value, prefix ? `${prefix}.${key}` : key);
    }
  };
  walk(catalogs[locale], '');
  return result;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
  for (const language of navigator.languages ?? [navigator.language]) {
    const base = language.split('-')[0]?.toLowerCase();
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

export { DEFAULT_LOCALE, FALLBACK_LOCALE, LOCALES };
export type { Locale, Messages };
