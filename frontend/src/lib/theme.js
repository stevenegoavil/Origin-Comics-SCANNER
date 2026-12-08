// Light/dark mode. Saved in this browser; falls back to the phone's own setting.
const KEY = 'theme';

export function currentTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: just not remembered */ }
}
