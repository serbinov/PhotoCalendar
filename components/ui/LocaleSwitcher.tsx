'use client';

import { Languages } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import type { Locale } from '@/lib/locales';

export function LocaleSwitcher() {
  const { t, locale, setLocale } = useT();
  const next: Locale = locale === 'ru' ? 'en' : 'ru';
  const label = `${locale.toUpperCase()} · ${t('locale.label')}: ${t(`locale.${locale}`)}`;
  return (
    <button
      type="button"
      className="pcs-btn pcs-btn--ghost"
      onClick={() => setLocale(next)}
      aria-label={label}
      title={label}
    >
      <Languages size={16} />
      <span className="hidden sm:inline">{locale.toUpperCase()}</span>
    </button>
  );
}
