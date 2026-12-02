export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'pcs.theme';
export const UI_STORE_KEY = 'pcs.ui';

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: '#fbf6f0',
  dark: '#151021',
};

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return prefersDark ? 'dark' : 'light';
  return mode;
}

/** Runs before hydration to avoid a flash of the wrong theme. */
export const THEME_INIT_SCRIPT = `(function(){try{var m='system';var raw=localStorage.getItem('${UI_STORE_KEY}');if(raw){var stored=JSON.parse(raw);var mode=stored&&stored.state&&stored.state.themeMode;if(mode==='light'||mode==='dark'||mode==='system')m=mode;}var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;
