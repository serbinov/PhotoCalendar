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
      className="pcs-btn pcs-btn--round w-auto! px-3!"
      onClick={() => setLocale(next)}
      aria-label={label}
      title={label}
    >
      <Languages size={16} />
      <span className="font-mono text-[0.8125rem] max-[359px]:hidden">{locale.toUpperCase()}</span>
    </button>
  );
}
