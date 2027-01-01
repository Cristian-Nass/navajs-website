import * as acorn from 'acorn';
import { markFor, scopeCss } from './styles.js';

// ---------- Compiler ----------
class NavaError extends Error { constructor(m, pos) { super(m); this.pos = pos; } }
const VOID = /^(area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

const IMPORT = /^import\s*(?:([\w$*\s{},]+?)\s*from\s*)?(["'])([^"'\n]+)\2;?/;
// Parts of the package that hold state, so they need no look inside.
const BUILT_IN = { 'navajs/router': { Pages: 'component', path: 'state', query: 'state', loading: 'state', go: 'fn' } };
// What keeps running until someone stops it.
const KEEPS_GOING = /^(setInterval|addEventListener|subscribe|observe|watchPosition)$/;
const KEEPS_OPEN = /^(WebSocket|EventSource|BroadcastChannel|Worker|SharedWorker)$/;
const MEMBER = /^(state|derived|load|watch|connect|fn)$/;

// The .nava files that a file imports, as written: ["./cart.nava"]
function navaImports(src) {
  const list = [];
  for (let i = 0, m; i += /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/.exec(src.slice(i))[0].length, m = IMPORT.exec(src.slice(i)); i += m[0].length) if (m[3].endsWith('.nava')) list.push(m[3]);
  return list;
}

// Looks at the imported files, so that compile() knows what is state and what is a function.
// read(path) gives a file's text, or null. A file with an error counts as not looked at.
async function readModules(src, read) {
  const modules = {};
  for (const path of navaImports(src)) {
    try { const text = await read(path); if (text != null) modules[path] = compile(text).kinds; } catch { /* It reports its own error. */ }
  }
  return modules;
}

function compile(src, { dev = false, loose = false, id = '', modules = {}, routes = null, base = '/', only = '' } = {}) {
  let i = 0, inSvg = 0;
  const opts = { ecmaVersion: 2022, allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true };
  const fail = (m, p = i) => { throw new NavaError(m, p); };
  const ws = () => { const m = /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/.exec(src.slice(i)); i += m[0].length; };
  const inline = () => { while (src[i] === ' ' || src[i] === '\t') i++; };
  const word = what => { ws(); const m = /^[A-Za-z_$][\w$-]*/.exec(src.slice(i)); if (!m) fail(`Expected ${what} here.`); i += m[0].length; return m[0]; };
  const name = what => { const p = (ws(), i), w = word(what); if (w.includes('-')) fail('Names cannot contain a dash.', p); return w; };
  const eat = s => { ws(); if (!src.startsWith(s, i)) fail(`Expected \`${s}\` here.`); i += s.length; };
  const js = (fn, base) => { try { return fn(); } catch (e) { if (e instanceof NavaError) throw e; fail('Invalid JavaScript: ' + e.message.replace(/ \(\d+:\d+\)$/, ''), base + (e.pos || 0)); } };

  // Text between a matching pair; the tokenizer knows strings, regexes and templates.
  function pair(open, close) {
    ws(); const at = i; if (src[i] !== open) fail(`Expected \`${open}\` here.`);
    return js(() => {
      const t = acorn.tokenizer(src.slice(at), opts); let d = 0;
      for (;;) {
        const k = t.getToken(), l = k.type.label;
        if (l === 'eof') fail(`This \`${open}\` is never closed.`, at);
        if (l === open || (open === '{' && l === '${')) d++;
        if (l === close && !--d) { i = at + k.end; return { code: src.slice(at + 1, i - 1), pos: at + 1 }; }
      }
    }, at);
  }

  const out = [];
  const imports = [], known = new Set(), used = [], names = [], exported = [], starts = [];
  // Names every component in this file can use: state and functions written outside components, and
  // the ones imported from other .nava files (those have `from`, and only that file may change them).
  const globals = new Map(), spaces = new Map(), top = [], shared = [], units = [];
  for (let m; ws(), m = IMPORT.exec(src.slice(i));) {
    const at = i; i += m[0].length; imports.push(m[0].replace(/;?$/, ';'));
    for (const q of js(() => acorn.parse(m[0], { ...opts, sourceType: 'module' }), at).body[0].specifiers) {
      const local = q.local.name, from = m[3], p = at + q.start;
      if (known.has(local)) fail(`\`${local}\` is already defined.`, p);
      known.add(local);
      if (!from.endsWith('.nava') && !BUILT_IN[from]) continue;
      const kinds = BUILT_IN[from] || modules[from]; // undefined when the other file was not looked at
      if (q.type === 'ImportNamespaceSpecifier') { spaces.set(local, { kinds, from }); continue; }
      const wanted = q.type === 'ImportDefaultSpecifier' ? 'default' : q.imported.name;
      if (kinds && !kinds[wanted]) fail(wanted === 'default' ? `${from} has no default export. Import by name: \`import { ${local} } from "${from}"\`` : `\`${wanted}\` is not exported by ${from}.`, p);
      const kind = kinds ? kinds[wanted] : wanted === 'default' || /^[A-Z]/.test(wanted) ? 'component' : 'unknown';
      if (kind !== 'component') globals.set(local, { kind, from });
    }
  }
  ws(); if (i >= src.length) fail('Start with `component Name { ... }`.');
  // Everything is read first and compiled after, so the order in a file does not matter.
  let style = null;
  while (ws(), i < src.length) {
    const p = i; let w = word('`component`');
    const isExport = w === 'export'; if (isExport) w = word('`component`');
    if (w === 'component') { const u = component(); if (known.has(u.cname)) fail(`\`${u.cname}\` is already defined.`, p); names.push(u.cname); starts.push(p); known.add(u.cname); units.push(u); if (isExport) exported.push(u.cname); continue; }
    if (w === 'style' && !isExport) { if (style) fail('A file can have one `style` block. Put the CSS together.', p); style = cssBlock(); continue; }
    if (!MEMBER.test(w)) fail('Only `import` (at the top), `component`, `state`, `derived`, `load`, `watch`, `connect`, `fn` and `style` are allowed outside a component.', p);
    if (isExport && /^(watch|connect)$/.test(w)) fail(`A \`${w}\` has no name, so it cannot be exported.`, p);
    member(w, p, top, (n, kind, q) => { if (known.has(n)) fail(`\`${n}\` is already defined.`, q); known.add(n); globals.set(n, { kind }); if (isExport) shared.push(n); });
  }
  for (const q of used) if (!known.has(q.tag)) fail(`Component \`${q.tag}\` was not found. Define it in this file or \`import\` it.`, q.p);
  if (names.length && !exported.length) {
    if (names.length > 1 && !loose) fail('This file has several components. Write `export` before the one other files should get.', starts.at(-1));
    exported.push(names.at(-1));
  }
  if (!names.length && !shared.length) fail('Nothing in this file is exported. Write `export` before what other files should get.', top[0]?.p ?? 0);

  const mark = style && markFor(id || src), css = style && scopeCss(style.code, mark, (m, at) => fail(m, style.pos + at));
  if (only === 'css') return { css };

  let topFacts = [], topFns = new Map();
  if (top.length) {
    const m = generate({ vars: new Map(), items: top, props: [] });
    topFacts = m.facts; topFns = m.fns;
    out.push((dev ? [`$.fresh(${JSON.stringify(id)});`, ...m.L, '$.sealed();'] : m.L).join('\n'));
  }
  for (const u of units) {
    const { L, hasChildren } = generate(u);
    out.push(`function ${u.cname}(${u.props.length ? `{ ${u.props.map(n => n + ' = $.none').join(', ')} }` : hasChildren ? 'props' : ''}${hasChildren ? ', children' : ''}) {\n  ${L.join('\n  ')}\n}`);
  }
  const main = exported.length === 1 ? exported[0] : null;
  // What other files need to know about each export.
  const kinds = Object.fromEntries([...exported.map(n => [n, 'component']), ...shared.map(n => [n, globals.get(n).kind]), ...(main ? [['default', 'component']] : [])]);
  // A project gets its CSS from the Vite plugin. Where there is none, such as a playground, the code brings it.
  if (css && loose) out.unshift(`$.css(${JSON.stringify(mark)}, ${JSON.stringify(css)});`);
  return { code: out.join('\n\n'), main, names, exported, shared, kinds, imports, css };

  // style { ... }: everything up to the brace that closes it, whatever CSS is inside.
  function cssBlock() {
    ws(); const at = i; eat('{'); const pos = i;
    for (let d = 1; ;) {
      if (i >= src.length) fail('This `style` block is never closed.', at);
      const m = /^(?:\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.)/.exec(src.slice(i));
      if (m) { i += m[0].length; continue; }
      if (src[i] === '{') d++; else if (src[i] === '}' && !--d) { i++; return { code: src.slice(pos, i - 1), pos }; }
      i++;
    }
  }

  // state, derived, load, fn, watch or connect: the same inside and outside a component.
  function member(kw, p, items, declare) {
    if (kw === 'state' || kw === 'derived' || kw === 'load') {
      const np = (ws(), i), n = name('a name'); eat('='); ws(); const s = i;
      const node = js(() => acorn.parseExpressionAt(src, i, opts), 0); i = node.end;
      while (src[i] === ')' ) i++;
      declare(n, kw, np); items.push({ kw, n, p, code: src.slice(s, i), pos: s });
      inline(); if (src[i] === ';') i++;
    } else if (kw === 'fn') {
      const np = (ws(), i), n = name('a function name'), a = pair('(', ')'), b = pair('{', '}');
      declare(n, 'fn', np); items.push({ kw, n, p, a, b });
    } else if (kw === 'watch') {
      const names = []; do { ws(); const q = i; names.push({ n: name('the name of a value'), p: q }); ws(); } while (src[i] === ',' && ++i);
      items.push({ kw, names, p, b: pair('{', '}') });
    } else items.push({ kw, p, b: pair('{', '}') });
  }

  function component() {
    const cname = name('a component name'), at = i, vars = new Map(), items = [];
    if (!/^[A-Z]/.test(cname)) fail('A component name must start with a capital letter.', at - cname.length);
    const declare = (n, kind, p) => { if (n === 'children') fail('`children` is a reserved name.', p); if (vars.has(n)) fail(`\`${n}\` is already defined.`, p); vars.set(n, kind); };
    let props = [];
    ws(); if (src[i] === '(') { const q = pair('(', ')'); props = q.code.split(',').map(s => s.trim()).filter(Boolean); props.forEach(n => declare(n, 'prop', q.pos)); }
    eat('{');
    // First pass collects names, so order inside a component does not matter.
    while (ws(), src[i] !== '}') {
      if (i >= src.length) fail(`Component \`${cname}\` is never closed.`, at);
      const p = i, kw = word('a Nava keyword');
      if (MEMBER.test(kw)) member(kw, p, items, declare);
      else if (kw === 'view') { if (items.some(x => x.kw === 'view')) fail('A component can have only one `view`.', p); items.push({ kw, p, tree: (eat('{'), nodesUntil()) }); }
      else if (kw === 'style') fail('Write `style { }` outside the component, in the same file.', p);
      else fail(`Unknown word \`${kw}\`. Use state, derived, load, watch, connect, fn or view.`, p);
    }
    i++;

    if (!items.some(x => x.kw === 'view')) fail(`Component \`${cname}\` has no \`view\`.`, at);
    return { cname, vars, items, props };
  }

  function generate({ vars, items }) {
    let hasChildren = false;
    const kindOf = n => vars.has(n) ? vars.get(n) : globals.get(n)?.kind;
    const owner = n => vars.has(n) ? undefined : globals.get(n)?.from;
    const space = (n, st) => !vars.has(n) && !st.some(s => s.has(n)) && spaces.get(n);
    // Names whose value comes out of another file's state: an `each` item or a `derived`.
    const borrowed = new Map();
    const foreign = (n, from, q) => fail(`\`${n}\` belongs to ${from}, and only that file can change it. Call one of its functions instead.`, q);
    const lender = reads => { for (const n of reads) { const from = owner(n) || borrowed.get(n) || (n.includes('.') && spaces.get(n.split('.')[0])?.from); if (from) return from; } };
    const reactive = n => /^(state|derived|load|prop)$/.test(kindOf(n));
    // Scope-aware rewrite: count -> count.value, unless a local name shadows it.
    function rewrite(code, pos, { locals = [], pure = '', expr = true, watched = [] } = {}) {
      const ast = js(() => {
        if (!expr) return acorn.parse(code, opts);
        const n = acorn.parseExpressionAt(code, 0, opts);
        if (/\S/.test(code.slice(n.end).replace(/^[\s)]*/, '').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''))) fail('Only one expression is allowed here.', pos + n.end);
        return n;
      }, pos);
      const edits = [], info = { reads: new Set(), writes: new Set(), syncWrites: new Set(), calls: new Set(), syncCalls: new Set() }; let isAsync = false;
      const pat = (n, s) => { if (!n) return s; const T = n.type;
        if (T === 'Identifier') s.add(n.name); else if (T === 'ObjectPattern') n.properties.forEach(q => pat(q.value || q.argument, s));
        else if (T === 'ArrayPattern') n.elements.forEach(q => pat(q, s)); else if (T === 'AssignmentPattern') pat(n.left, s); else if (T === 'RestElement') pat(n.argument, s); return s; };
      const decls = (list, s = new Set()) => { for (const n of list) {
        if (n?.type === 'VariableDeclaration') n.declarations.forEach(d => pat(d.id, s));
        else if (/^(Function|Class)Declaration$/.test(n?.type)) s.add(n.id.name); } return s; };
      const root = n => { while (n.type === 'MemberExpression') n = n.object; return n; };
      const targets = n => n.type === 'Identifier' || n.type === 'MemberExpression' ? [n] : [...(n.elements || []), ...(n.properties || []).map(q => q.value)].filter(Boolean).flatMap(targets);
      const isIndex = (n, st) => indexes.has(n) && st[0].has(n) && !st.slice(1).some(s => s.has(n));
      const seen = (n, st) => (reactive(n) && !st.some(s => s.has(n))) || isIndex(n, st);
      function write(n, st, depth) { for (const t of targets(n)) { const r = root(t); if (r.type !== 'Identifier') continue;
        const q = pos + t.start;
        if (isIndex(r.name, st)) fail(`\`${r.name}\` is the place in the list and cannot be assigned.`, q);
        if (space(r.name, st)) foreign(code.slice(t.start, t.end), space(r.name, st).from, q);
        if (borrowed.has(r.name) && !st.slice(1).some(s => s.has(r.name)) && (st[0].has(r.name) || vars.has(r.name)) && (t !== r)) foreign(r.name, borrowed.get(r.name), q);
        if (!seen(r.name, st)) continue;
        if (owner(r.name)) foreign(r.name, owner(r.name), q);
        const k = kindOf(r.name); info.writes.add(r.name); if (!depth && !isAsync) info.syncWrites.add(r.name);
        if (pure) fail(`${pure} only computes, so it cannot change \`${r.name}\`. Move this to a \`fn\`.`, q);
        if (watched.includes(r.name)) fail(`This \`watch\` changes \`${r.name}\`, the value it watches, so it would loop. You probably want \`derived\`.`, q);
        if (t === r && k !== 'state') fail(`\`${r.name}\` is a \`${k}\` and cannot be assigned. Only \`state\` can change.`, q); } }
      const plain = n => /^(Literal|TemplateLiteral|UnaryExpression|BinaryExpression|UpdateExpression)$/.test(n.type) || (n.type === 'Identifier' && /^(undefined|NaN|Infinity)$/.test(n.name));
      let chain = 0;
      function walk(n, st, depth) {
        if (!n || typeof n.type !== 'string') return;
        const T = n.type, go = (x, s = st, d = depth) => Array.isArray(x) ? x.forEach(y => walk(y, s, d)) : walk(x, s, d);
        if (T === 'Identifier') { 
          if (seen(n.name, st)) { edits.push([n.end, n.end, '.value']); if (!depth && !isAsync) info.reads.add(n.name); }
          else if (kindOf(n.name) === 'fn' && !st.some(s => s.has(n.name))) { info.calls.add(n.name); }
          return; }
        if (T === 'CallExpression' && KEEPS_GOING.test(n.callee.name || n.callee.property?.name)
          && !n.arguments.some(a => a.type === 'ObjectExpression' && a.properties.some(q => /^(once|signal)$/.test(q.key?.name)))) info.starts ??= n.callee.name || n.callee.property.name;
        if (T === 'NewExpression' && KEEPS_OPEN.test(n.callee.name)) info.starts ??= 'new ' + n.callee.name;
        if (T === 'AwaitExpression' && !depth) { go(n.argument); isAsync = true; return; }
        if (T === 'AssignmentExpression') { write(n.left, st, depth); if (n.operator === '=' && n.left.type === 'Identifier') { if (seen(n.left.name, st)) edits.push([n.left.end, n.left.end, '.value']); go(n.right); return; } }
        if (T === 'UpdateExpression') write(n.argument, st, depth);
        if (T === 'CallExpression' && n.callee.type === 'MemberExpression' && /^(push|pop|shift|unshift|splice|sort|reverse|fill)$/.test(n.callee.property.name)) write(n.callee, st, depth);
        if (T === 'CallExpression' && n.callee.name === 'reload' && n.arguments[0]?.type === 'Identifier' && kindOf(n.arguments[0].name) === 'load') { edits.push([n.start, n.end, n.arguments[0].name + '.reload()']); return; }
        // Only a direct call runs now; setInterval(tick) just hands the function over.
        if (T === 'CallExpression' && n.callee.type === 'Identifier' && !depth && !isAsync && kindOf(n.callee.name) === 'fn' && !st.some(s => s.has(n.callee.name))) info.syncCalls.add(n.callee.name);
        // a === b must also hold when one side is the wrapped version of the other.
        if (T === 'BinaryExpression' && /^[!=]==$/.test(n.operator) && !plain(n.left) && !plain(n.right)) {
          const op = code.indexOf(n.operator, n.left.end);
          edits.push([op, op + 3, ','], [n.end, n.end, ')']); go(n.left); go(n.right);
          edits.push([n.start, n.start, n.operator === '===' ? '$.same(' : '!$.same(']); return;
        }
        if (T === 'ChainExpression') { chain++; go(n.expression); chain--; return; }
        if (T === 'CallExpression' && !chain && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.object.type !== 'Super'
          && /^(includes|indexOf|lastIndexOf)$/.test(n.callee.property.name) && n.arguments.length && n.arguments[0].type !== 'SpreadElement' && !plain(n.arguments[0])) {
          const p = n.callee.property;
          edits.push([code.lastIndexOf('.', p.start), code.indexOf('(', p.end) + 1, `, "${p.name}", `]); go(n.callee.object); go(n.arguments);
          edits.push([n.start, n.start, '$.search(']); return;
        }
        if (T === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && space(n.object.name, st)) { // import * as cart
          const { kinds, from } = space(n.object.name, st), k = kinds?.[n.property.name];
          if (kinds && !k) fail(`\`${n.property.name}\` is not exported by ${from}.`, pos + n.property.start);
          if (/^(state|derived|load)$/.test(k)) { edits.push([n.end, n.end, '.value']); if (!depth && !isAsync) info.reads.add(`${n.object.name}.${n.property.name}`); }
          return;
        }
        if (T === 'MemberExpression') { go(n.object); if (n.computed) go(n.property); return; }
        if (T === 'Property' && n.shorthand) {
          const id = n.value.type === 'AssignmentPattern' ? n.value.left : n.value;
          if (seen(id.name, st)) edits.push([n.start, n.start, id.name + ': ']); go(n.value); return; }
        if (T === 'Property' || T === 'MethodDefinition' || T === 'PropertyDefinition') { if (n.computed) go(n.key); go(n.value); return; }
        if (/Function/.test(T)) { const s = new Set(n.id ? [n.id.name] : []); n.params.forEach(q => pat(q, s)); go(n.params, [...st, s], depth + 1); go(n.body, [...st, s], depth + 1); return; }
        if (T === 'LabeledStatement') return go(n.body);
        if (T === 'BreakStatement' || T === 'ContinueStatement') return;
        let s = st;
        if (T === 'BlockStatement' || T === 'Program') s = [...st, decls(n.body)];
        else if (/^For/.test(T)) s = [...st, decls([n.init || n.left])];
        else if (T === 'SwitchStatement') s = [...st, decls(n.cases.flatMap(c => c.consequent))];
        else if (T === 'CatchClause') s = [...st, pat(n.param, new Set())];
        for (const k in n) if (k !== 'type' && n[k] && typeof n[k] === 'object') go(n[k], s);
      }
      walk(ast, [new Set(locals)], 0);
      let r = code; for (const [a, b, t] of edits.sort((x, y) => y[0] - x[0])) r = r.slice(0, a) + t + r.slice(b);
      return { code: r.trim(), isAsync, info };
    }

    const E = (c, o) => { const x = rewrite(c.code, c.pos, o); if (c.kw) facts.push({ x: c, info: x.info }); else x.info.reads.forEach(n => shown.add(n)); last = x.info; return x.code; };
    const body = (c, o) => rewrite(c.code, c.pos, { ...o, expr: false });
    const obj = s => s.startsWith('{') ? `(${s})` : s;
    // Names in a view that are functions, such as `again` in `failed e, again { }`.
    const callable = new Set();
    // The i in `each {list} as item, i`. It changes when the item moves.
    const indexes = new Set();
    let last; const shown = new Set(), handled = new Set(), L = [], facts = [], fns = new Map();
    const str = (parts, locals) => parts.every(x => typeof x === 'string') ? JSON.stringify(parts.join('')) :
      '() => `' + parts.map(x => typeof x === 'string' ? x.replace(/[`\\]|\$\{/g, '\\$&') : '${' + E(x, { locals, pure: '`view`' }) + '}').join('') + '`';
    const kids = (list, ind, locals) => list.length ? `[\n${list.map(n => ind + '  ' + gen(n, ind + '  ', locals)).join(',\n')}\n${ind}]` : '[]';
    function attr([k, v], locals) {
      const key = /^[\w$]+$/.test(k) ? k : JSON.stringify(k);
      if (v.parts) return `${key}: ${str(v.parts, locals)}`;
      if (k === 'bind' || k === 'ref') { const c = E(v, { locals }); if (!/^[\w$.[\]]+$/.test(c)) fail(`\`${k}\` needs the name of a \`state\`.`, v.pos);
        rewrite(v.code + ' = 0', v.pos, { locals }); if (k === 'ref') return `ref: v => { ${c} = v; }`; return `bind: [() => ${c}, v => { ${c} = v; }]`; }
      if (k.startsWith('on')) { const t = v.code.trim();
        const m = /^([\w$]+)\.([\w$]+)$/.exec(t);
        if (locals.includes(t) && callable.has(t)) return `${key}: () => ${t}()`;
        if (kindOf(t) === 'fn' || (m && !vars.has(m[1]) && !locals.includes(m[1]) && spaces.get(m[1])?.kinds?.[m[2]] === 'fn')) return `${key}: event => ${t}(event)`;
        const b = body(v, { locals: [...locals, 'event'] }); return `${key}: ${b.isAsync ? 'async ' : ''}event => { ${b.code} }`; }
      return `${key}: () => ${obj(E(v, { locals, pure: '`view`' }))}`;
    }
    function gen(n, ind, locals) {
      const pure = '`view`';
      if (n.t === 'text') return `$.text(${str(n.parts, locals)})`;
      if (n.t === 'if') return `$.cond(() => ${obj(E(n.test, { locals, pure }))}, () => ${kids(n.yes, ind, locals)}${n.no ? `, () => ${kids(n.no, ind, locals)}` : ''})`;
      if (n.t === 'each') {
        const list = obj(E(n.list, { locals, pure })), before = borrowed.get(n.as), from = lender(last.reads);
        if (from) borrowed.set(n.as, from); else borrowed.delete(n.as);
        const outside = [n.as, n.index].map(x => [x, indexes.has(x)]); indexes.delete(n.as); if (n.index) indexes.add(n.index);
        const rows = kids(n.kids, ind, [...locals, n.as, ...(n.index ? [n.index] : [])]);
        for (const [x, was] of outside) if (x) { if (was) indexes.add(x); else indexes.delete(x); }
        if (before) borrowed.set(n.as, before); else borrowed.delete(n.as);
        return `$.each(() => ${list}, ${n.index ? `(${n.as}, ${n.index})` : n.as} => ${rows}${n.no ? `, () => ${kids(n.no, ind, locals)}` : ''})`;
      }
      if (n.t === 'try') {
        const names = [n.e, n.again].filter(Boolean), had = callable.has(n.again), yes = kids(n.yes, ind, locals);
        if (n.again) callable.add(n.again);
        const no = kids(n.no, ind, [...locals, ...names]);
        if (n.again && !had) callable.delete(n.again);
        return `$.attempt(() => ${yes}, ${n.e ? `(error${n.again ? ', ' + n.again : ''}) => { const ${n.e} = error(); return ${no}; }` : `() => ${no}`})`;
      }
      if (n.t === 'when') {
        if (!/^(load|unknown)$/.test(kindOf(n.n))) fail(`\`when\` needs the name of a \`load\`, and \`${n.n}\` is not one.`, n.p);
        for (const k of ['pending', 'failed', 'ready']) if (!n[k]) fail(`\`when ${n.n}\` is missing its \`${k}\` block.`, n.p);
        handled.add(n.n); const j = ind + '  ';
        // e is a getter call, so an error that changes stays current.
        const f = n.failed.e;
        return `$.when(${n.n}, {\n${j}pending: () => ${kids(n.pending.kids, j, locals)},\n${j}failed: ${f ? `error => { const ${f} = error(); return ${kids(n.failed.kids, j, [...locals, f])}; }` : `() => ${kids(n.failed.kids, j, locals)}`},\n${j}ready: () => ${kids(n.ready.kids, j, locals)}\n${ind}})`;
      }
      if (n.tag === 'children') { hasChildren = true; return '$.slot(children)'; }
      if (/^[A-Z]/.test(n.tag)) return `$.use(${n.tag}${n.attrs.length ? `, { ${n.attrs.map(([k, v]) => `${k}: () => ${v.parts ? '(' + str(v.parts, locals) + ')' + (v.parts.some(x => typeof x !== 'string') ? '()' : '') : obj(E(v, { locals, pure: /^\s*(?:async\s*)?(?:[\w$]+|\([^)]*\))\s*=>/.test(v.code) ? '' : pure }))}`).join(', ')} }` : n.kids.length ? ', {}' : ''}${n.kids.length ? `, () => ${kids(n.kids, ind, locals)}` : ''})`;
      if (n.tag === 'title' && !n.svg) return `$.title(${str(n.kids.flatMap(k => k.t === 'text' ? k.parts : fail('`title` can only hold text.', n.p)), locals)})`;
      if (routes && (n.tag === 'a' || n.tag === 'form')) checkLink(n);
      const own = [...n.attrs.map(a => attr(a, locals)), ...(mark ? [`"${mark}": ""`] : [])], at = own.length ? `{ ${own.join(', ')} }` : '';
      return `$.el(${JSON.stringify(n.tag)}, ${at || 'null'}${n.kids.length ? ', ' + kids(n.kids, ind, locals) : ''})`;
    }

    // a href="/abuot" is a mistake the compiler can see, because it knows the pages.
    function checkLink(n) {
      const v = n.attrs.find(([k]) => k === (n.tag === 'a' ? 'href' : 'action'))?.[1];
      if (typeof v?.parts?.[0] !== 'string' || !/^\/(?!\/)/.test(v.parts[0])) return;
      const to = v.parts.map(x => typeof x === 'string' ? x : '\0').join('').split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
      const server = n.attrs.some(([k]) => /^(target|rel|download|method)$/.test(k)) || /\.\w+$/.test(to);
      const parts = to.split('/').slice(1), fits = (a, b) => /^\[/.test(a) || a === b || (b.includes('\0') && new RegExp('^' + b.split('\0').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(a));
      const found = routes.some(r => { const own = r.split('/').slice(1), rest = own.findIndex(x => x.startsWith('[...'));
        return rest >= 0 ? parts.length > rest && own.slice(0, rest).every((x, j) => fits(x, parts[j])) : own.length === parts.length && own.every((x, j) => fits(x, parts[j])); });
      if (!found && !server) { const shown = to.replaceAll('\0', '{...}'); fail(`There is no page \`${shown}\`. The pages are the files in src/pages. If the server handles this address, add \`rel="external"\`.`, n.p); }
      if (found && base !== '/') v.parts = [base.replace(/\/$/, '') + v.parts[0], ...v.parts.slice(1)];
    }

    // Who changes whom: any cycle in this graph would update forever.
    function findLoops() {
      const fnInfo = f => fns.get(f) || (vars.has(f) ? undefined : topFns.get(f));
      const outside = topFacts.filter(({ x, info }) => ![x.n, ...(x.names || []).map(q => q.n), ...info.reads, ...info.writes].some(n => vars.has(n)));
      const reach = (info, set, calls, seen = new Set()) => {
        const all = new Set(info[set]);
        for (const f of info[calls]) if (fnInfo(f) && !seen.has(f)) { seen.add(f); reach(fnInfo(f), set, calls, seen).forEach(n => all.add(n)); }
        return all; };
      const edges = new Map();
      for (const { x, info } of [...outside, ...facts]) {
        if (x.kw === 'state') continue;
        const from = x.kw === 'watch' ? x.names.map(q => q.n) : reach(info, 'reads', 'syncCalls');
        const to = x.kw === 'watch' ? reach(info, 'writes', 'calls') : reach(info, 'syncWrites', 'syncCalls');
        if (x.n) to.add(x.n);
        for (const a of from) for (const b of to) { if (!edges.has(a)) edges.set(a, []); edges.get(a).push({ b, p: x.p }); }
      }
      const done = new Set();
      const visit = (n, path) => {
        const k = path.indexOf(n);
        if (k >= 0) fail(`Infinite loop: ${[...path.slice(k), n].map(q => q).join(' -> ')}. Turn one of them into \`derived\` or move it to a \`fn\`.`, edges.get(path.at(-1)).find(q => q.b === n).p);
        if (done.has(n)) return;
        for (const e of edges.get(n) || []) visit(e.b, [...path, n]);
        done.add(n);
      };
      for (const n of edges.keys()) visit(n, []);
    }

    const order = { fn: 0, state: 1, derived: 1, load: 2, watch: 3, connect: 3, view: 4 };
    for (const x of [...items].sort((a, b) => order[a.kw] - order[b.kw])) {
      if (x.kw === 'state') L.push(`const ${x.n} = $.state(${E(x)}${dev ? `, ${JSON.stringify(x.n)}, ${JSON.stringify(x.code.trim())}${items === top ? `, ${JSON.stringify(id)}` : ''}` : ''});`);
      if (x.kw === 'derived') { L.push(`const ${x.n} = $.derived(() => ${obj(E(x, { pure: '`derived`' }))});`); const from = lender(last.reads); if (from) borrowed.set(x.n, from); }
      if (x.kw === 'load') L.push(`const ${x.n} = $.load(() => ${obj(E(x, { pure: '`load`' }))});`);
      if (x.kw === 'fn') { const ps = js(() => [...acorn.parseExpressionAt(`(${x.a.code}) => 0`, 0, opts).params], x.a.pos), nm = [];
        (function f(n) { if (!n || typeof n !== 'object') return; if (n.type === 'Identifier') nm.push(n.name); for (const k in n) if (k !== 'right') f(n[k]); })(ps);
        const b = body(x.b, { locals: nm }); fns.set(x.n, b.info); L.push(`${b.isAsync ? 'async ' : ''}function ${x.n}(${x.a.code}) { ${b.code} }`); }
      if (x.kw === 'watch') { x.names.forEach(q => { if (!reactive(q.n) && kindOf(q.n) !== 'unknown') fail(`\`${q.n}\` is not a state, derived, load or prop.`, q.p); });
        const b = body(x.b, { watched: x.names.map(q => q.n) }); facts.push({ x, info: b.info });
        L.push(`$.watch(() => [${x.names.map(q => q.n + '.value').join(', ')}], ${b.isAsync ? 'async ' : ''}() => { ${b.code} });`); }
      if (x.kw === 'connect') {
        const t = acorn.tokenizer(x.b.code, opts), tk = []; js(() => { for (let k; (k = t.getToken()).type.label !== 'eof';) tk.push(k); }, x.b.pos);
        let d = 0, c = -1; tk.forEach((k, j) => { const l = k.type.label; if (l === 'name' && k.value === 'cleanup' && !d && tk[j + 1]?.type.label === '{') c = k.start; if (l === '{' || l === '${') d++; if (l === '}') d--; });
        if (c < 0) { // Nothing to stop, such as moving the focus. Fine, if that is true.
          const b = body(x.b), what = b.info.starts;
          if (what) fail(`\`${what}\` keeps going until it is stopped. Add \`cleanup { }\` at the end of this \`connect\` and stop it there.`, x.p);
          if (b.isAsync) fail('`connect` cannot use `await`. Use `load` to fetch data.', x.p);
          facts.push({ x, info: b.info }); L.push(`$.connect(() => { ${b.code} });`); continue;
        }
        const save = i; i = x.b.pos + c + 7; const cl = pair('{', '}'), rest = src.slice(i, x.b.pos + x.b.code.length); i = save;
        if (rest.trim()) fail('`cleanup` must be the last part of `connect`.', x.b.pos + c);
        // Compiled as one piece so cleanup sees the names declared above it.
        const b = body({ code: x.b.code.slice(0, c) + ' return () => {' + cl.code + '};', pos: x.b.pos });
        facts.push({ x, info: b.info });
        if (b.isAsync) fail('`connect` cannot use `await`. Use `load` to fetch data.', x.p);
        L.push(`$.connect(() => { ${b.code} });`); }
      if (x.kw === 'view') { const v = kids(x.tree, '  ', []);
        for (const y of items) if (y.kw === 'load' && !handled.has(y.n)) fail(`\`${y.n}\` is loaded, but \`view\` has no \`when ${y.n}\` block for its pending and failed cases.`, y.p);
        for (const n of shown) if (!vars.has(n) && kindOf(n) === 'load' && !handled.has(n)) fail(`\`${n}\` is loaded, but this \`view\` has no \`when ${n}\` block for its pending and failed cases.`, x.p);
        L.push(`return ${v};`); }
    }
    findLoops();
    return { L, facts, fns, hasChildren };
  }

  // ---------- View parser ----------
  function string() {
    const at = i++, parts = ['']; 
    while (src[i] !== '"') {
      if (i >= src.length) fail('This text is never closed.', at);
      if (src[i] === '{') { const c = pair('{', '}'); if (!c.code.trim()) fail('There is nothing between `{ }`.', c.pos); parts.push(c, ''); }
      else if (src[i] === '\\') { const c = src[i + 1]; parts[parts.length - 1] += c === 'n' ? '\n' : c; i += 2; }
      else parts[parts.length - 1] += src[i++];
    }
    i++; return parts.filter(x => x !== '');
  }
  function nodesUntil() {
    const list = [], at = i;
    while (ws(), src[i] !== '}') { if (i >= src.length) fail('This block is never closed with `}`.', at); list.push(viewNode()); }
    i++; return list;
  }

  function viewNode() {
    if (src[i] === '"') return { t: 'text', parts: string() };
    if (src[i] === ';') fail('`;` is not used inside `view`. Remove it.');
    if (src[i] === '<') fail('Nava does not use `< >`. Write it like this: `div { ... }`');
    if (src[i] === '{') fail('Put values inside text: `"{count}"`');
    const p = i, w = word('a tag or "text"');
    if (/^\s*=(?!=)/.test(src.slice(i))) fail(`Attributes go before the text: \`h1 ${w}=... "text"\``, p);
    if (w === 'if') { const test = pair('{', '}'); eat('{'); const yes = nodesUntil(); const s = i; ws();
      if (/^else\b/.test(src.slice(i))) { i += 4; ws(); const no = /^if\b/.test(src.slice(i)) ? [viewNode()] : (eat('{'), nodesUntil()); return { t: 'if', test, yes, no }; }
      i = s; return { t: 'if', test, yes }; }
    if (w === 'each') { const l = pair('{', '}'); if (word('`as`') !== 'as') fail('Write it like this: `each {list} as item { ... }`', p); const as = name('a name for each item'); ws(); let index; if (src[i] === ',') { i++; index = name('a name for the index'); if (index === as) fail('The item and its index need different names.'); } eat('{');
      const n = { t: 'each', list: l, as, index, kids: nodesUntil() }, s = i; ws();
      if (/^else\b/.test(src.slice(i))) { i += 4; eat('{'); n.no = nodesUntil(); } else i = s;
      return n; }
    if (w === 'try') { eat('{'); const r = { t: 'try', yes: nodesUntil() }; ws();
      if (!/^failed\b/.test(src.slice(i))) fail('`try { }` needs a `failed e { }` block after it.', p);
      i += 6; ws(); if (src[i] !== '{') { r.e = name('a name for the error'); ws(); if (src[i] === ',') { i++; r.again = name('a name for trying again'); } }
      eat('{'); r.no = nodesUntil(); return r; }
    if (w === 'else') fail('`else` must come right after the `}` of an `if` or an `each`.', p);
    if (w === 'when') { const n = name('the name of a `load`'), r = { t: 'when', n, p }; eat('{');
      while (ws(), src[i] !== '}') { const q = i, k = word('pending, failed or ready'); if (!/^(pending|failed|ready)$/.test(k)) fail('Only pending, failed and ready are allowed inside `when`.', q);
        ws(); const e = k === 'failed' && src[i] !== '{' ? name('a name for the error') : ''; eat('{'); r[k] = { e, kids: nodesUntil() }; }
      i++; return r; }
    if (/^[A-Z]/.test(w)) used.push({ tag: w, p });
    const n = { t: 'el', tag: w, attrs: [], kids: [], p, svg: inSvg > 0 };
    for (;;) { const s = i; ws(); const m = /^([A-Za-z][\w:-]*)=/.exec(src.slice(i)); if (!m) { i = s; break; }
      if (/^[a-z]/.test(w)) {
        if (m[1] === 'className') fail('Use `class` instead of `className`.');
        if (/^on[A-Z]/.test(m[1])) fail(`Event names are lower case: \`${m[1].toLowerCase()}\``);
      }
      i += m[0].length; if (src[i] === '"') n.attrs.push([m[1], { parts: string() }]); else if (src[i] === '{') n.attrs.push([m[1], pair('{', '}')]); else fail(`Put the value of \`${m[1]}\` between " " or { }.`); }
    inline();
    if (!VOID.test(w)) { if (src[i] === '"') n.kids.push({ t: 'text', parts: string() }); else if (src[i] === '{') { i++; if (w === 'svg') inSvg++; n.kids = nodesUntil(); if (w === 'svg') inSvg--; } }
    return n;
  }
}

export { compile, readModules, NavaError };
