export type AppTheme = 'obsidian' | 'cyber' | 'mono';

export const STORAGE_THEME_KEY = 'routine_tracker_theme_v1';

export const THEME_ORDER: AppTheme[] = ['obsidian', 'cyber', 'mono'];

export const THEME_META: Record<
  AppTheme,
  {
    name: string;
    shortLabel: string;
    swatchColor: string;
    themeColor: string;
  }
> = {
  obsidian: {
    name: 'Obsidian Jewel',
    shortLabel: 'OBSIDIAN',
    swatchColor: '#d1151d',
    themeColor: '#000000',
  },
  cyber: {
    name: 'Crimson Terminal',
    shortLabel: 'CRIMSON',
    swatchColor: '#ff1e38',
    themeColor: '#040405',
  },
  mono: {
    name: 'Classic Monochrome',
    shortLabel: 'MONO',
    swatchColor: '#ffffff',
    themeColor: '#000000',
  },
};

export function getNextTheme(current: AppTheme): AppTheme {
  const idx = THEME_ORDER.indexOf(current);
  return THEME_ORDER[(idx + 1) % THEME_ORDER.length];
}

export function loadTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'obsidian' || saved === 'cyber' || saved === 'mono') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  // Default to the pitch-black deep jewel theme
  return 'obsidian';
}

export function saveTheme(theme: AppTheme): void {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // ignore storage errors
  }
  applyThemeToDocument(theme);
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META[theme].themeColor);
  }
}
