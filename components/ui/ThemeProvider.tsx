'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { resolveTheme, THEME_COLORS, type ResolvedTheme } from '@/lib/theme';
import { useUiStore } from '@/stores/uiStore';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribePrefersDark(callback: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function getPrefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches;
}

function getServerPrefersDark(): boolean {
  return false;
}

interface ThemeContextValue {
  resolved: ResolvedTheme;
}

const ThemeContext = createContext<ThemeContextValue>({ resolved: 'light' });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const themeMode = useUiStore((s) => s.themeMode);
  const prefersDark = useSyncExternalStore(
    subscribePrefersDark,
    getPrefersDark,
    getServerPrefersDark,
  );
  const resolved = resolveTheme(themeMode, prefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[resolved]);
  }, [resolved]);

  const value = useMemo(() => ({ resolved }), [resolved]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useResolvedTheme(): ResolvedTheme {
  return useContext(ThemeContext).resolved;
}

export function useThemeControls() {
  const themeMode = useUiStore((s) => s.themeMode);
  const setThemeMode = useUiStore((s) => s.setThemeMode);
  const resolved = useResolvedTheme();
  const cycle = useCallback(() => {
    setThemeMode(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setThemeMode]);
  return { themeMode, setThemeMode, cycle };
}
