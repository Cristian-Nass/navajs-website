import { existsSync } from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { compile, readModules } from './compiler.js';
import { findPages } from './pages.js';

const PAGES = 'virtual:nava-pages';
const STYLE = '?nava&lang.css'; // the CSS of a .nava file, as a file of its own

// Turns each .nava file into a JavaScript module.
// `export component` makes a named export; a file's only export is also its default.
export default function nava() {
  let dev = false, root = '', base = '/', out = '', found;
  // The same on every computer, so that two builds of the same code give the same files.
  const nameOf = file => relative(root, file.split('?')[0]).replaceAll('\\', '/');
  const site = () => (found === undefined ? (found = findPages(root)) : found);
  return {
    name: 'nava',
    // One shared runtime, also when a dependency brings its own copy.
    config: () => ({ optimizeDeps: { exclude: ['navajs'] }, resolve: { dedupe: ['navajs'] } }),
    configResolved(config) {
      dev = config.command === 'serve' && !config.isProduction;
      ({ root, base } = config); out = resolve(root, config.build.outDir);
      if (!base.startsWith('/')) base = '/';
    },
    buildStart() { found = undefined; },
    // A new, removed or renamed page changes the routes.
    configureServer(server) {
      const changed = file => {
        if (!/[\\/]src[\\/]pages[\\/].*\.nava$/.test(file)) return;
        found = undefined;
        server.moduleGraph.invalidateAll();
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', changed); server.watcher.on('unlink', changed);
    },
    resolveId(id) { if (id === PAGES) return '\0' + PAGES; if (id.endsWith(STYLE)) return id; },
    async load(id) {
      if (id.endsWith(STYLE)) {
        const file = id.slice(0, -STYLE.length);
        // A mistake is reported by the file itself, which knows the line.
        try { return compile(await readFile(file, 'utf8'), { id: nameOf(file), only: 'css' }).css || ''; } catch { return ''; }
      }
      if (id !== '\0' + PAGES) return;
      const { pages, missing } = site() || this.error('The router needs a folder src/pages with at least index.nava.');
      const files = new Map();
      const part = file => { if (!files.has(file)) files.set(file, `p${files.size}`); return files.get(file); };
      const entry = p => `{ route: ${JSON.stringify(p.route || '')}, ...${part(p.file)}, layouts: [${p.layouts.map(part).join(', ')}] }`;
      const list = pages.map(entry).join(',\n  '), none = missing ? entry(missing) : 'null';
      return [...files].map(([file, name]) => `const ${name} = { file: ${JSON.stringify(file)}, load: () => import(${JSON.stringify(file)}) };`).join('\n')
        + `\nexport const pages = [\n  ${list}\n];\nexport const missing = ${none};`;
    },
    // Hosts such as GitHub Pages show 404.html for an address they do not know. Ours starts the app.
    async writeBundle() {
      const index = join(out, 'index.html');
      if (site() && existsSync(index) && !existsSync(join(out, '404.html'))) await copyFile(index, join(out, '404.html'));
    },
    async transform(src, id) {
      if (!id.split('?')[0].endsWith('.nava') || id.endsWith(STYLE)) return;
      const modules = await readModules(src, async path => {
        const file = (await this.resolve(path, id))?.id.split('?')[0];
        if (!file) return null;
        this.addWatchFile(file); // Compile again when an export changes from state to fn, say.
        return readFile(file, 'utf8');
      });
      let r;
      try {
        r = compile(src, { dev, id: nameOf(id), modules, routes: site()?.pages.map(p => p.route), base });
      } catch (e) {
        if (e.pos == null) throw e;
        const before = src.slice(0, e.pos).split('\n');
        const line = before.length, column = before.at(-1).length;
        const frame = src.split('\n').map((t, i) => `${String(i + 1).padStart(4)} | ${t}`)
          .flatMap((t, i) => (i + 1 === line ? [t, ' '.repeat(7 + column) + '^'] : [t]))
          .slice(Math.max(0, line - 3), line + 3).join('\n');
        this.error({ message: e.message, id, frame, loc: { file: id, line, column } });
      }
      const exports = [...r.exported, ...(r.main ? ['default'] : [])].sort().join();
      const code = [
        `import * as $ from 'navajs';`, ...r.imports, ...(r.css ? [`import ${JSON.stringify(id + STYLE)};`] : []), '', r.code, '',
        ...(dev ? r.names.map(n => `${n} = $.hot(${JSON.stringify(nameOf(id) + ':' + n)}, ${n});`) : []),
        `export { ${[...r.exported, ...r.shared].join(', ')} };`,
        ...(r.main ? [`export default ${r.main};`] : []),
        // Keep state on save; reload only if exports were added, removed or renamed.
        // A file that shares state is not swapped alone: the files that use it are updated with it.
        ...(dev && !r.shared.length ? [`import.meta.hot?.accept(m => { if (m && Object.keys(m).sort().join() !== ${JSON.stringify(exports)}) import.meta.hot.invalidate(); });`] : [])
      ].join('\n');
      return { code, map: { mappings: '' } };
    }
  };
}
