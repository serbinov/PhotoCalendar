import { beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_INIT_SCRIPT, UI_STORE_KEY } from './theme';

const runInitScript = () => {
  new Function(THEME_INIT_SCRIPT)();
};

const mockSystemDark = (matches: boolean) => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
};

const storeTheme = (themeMode: string) => {
  localStorage.setItem(UI_STORE_KEY, JSON.stringify({ state: { themeMode }, version: 0 }));
};

describe('THEME_INIT_SCRIPT', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    mockSystemDark(false);
  });

  it('applies the stored dark mode before hydration', () => {
    storeTheme('dark');
    runInitScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('keeps light when the user chose light and the system prefers dark', () => {
    mockSystemDark(true);
    storeTheme('light');
    runInitScript();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('follows the system preference in system mode', () => {
    mockSystemDark(true);
    storeTheme('system');
    runInitScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('falls back to the system preference without a stored choice', () => {
    mockSystemDark(true);
    runInitScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
