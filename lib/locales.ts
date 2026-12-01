export const LOCALES = ['ru', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export type Messages = Record<string, string | Record<string, unknown>>;

export const DEFAULT_LOCALE: Locale = 'ru';
export const FALLBACK_LOCALE: Locale = 'ru';
