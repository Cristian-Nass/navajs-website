import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Finds the pages of an app. The files in src/pages are the routes:
//   index.nava -> /    about.nava -> /about    product/[id].nava -> /product/[id]
//   docs/[...rest].nava -> everything under /docs
//   layout.nava wraps the pages in its folder, 404.nava shows when nothing fits.
// Files that start with a capital letter are ordinary components, not pages.
export function findPages(root) {
  const base = join(root, 'src/pages');
  if (!existsSync(base)) return null;
  const pages = [];
  let missing = null;
  (function walk(folder, layouts) {
    const entries = readdirSync(join(base, folder), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    const at = name => `/src/pages/${folder}${name}`;
    if (entries.some(e => e.name === 'layout.nava')) layouts = [...layouts, at('layout.nava')];
    for (const e of entries) {
      if (e.isDirectory()) { walk(`${folder}${e.name}/`, layouts); continue; }
      const name = /^([^A-Z].*)\.nava$/.exec(e.name)?.[1];
      if (!name || name === 'layout') continue;
      const page = { file: at(e.name), layouts };
      if (name === '404' && !folder) { missing = page; continue; }
      const route = '/' + `${folder}${name}`.replace(/(^|\/)index$/, '');
      const twin = pages.find(p => shape(p.route) === shape(route));
      if (twin) throw new Error(`${twin.file} and ${page.file} are both the page ${route}. Remove one of them.`);
      pages.push({ ...page, route });
    }
  })('', []);
  // Exact names win over [id], and [id] wins over [...rest].
  const rank = r => r.split('/').map(s => (s.startsWith('[...') ? '2' : s.startsWith('[') ? '1' : '0' + s)).join('/');
  pages.sort((a, b) => (rank(a.route) < rank(b.route) ? -1 : 1));
  return { pages, missing };
}

const shape = route => route.replace(/\[\.\.\..*?\]/g, '**').replace(/\[.*?\]/g, '*');
