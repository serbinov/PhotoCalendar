'use client';

import { Moon, Sun } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { useResolvedTheme, useThemeControls } from '@/components/ui/ThemeProvider';

export function ThemeToggle() {
  const { t } = useT();
  const { setThemeMode } = useThemeControls();
  const resolved = useResolvedTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const label = `${t('theme.label')}: ${t(`theme.${resolved}`)}`;
  return (
    <button
      type="button"
      className="pcs-btn pcs-btn--ghost pcs-btn--icon"
      onClick={() => setThemeMode(next)}
      aria-label={label}
      aria-pressed={resolved === 'dark'}
      title={label}
    >
      {resolved === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
