'use client';

import { Moon, Monitor, Sun } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { useThemeControls } from '@/components/ui/ThemeProvider';
import type { ThemeMode } from '@/lib/theme';

const ORDER: ThemeMode[] = ['light', 'dark', 'system'];
const ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

export function ThemeToggle() {
  const { t } = useT();
  const { themeMode, setThemeMode } = useThemeControls();
  const Icon = ICONS[themeMode];
  const next = ORDER[(ORDER.indexOf(themeMode) + 1) % ORDER.length] ?? 'system';
  const label = `${t('theme.label')}: ${t(`theme.${themeMode}`)}`;
  return (
    <button
      type="button"
      className="pcs-btn pcs-btn--ghost pcs-btn--icon"
      onClick={() => setThemeMode(next)}
      aria-label={label}
      title={label}
    >
      <Icon size={16} />
    </button>
  );
}
