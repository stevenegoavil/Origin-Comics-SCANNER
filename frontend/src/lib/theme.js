// Themes: 'light', 'dark', and 'origin' (the red, black and gold shop theme).
// Saved in this browser; the first visit follows the phone's own light or dark setting.
// 'origin' is a dark theme, so it also carries the 'dark' class that the dark: styles use.
const KEY = 'theme';

export function currentTheme() {
  const c = document.documentElement.classList;
  return c.contains('origin') ? 'origin' : c.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(theme) {
  const c = document.documentElement.classList;
  c.toggle('dark', theme === 'dark' || theme === 'origin');
  c.toggle('origin', theme === 'origin');
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: just not remembered */ }
}
