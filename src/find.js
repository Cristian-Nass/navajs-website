import { lessons } from './lessons.js';
import { words } from './words.js';
import { syntax, files } from './reference.js';

const pages = [
  ...lessons.map(l => ({ title: l.title, where: l.group, href: `#/learn/${l.id}`, text: JSON.stringify(l.body) })),
  ...words.map(w => ({ title: w.name, where: w.job, href: `#/reference/${w.name}`, text: w.more })),
  ...[...syntax, ...files].map(s => ({ title: s.name, where: s.text.split('.')[0].replaceAll('`', ''), href: `#/reference/${s.id}`, text: s.text }))
];

// Titles that start with the query come first, then titles that contain it, then body text.
export function find(query) {
  const q = query.trim().toLowerCase();
  if (!q) return pages.slice(0, 6);
  const rank = p => {
    const t = p.title.toLowerCase();
    return t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : q.length > 2 && p.text.toLowerCase().includes(q) ? 3 : 4;
  };
  return pages.map(p => ({ p, r: rank(p) })).filter(x => x.r < 4).sort((a, b) => a.r - b.r).slice(0, 8).map(x => x.p);
}
