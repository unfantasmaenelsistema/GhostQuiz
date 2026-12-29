export type AppTheme = 'dark' | 'light' | 'contrast';

const THEME_STORAGE_KEY = 'ghostquiz_theme_v1';

export function loadSavedTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'contrast') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}
