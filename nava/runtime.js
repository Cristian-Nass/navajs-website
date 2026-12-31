// ---------- Runtime: signals ----------
let active = null, owner = null, queue = new Set(), scheduled = false;
const RAW = Symbol('raw');

const track = n => { if (active) { n.subs.add(active); active.deps.add(n); } };
const notify = n => { for (const s of [...n.subs]) s.mark(); };
const untrack = fn => { const a = active; active = null; try { return fn(); } finally { active = a; } };
const unlink = r => { for (const d of r.deps) d.subs.delete(r); r.deps.clear(); };

function schedule(r) {
  queue.add(r);
  if (!scheduled) { scheduled = true; queueMicrotask(flush); }
}
function flush() {
  let n = 0;
  try {
    while (queue.size) {
      if (++n > 100) { queue.clear(); throw new Error('Infinite loop stopped: these updates keep triggering each other.'); }
      const batch = [...queue]; queue.clear();
      for (const r of batch) if (!r.dead) r.run();
    }
  } finally { scheduled = false; if (queue.size) { scheduled = true; queueMicrotask(flush); } }
}

// Everything created inside a scope is disposed together.
function scope(fn) {
  const o = { items: [] }, prev = owner; owner = o;
  let value; try { value = untrack(fn); } finally { owner = prev; }
  return { value, dispose() { for (const f of o.items.splice(0).reverse()) f(); } };
}
const onDispose = f => { if (owner) owner.items.push(f); };

// Arrays and plain objects stay mutable: list.push(x) just works.
// Each property has its own node, so todo.done never wakes text that shows todo.title.
const proxies = new WeakMap(), nodes = new WeakMap(), KEYS = Symbol('keys');
function trackKey(t, k) {
  if (!active) return;
  let m = nodes.get(t); if (!m) nodes.set(t, m = new Map());
  let n = m.get(k); if (!n) m.set(k, n = { subs: new Set() });
  track(n);
}
const notifyKey = (t, k) => { const n = nodes.get(t)?.get(k); if (n) notify(n); };
const raw = v => (v && typeof v === 'object' && v[RAW]) || v;
function wrap(v) {
  if (!v || typeof v !== 'object' || v[RAW]) return v;
  const p = Object.getPrototypeOf(v);
  if (!Array.isArray(v) && p !== Object.prototype && p !== null) return v;
  if (!proxies.has(v)) proxies.set(v, new Proxy(v, {
    get(t, k, r) {
      if (k === RAW) return t;
      const x = Reflect.get(t, k, r);
      if (typeof k === 'symbol' || (typeof x === 'function' && !Object.hasOwn(t, k))) return x;
      trackKey(t, k); return wrap(x);
    },
    set(t, k, x) {
      x = raw(x); const had = Object.hasOwn(t, k), old = t[k], len = Array.isArray(t) ? t.length : -1;
      t[k] = x;
      if (!had) notifyKey(t, KEYS);
      if (!had || !Object.is(old, x)) notifyKey(t, k);
      if (len >= 0 && t.length !== len) {
        if (k !== 'length') notifyKey(t, 'length');
        else { for (let j = t.length; j < len; j++) notifyKey(t, String(j)); notifyKey(t, KEYS); }
      }
      return true;
    },
    deleteProperty(t, k) { if (Object.hasOwn(t, k)) { delete t[k]; notifyKey(t, k); notifyKey(t, KEYS); } return true; },
    ownKeys(t) { trackKey(t, KEYS); return Reflect.ownKeys(t); },
    has(t, k) { trackKey(t, k); return k in t; }
  }));
  return proxies.get(v);
}

// name and source are only passed in development, to keep values when a file is saved.
// An object kept in state is wrapped; these compare the objects themselves.
const same = (a, b) => raw(a) === raw(b);
const search = (list, method, item, ...rest) => Array.isArray(list)
  ? Array.from(list, raw)[method](raw(item), ...rest) : list[method](item, ...rest);
function state(v, name, source, id) {
  const n = { subs: new Set() }; v = raw(v);
  if (id) { // written outside a component
    const old = kept.get(id + ':' + name);
    if (old && old.source === source) v = old.read();
    kept.set(id + ':' + name, { source, read: () => v });
  } else if (name && instance) {
    const old = instance.old.get(name);
    if (old && old.source === source) v = old.read();
    instance.now.set(name, { source, read: () => v });
  }
  return {
    get value() { track(n); return wrap(v); },
    set value(x) { x = raw(x); if (!Object.is(x, v)) { v = x; notify(n); } }
  };
}
function derived(fn) {
  let v, dirty = true;
  const n = { subs: new Set(), deps: new Set(), mark() { if (!dirty) { dirty = true; notify(n); } } };
  onDispose(() => unlink(n));
  return { get value() {
    track(n);
    if (dirty) { unlink(n); const a = active; active = n; try { v = fn(); dirty = false; } finally { active = a; } }
    return v;
  } };
}
function effect(fn) {
  let inner = null;
  const r = { deps: new Set(), dead: false, mark() { schedule(r); }, run() {
    inner?.dispose(); unlink(r);
    inner = scope(() => { const a = active; active = r; try { fn(); } finally { active = a; } });
  } };
  onDispose(() => { r.dead = true; unlink(r); inner?.dispose(); });
  r.run();
}

// ---------- Runtime: one job per word ----------
const deep = (v, seen = new Set()) => {
  if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); for (const k of Object.keys(v)) deep(v[k], seen); }
};
function watch(read, run) {
  let first = true, old;
  effect(() => {
    const now = read(); now.forEach(v => deep(v));
    const same = !first && now.every((v, i) => Object.is(v, old[i]) && (typeof v !== 'object' || v === null));
    const go = !first && !same; first = false; old = now;
    if (go) untrack(run);
  });
}
function connect(start) { effect(() => { const stop = start(); if (stop) onDispose(() => untrack(stop)); }); }
function load(fn) {
  const status = state('pending'), data = state(), error = state(), again = state(0);
  let id = 0;
  effect(() => {
    again.value; const my = ++id; status.value = 'pending';
    let p; try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
    p.then(v => { if (my === id) { data.value = v; status.value = 'ready'; } },
           e => { if (my === id) { error.value = e; status.value = 'failed'; } });
    onDispose(() => { if (my === id) id++; });
  });
  return { get value() { return data.value; }, get status() { return status.value; }, get error() { return error.value; },
    reload() { untrack(() => again.value++); } };
}

// ---------- Runtime: DOM ----------
function text(v) {
  const t = document.createTextNode('');
  if (typeof v === 'function') effect(() => { t.data = v(); }); else t.data = v;
  return t;
}
function setAttr(el, k, v) {
  if (k === 'value' || k === 'checked' || k === 'disabled') { if (el[k] !== v) el[k] = v; }
  else if (v === false || v == null) el.removeAttribute(k);
  else el.setAttribute(k, v === true ? '' : v);
}
const SVG = /^(svg|path|circle|ellipse|rect|line|polyline|polygon|g|defs|text|tspan|linearGradient|radialGradient|stop|clipPath|mask|use|symbol)$/;
function el(tag, attrs, kids = []) {
  const e = SVG.test(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  e.append(...kids);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'ref') { v(e); onDispose(() => v(null)); }
    else if (k === 'bind') {
      const prop = e.type === 'checkbox' ? 'checked' : 'value';
      effect(() => setAttr(e, prop, v[0]() ?? ''));
      e.addEventListener(tag === 'select' || prop === 'checked' ? 'change' : 'input', () =>
        v[1](/^(number|range)$/.test(e.type) ? e.valueAsNumber : e[prop]));
    } else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (typeof v === 'function') effect(() => setAttr(e, k, v())); else setAttr(e, k, v);
  }
  return e;
}
const range = (a, b) => { const out = [a]; while (a !== b) out.push(a = a.nextSibling); return out; };
function block(pick, render) {
  const f = document.createDocumentFragment(), a = document.createComment(''), b = document.createComment('');
  f.append(a, b); let key = {}, cur = null;
  effect(() => {
    const k = pick(); if (k === key) return; key = k;
    const old = cur; cur = null; range(a, b).slice(1, -1).forEach(n => n.remove()); old?.dispose();
    const hold = owner; owner = null;
    try { cur = scope(() => render(k)); } finally { owner = hold; }
    b.before(...cur.value);
  });
  onDispose(() => cur?.dispose());
  return f;
}
// title "About": the name of the page in the browser tab. The last one on the page counts.
const titles = [];
let firstTitle;
function title(v) {
  firstTitle ??= document.title;
  const mine = { text: '' }, show = () => { document.title = titles.length ? titles.at(-1).text : firstTitle; };
  titles.push(mine);
  effect(() => { mine.text = typeof v === 'function' ? v() : v; show(); });
  onDispose(() => { titles.splice(titles.indexOf(mine), 1); show(); });
  return document.createComment('');
}
const when = (l, parts) => block(() => l.status, s => parts[s](() => l.error));
const cond = (test, yes, no) => block(() => !!test(), v => v ? yes() : no ? no() : []);
function stay(old) {
  const tails = [], prev = [];
  old.forEach((v, j) => {
    if (v < 0) return;
    let lo = 0, hi = tails.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (old[tails[m]] < v) lo = m + 1; else hi = m; }
    prev[j] = lo ? tails[lo - 1] : -1; tails[lo] = j;
  });
  const s = new Set(); for (let j = tails.length ? tails.at(-1) : -1; j >= 0; j = prev[j]) s.add(j);
  return s;
}
function each(list, render) {
  const f = document.createDocumentFragment(), end = document.createComment(''); f.append(end);
  let rows = new Map();
  effect(() => {
    const next = new Map(), count = new Map();
    for (const item of [...(list() || [])]) {
      const c = count.get(item) || 0; count.set(item, c + 1);
      const key = c || typeof item !== 'object' ? typeof item + ':' + String(item) + ':' + c : item;
      let row = rows.get(key);
      if (!row) {
        const hold = owner; owner = null;
        try { row = scope(() => [document.createComment(''), ...render(item).flatMap(n => n.nodeType === 11 ? [...n.childNodes] : [n]), document.createComment('')]); }
        finally { owner = hold; }
        row.a = row.value[0]; row.b = row.value.at(-1); row.fresh = true;
      }
      next.set(key, row);
    }
    for (const [k, r] of rows) if (next.get(k) !== r) { range(r.a, r.b).forEach(n => n.remove()); r.dispose(); }
    // Rows on the longest run that kept its order stay put; only the others move.
    const order = [...next.values()], keep = stay(order.map(r => r.fresh ? -1 : r.at));
    let at = end;
    for (let j = order.length - 1; j >= 0; j--) {
      const r = order[j];
      if (r.fresh) { at.before(...r.value); r.fresh = false; }
      else if (!keep.has(j)) at.before(...range(r.a, r.b));
      r.at = j; at = r.a;
    }
    rows = next;
  });
  onDispose(() => { for (const r of rows.values()) r.dispose(); });
  return f;
}
const none = { value: undefined }; // a prop that was not passed
function run(Comp, props, children) {
  if (children && Comp.length < 2) throw new Error(`${Comp.name} was given content, but its view has no \`children\`.`);
  return Comp(props, children);
}
const slot = children => { const f = document.createDocumentFragment(); if (children) f.append(...children()); return f; };
function use(Comp, props = {}, children) {
  const f = document.createDocumentFragment();
  f.append(...run(Comp, Object.fromEntries(Object.entries(props).map(([k, v]) => [k, derived(v)])), children));
  return f;
}
function mount(Comp, target) {
  const s = scope(() => Comp({})); target.replaceChildren(...s.value);
  return () => { s.dispose(); target.replaceChildren(); };
}
// Development only: swaps a component's code in place after a save.
let instance = null, broken = false;
const kept = new Map(), modules = new Map();
// Around the code outside components: a saved file first stops what its older version started.
function fresh(id) {
  for (const f of (modules.get(id)?.items.splice(0) || []).reverse()) f();
  modules.set(id, owner = { items: [] });
}
function sealed() { owner = null; }
const hots = new Map();
function hot(id, Comp) {
  const known = hots.get(id);
  // After a crash there may be nothing left on the page to swap, so start over.
  if (known && broken) { location.reload(); return known.wrapper; }
  if (known) { known.comp = Comp; known.version.value++; return known.wrapper; }
  const h = { comp: Comp, version: state(0) };
  h.wrapper = (props, children) => {
    let kept = new Map();
    return [block(() => h.version.value, () => {
      const outer = instance, mine = { old: kept, now: new Map() }; instance = mine;
      try { const out = run(h.comp, props, children); kept = mine.now; return out; } catch (e) { broken = true; throw e; } finally { instance = outer; }
    })];
  };
  hots.set(id, h);
  return h.wrapper;
}

export { state, derived, effect, watch, connect, load, text, el, when, cond, each, use, block, title, slot, none, same, search, mount, hot, fresh, sealed };
