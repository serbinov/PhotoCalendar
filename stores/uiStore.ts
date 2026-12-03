'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n';
import { isThemeMode, type ThemeMode } from '@/lib/theme';

export type LeftPanel = 'photos' | 'templates' | 'elements' | 'text';

interface UiState {
  locale: Locale;
  themeMode: ThemeMode;
  leftPanel: LeftPanel;
  rightPanelOpen: boolean;
  bottomPanelOpen: boolean;
  gridVisible: boolean;
  rulersVisible: boolean;
  safeZoneVisible: boolean;
  dielineVisible: boolean;
  snapping: boolean;
  commandPaletteOpen: boolean;
  setLocale: (locale: Locale) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLeftPanel: (panel: LeftPanel) => void;
  toggleRightPanel: () => void;
  toggleBottomPanel: () => void;
  setGridVisible: (value: boolean) => void;
  setRulersVisible: (value: boolean) => void;
  setSafeZoneVisible: (value: boolean) => void;
  setDielineVisible: (value: boolean) => void;
  setSnapping: (value: boolean) => void;
  setCommandPaletteOpen: (value: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      locale: DEFAULT_LOCALE,
      themeMode: 'system',
      leftPanel: 'photos',
      rightPanelOpen: true,
      bottomPanelOpen: true,
      gridVisible: false,
      rulersVisible: false,
      safeZoneVisible: true,
      dielineVisible: false,
      snapping: true,
      commandPaletteOpen: false,
      setLocale: (locale) => set({ locale }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setLeftPanel: (leftPanel) => set({ leftPanel }),
      toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
      toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
      setGridVisible: (gridVisible) => set({ gridVisible }),
      setRulersVisible: (rulersVisible) => set({ rulersVisible }),
      setSafeZoneVisible: (safeZoneVisible) => set({ safeZoneVisible }),
      setDielineVisible: (dielineVisible) => set({ dielineVisible }),
      setSnapping: (snapping) => set({ snapping }),
      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    }),
    {
      name: 'pcs.ui',
      partialize: (s) => ({ locale: s.locale, themeMode: s.themeMode }),
      merge: (persisted, current) => {
        const value = (persisted ?? {}) as Partial<UiState>;
        return {
          ...current,
          locale: isLocale(value.locale) ? value.locale : current.locale,
          themeMode: isThemeMode(value.themeMode) ? value.themeMode : current.themeMode,
        };
      },
    },
  ),
);
