import { lessons } from './lessons.js';

// "#/learn/state" becomes ["learn", "state"].
export function readPath() {
  return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

export function titleFor([page, id]) {
  if (!page) return 'Nava';
  if (page === 'learn') return `${(lessons.find(l => l.id === id) || lessons[0]).title} | Nava`;
  return `${page[0].toUpperCase()}${page.slice(1)} | Nava`;
}
