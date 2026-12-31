import * as acorn from 'acorn';

// ---------- Compiler ----------
class NavaError extends Error { constructor(m, pos) { super(m); this.pos = pos; } }
const VOID = /^(area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

function compile(src, { dev = false, loose = false } = {}) {
  let i = 0;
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
  for (let m; ws(), m = /^import\s*(?:([\w$*\s{},]+?)\s*from\s*)?(["'])[^"'\n]+\2;?/.exec(src.slice(i));) {
    const at = i; i += m[0].length; imports.push(m[0].replace(/;?$/, ';'));
    js(() => acorn.parse(m[0], { ...opts, sourceType: 'module' }), at).body[0].specifiers.forEach(q => known.add(q.local.name));
  }
  ws(); if (i >= src.length) fail('Start with `component Name { ... }`.');
  let last;
  while (ws(), i < src.length) { const p = i; let w = word('`component`');
    const isExport = w === 'export'; if (isExport) w = word('`component`');
    if (w !== 'component') fail('Only `import` (at the top) and `component` are allowed outside a component.', p); last = component(); starts.push(p); if (isExport) exported.push(last); names.push(last); known.add(last); }
  for (const q of used) if (!known.has(q.tag)) fail(`Component \`${q.tag}\` was not found. Define it in this file or \`import\` it.`, q.p);
  if (!exported.length) {
    if (names.length > 1 && !loose) fail('This file has several components. Write \`export\` before the one other files should get.'.replace(/\\/g, ''), starts.at(-1));
    exported.push(last);
  }
  return { code: out.join('\n\n'), main: exported.length === 1 ? exported[0] : null, names, exported, imports };

  function component() {
    const cname = name('a component name'), at = i, vars = new Map(), items = [];
    if (!/^[A-Z]/.test(cname)) fail('A component name must start with a capital letter.', at - cname.length);
    let hasChildren = false;
    const declare = (n, kind, p) => { if (n === 'children') fail('`children` is a reserved name.', p); if (vars.has(n)) fail(`\`${n}\` is already defined.`, p); vars.set(n, kind); };
    let props = [];
    ws(); if (src[i] === '(') { const q = pair('(', ')'); props = q.code.split(',').map(s => s.trim()).filter(Boolean); props.forEach(n => declare(n, 'prop', q.pos)); }
    eat('{');
    // First pass collects names, so order inside a component does not matter.
    while (ws(), src[i] !== '}') {
      if (i >= src.length) fail(`Component \`${cname}\` is never closed.`, at);
      const p = i, kw = word('a Nava keyword');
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
      } else if (kw === 'connect') items.push({ kw, p, b: pair('{', '}') });
      else if (kw === 'view') { if (items.some(x => x.kw === 'view')) fail('A component can have only one `view`.', p); items.push({ kw, p, tree: (eat('{'), nodesUntil()) }); }
      else fail(`Unknown word \`${kw}\`. Use state, derived, load, watch, connect, fn or view.`, p);
    }
    i++;

    const reactive = n => vars.has(n) && vars.get(n) !== 'fn';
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
      const seen = (n, st) => reactive(n) && !st.some(s => s.has(n));
      function write(n, st, depth) { for (const t of targets(n)) { const r = root(t); if (r.type !== 'Identifier' || !seen(r.name, st)) continue;
        const k = vars.get(r.name), q = pos + t.start; info.writes.add(r.name); if (!depth && !isAsync) info.syncWrites.add(r.name);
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
          else if (vars.get(n.name) === 'fn' && !st.some(s => s.has(n.name))) { info.calls.add(n.name); }
          return; }
        if (T === 'AwaitExpression' && !depth) { go(n.argument); isAsync = true; return; }
        if (T === 'AssignmentExpression') { write(n.left, st, depth); if (n.operator === '=' && n.left.type === 'Identifier') { if (seen(n.left.name, st)) edits.push([n.left.end, n.left.end, '.value']); go(n.right); return; } }
        if (T === 'UpdateExpression') write(n.argument, st, depth);
        if (T === 'CallExpression' && n.callee.type === 'MemberExpression' && /^(push|pop|shift|unshift|splice|sort|reverse|fill)$/.test(n.callee.property.name)) write(n.callee, st, depth);
        if (T === 'CallExpression' && n.callee.name === 'reload' && n.arguments[0]?.type === 'Identifier' && vars.get(n.arguments[0].name) === 'load') { edits.push([n.start, n.end, n.arguments[0].name + '.reload()']); return; }
        // Only a direct call runs now; setInterval(tick) just hands the function over.
        if (T === 'CallExpression' && n.callee.type === 'Identifier' && !depth && !isAsync && vars.get(n.callee.name) === 'fn' && !st.some(s => s.has(n.callee.name))) info.syncCalls.add(n.callee.name);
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

    const E = (c, o) => { const x = rewrite(c.code, c.pos, o); if (c.kw) facts.push({ x: c, info: x.info }); return x.code; };
    const body = (c, o) => rewrite(c.code, c.pos, { ...o, expr: false });
    const obj = s => s.startsWith('{') ? `(${s})` : s;
    const handled = new Set(), L = [], facts = [], fns = new Map();
    const str = (parts, locals) => parts.every(x => typeof x === 'string') ? JSON.stringify(parts.join('')) :
      '() => `' + parts.map(x => typeof x === 'string' ? x.replace(/[`\\]|\$\{/g, '\\$&') : '${' + E(x, { locals, pure: '`view`' }) + '}').join('') + '`';
    const kids = (list, ind, locals) => list.length ? `[\n${list.map(n => ind + '  ' + gen(n, ind + '  ', locals)).join(',\n')}\n${ind}]` : '[]';
    function attr([k, v], locals) {
      const key = /^[\w$]+$/.test(k) ? k : JSON.stringify(k);
      if (v.parts) return `${key}: ${str(v.parts, locals)}`;
      if (k === 'bind' || k === 'ref') { const c = E(v, { locals }); if (!/^[\w$.[\]]+$/.test(c)) fail(`\`${k}\` needs the name of a \`state\`.`, v.pos);
        rewrite(v.code + ' = 0', v.pos, { locals }); if (k === 'ref') return `ref: v => { ${c} = v; }`; return `bind: [() => ${c}, v => { ${c} = v; }]`; }
      if (k.startsWith('on')) { const t = v.code.trim();
        if (vars.get(t) === 'fn') return `${key}: event => ${t}(event)`;
        const b = body(v, { locals: [...locals, 'event'] }); return `${key}: ${b.isAsync ? 'async ' : ''}event => { ${b.code} }`; }
      return `${key}: () => ${obj(E(v, { locals, pure: '`view`' }))}`;
    }
    function gen(n, ind, locals) {
      const pure = '`view`';
      if (n.t === 'text') return `$.text(${str(n.parts, locals)})`;
      if (n.t === 'if') return `$.cond(() => ${obj(E(n.test, { locals, pure }))}, () => ${kids(n.yes, ind, locals)}${n.no ? `, () => ${kids(n.no, ind, locals)}` : ''})`;
      if (n.t === 'each') return `$.each(() => ${obj(E(n.list, { locals, pure }))}, ${n.as} => ${kids(n.kids, ind, [...locals, n.as])})`;
      if (n.t === 'when') {
        if (vars.get(n.n) !== 'load') fail(`\`when\` needs the name of a \`load\`, and \`${n.n}\` is not one.`, n.p);
        for (const k of ['pending', 'failed', 'ready']) if (!n[k]) fail(`\`when ${n.n}\` is missing its \`${k}\` block.`, n.p);
        handled.add(n.n); const j = ind + '  ';
        // e is a getter call, so an error that changes stays current.
        const f = n.failed.e;
        return `$.when(${n.n}, {\n${j}pending: () => ${kids(n.pending.kids, j, locals)},\n${j}failed: ${f ? `error => { const ${f} = error(); return ${kids(n.failed.kids, j, [...locals, f])}; }` : `() => ${kids(n.failed.kids, j, locals)}`},\n${j}ready: () => ${kids(n.ready.kids, j, locals)}\n${ind}})`;
      }
      if (n.tag === 'children') { hasChildren = true; return '$.slot(children)'; }
      if (/^[A-Z]/.test(n.tag)) return `$.use(${n.tag}${n.attrs.length ? `, { ${n.attrs.map(([k, v]) => `${k}: () => ${v.parts ? '(' + str(v.parts, locals) + ')' + (v.parts.some(x => typeof x !== 'string') ? '()' : '') : obj(E(v, { locals, pure: /^\s*(?:async\s*)?(?:[\w$]+|\([^)]*\))\s*=>/.test(v.code) ? '' : pure }))}`).join(', ')} }` : n.kids.length ? ', {}' : ''}${n.kids.length ? `, () => ${kids(n.kids, ind, locals)}` : ''})`;
      const at = n.attrs.length ? `{ ${n.attrs.map(a => attr(a, locals)).join(', ')} }` : '';
      return `$.el(${JSON.stringify(n.tag)}, ${at || 'null'}${n.kids.length ? ', ' + kids(n.kids, ind, locals) : ''})`;
    }

    // Who changes whom: any cycle in this graph would update forever.
    function findLoops() {
      const reach = (info, set, calls, seen = new Set()) => {
        const all = new Set(info[set]);
        for (const f of info[calls]) if (fns.has(f) && !seen.has(f)) { seen.add(f); reach(fns.get(f), set, calls, seen).forEach(n => all.add(n)); }
        return all; };
      const edges = new Map();
      for (const { x, info } of facts) {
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

    const view = items.find(x => x.kw === 'view'); if (!view) fail(`Component \`${cname}\` has no \`view\`.`, at);
    const order = { fn: 0, state: 1, derived: 1, load: 2, watch: 3, connect: 3, view: 4 };
    for (const x of [...items].sort((a, b) => order[a.kw] - order[b.kw])) {
      if (x.kw === 'state') L.push(`const ${x.n} = $.state(${E(x)}${dev ? `, ${JSON.stringify(x.n)}, ${JSON.stringify(x.code.trim())}` : ''});`);
      if (x.kw === 'derived') L.push(`const ${x.n} = $.derived(() => ${obj(E(x, { pure: '`derived`' }))});`);
      if (x.kw === 'load') L.push(`const ${x.n} = $.load(() => ${obj(E(x, { pure: '`load`' }))});`);
      if (x.kw === 'fn') { const ps = js(() => [...acorn.parseExpressionAt(`(${x.a.code}) => 0`, 0, opts).params], x.a.pos), nm = [];
        (function f(n) { if (!n || typeof n !== 'object') return; if (n.type === 'Identifier') nm.push(n.name); for (const k in n) if (k !== 'right') f(n[k]); })(ps);
        const b = body(x.b, { locals: nm }); fns.set(x.n, b.info); L.push(`${b.isAsync ? 'async ' : ''}function ${x.n}(${x.a.code}) { ${b.code} }`); }
      if (x.kw === 'watch') { x.names.forEach(q => { if (!reactive(q.n)) fail(`\`${q.n}\` is not a state, derived, load or prop.`, q.p); });
        const b = body(x.b, { watched: x.names.map(q => q.n) }); facts.push({ x, info: b.info });
        L.push(`$.watch(() => [${x.names.map(q => q.n + '.value').join(', ')}], ${b.isAsync ? 'async ' : ''}() => { ${b.code} });`); }
      if (x.kw === 'connect') {
        const t = acorn.tokenizer(x.b.code, opts), tk = []; js(() => { for (let k; (k = t.getToken()).type.label !== 'eof';) tk.push(k); }, x.b.pos);
        let d = 0, c = -1; tk.forEach((k, j) => { const l = k.type.label; if (l === 'name' && k.value === 'cleanup' && !d && tk[j + 1]?.type.label === '{') c = k.start; if (l === '{' || l === '${') d++; if (l === '}') d--; });
        if (c < 0) fail('`connect` needs a `cleanup { }`: whatever connects must also disconnect.', x.p);
        const save = i; i = x.b.pos + c + 7; const cl = pair('{', '}'), rest = src.slice(i, x.b.pos + x.b.code.length); i = save;
        if (rest.trim()) fail('`cleanup` must be the last part of `connect`.', x.b.pos + c);
        // Compiled as one piece so cleanup sees the names declared above it.
        const b = body({ code: x.b.code.slice(0, c) + ' return () => {' + cl.code + '};', pos: x.b.pos });
        facts.push({ x, info: b.info });
        if (b.isAsync) fail('`connect` cannot use `await`. Use `load` to fetch data.', x.p);
        L.push(`$.connect(() => { ${b.code} });`); }
      if (x.kw === 'view') { const v = kids(x.tree, '  ', []);
        for (const y of items) if (y.kw === 'load' && !handled.has(y.n)) fail(`\`${y.n}\` is loaded, but \`view\` has no \`when ${y.n}\` block for its pending and failed cases.`, y.p);
        L.push(`return ${v};`); }
    }
    findLoops();
    out.push(`function ${cname}(${props.length ? `{ ${props.map(n => n + ' = $.none').join(', ')} }` : hasChildren ? 'props' : ''}${hasChildren ? ', children' : ''}) {\n  ${L.join('\n  ')}\n}`);
    return cname;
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
    if (w === 'each') { const l = pair('{', '}'); if (word('`as`') !== 'as') fail('Write it like this: `each {list} as item { ... }`', p); const as = name('a name for each item'); eat('{'); return { t: 'each', list: l, as, kids: nodesUntil() }; }
    if (w === 'when') { const n = name('the name of a `load`'), r = { t: 'when', n, p }; eat('{');
      while (ws(), src[i] !== '}') { const q = i, k = word('pending, failed or ready'); if (!/^(pending|failed|ready)$/.test(k)) fail('Only pending, failed and ready are allowed inside `when`.', q);
        ws(); const e = k === 'failed' && src[i] !== '{' ? name('a name for the error') : ''; eat('{'); r[k] = { e, kids: nodesUntil() }; }
      i++; return r; }
    if (/^[A-Z]/.test(w)) used.push({ tag: w, p });
    const n = { t: 'el', tag: w, attrs: [], kids: [] };
    for (;;) { const s = i; ws(); const m = /^([A-Za-z][\w:-]*)=/.exec(src.slice(i)); if (!m) { i = s; break; }
      if (/^[a-z]/.test(w)) {
        if (m[1] === 'className') fail('Use `class` instead of `className`.');
        if (/^on[A-Z]/.test(m[1])) fail(`Event names are lower case: \`${m[1].toLowerCase()}\``);
      }
      i += m[0].length; if (src[i] === '"') n.attrs.push([m[1], { parts: string() }]); else if (src[i] === '{') n.attrs.push([m[1], pair('{', '}')]); else fail(`Put the value of \`${m[1]}\` between " " or { }.`); }
    inline();
    if (!VOID.test(w)) { if (src[i] === '"') n.kids.push({ t: 'text', parts: string() }); else if (src[i] === '{') { i++; n.kids = nodesUntil(); } }
    return n;
  }
}

export { compile, NavaError };
