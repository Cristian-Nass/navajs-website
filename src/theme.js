const root = document.documentElement;

export function readTheme() {
  return root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

export function saveTheme(theme) {
  root.dataset.theme = theme;
  try { localStorage.setItem('nava-theme', theme); } catch { /* The choice lasts until reload. */ }
}
