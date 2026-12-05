'use client';

import { useEffect } from 'react';
import { useT } from '@/components/ui/I18nProvider';

export function HtmlLang() {
  const { locale } = useT();
  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = locale;
  }, [locale]);
  return null;
}
