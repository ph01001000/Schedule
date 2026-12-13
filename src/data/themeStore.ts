export type AppTheme = 'cyber' | 'mono';

export const STORAGE_THEME_KEY = 'routine_tracker_theme_v1';

export function loadTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'mono' || saved === 'cyber') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  // Default to the new bare-metal crimson/green terminal aesthetic
  return 'cyber';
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
    metaTheme.setAttribute('content', theme === 'cyber' ? '#040405' : '#000000');
  }
}
