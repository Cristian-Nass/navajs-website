import { compile } from './compiler.js';

// Turns each .nava file into a JavaScript module.
// `export component` makes a named export; a file's only export is also its default.
export default function nava() {
  let dev = false;
  return {
    name: 'nava',
    configResolved(config) { dev = config.command === 'serve' && !config.isProduction; },
    transform: {
      filter: { id: /\.nava$/ },
      handler(src, id) {
        try {
          const r = compile(src, { dev });
          const code = [`import * as $ from 'nava';`, ...r.imports, '', r.code, '', ...(dev ? r.names.map(n => `${n} = $.hot(${JSON.stringify(id + ':' + n)}, ${n});`) : []),
            `export { ${r.exported.join(', ')} };`, ...(r.main ? [`export default ${r.main};`] : []),
            // Keep state on save; reload only if components were added, removed or renamed.
            ...(dev ? [`import.meta.hot?.accept(m => { if (m && Object.keys(m).sort().join() !== ${JSON.stringify([...r.exported, ...(r.main ? ['default'] : [])].sort().join())}) import.meta.hot.invalidate(); });`] : [])].join('\n');
          return { code, map: null };
        } catch (e) {
          if (e.pos == null) throw e;
          const before = src.slice(0, e.pos).split('\n');
          const line = before.length, column = before.at(-1).length;
          const frame = src.split('\n').map((t, i) => `${String(i + 1).padStart(4)} | ${t}`)
            .flatMap((t, i) => (i + 1 === line ? [t, ' '.repeat(7 + column) + '^'] : [t]))
            .slice(Math.max(0, line - 3), line + 3).join('\n');
          this.error({ message: e.message, id, frame, loc: { file: id, line, column } });
        }
      }
    }
  };
}
