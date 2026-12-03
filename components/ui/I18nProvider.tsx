'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { translate, type TParams } from '@/lib/i18n';
import type { Locale } from '@/lib/locales';
import { useUiStore } from '@/stores/uiStore';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: TParams) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const t = useCallback(
    (key: string, params?: TParams) => translate(locale, key, params),
    [locale],
  );
  const value = useMemo<I18nContextValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    const locale = useUiStore.getState().locale;
    return {
      locale,
      setLocale: useUiStore.getState().setLocale,
      t: (key, params) => translate(locale, key, params),
    };
  }
  return context;
}
