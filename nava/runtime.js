// ---------- Runtime: signals ----------
let active = null, owner = null, queue = new Set(), scheduled = false;
// Inside a `try` block, this takes the errors. Elsewhere it is null.
let catcher = null, made = 0;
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
      // Oldest first: what holds others goes before what is inside it, and may remove it.
      const batch = [...queue].sort((a, b) => a.order - b.order); queue.clear();
      for (const r of batch) if (!r.dead) r.run();
    }
  } finally { scheduled = false; if (queue.size) { scheduled = true; queueMicrotask(flush); } }
}

// Tells the console and error services such as Sentry, without stopping the rest of the app.
function report(e) {
  if (typeof globalThis.reportError === 'function') globalThis.reportError(e); else setTimeout(() => { throw e; });
}
const guard = f => { try { return f(); } catch (e) { report(e); } };

// Everything created inside a scope is disposed together.
function scope(fn) {
  const o = { items: [] }, prev = owner; owner = o;
  const dispose = () => { for (const f of o.items.splice(0).reverse()) f(); };
  let value; try { value = untrack(fn); } catch (e) { dispose(); throw e; } finally { owner = prev; }
  return { value, dispose };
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
  let v, dirty = true, error;
  const n = { subs: new Set(), deps: new Set(), mark() { if (!dirty) { dirty = true; notify(n); } } };
  onDispose(() => unlink(n));
  return { get value() {
    track(n);
    if (dirty) { unlink(n); const a = active; active = n; try { v = fn(); error = null; } catch (e) { error = { e }; } finally { active = a; dirty = false; } }
    if (error) throw error.e; // Kept until something it uses changes.
    return v;
  } };
}
function effect(fn) {
  let inner = null;
  const r = { deps: new Set(), dead: false, order: made++, catcher, mark() { schedule(r); }, run(first) {
    inner?.dispose(); inner = null; unlink(r);
    const outer = catcher; catcher = r.catcher;
    try { inner = scope(() => { const a = active; active = r; try { fn(); } finally { active = a; } }); }
    catch (e) { if (first) throw e; (catcher || report)(e); } finally { catcher = outer; }
  } };
  onDispose(() => { r.dead = true; unlink(r); inner?.dispose(); });
  r.run(true);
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
    if (go) guard(() => untrack(run));
  });
}
function connect(start) { effect(() => { const stop = guard(start); if (stop) onDispose(() => guard(() => untrack(stop))); }); }
// shown is 'pending', 'failed' or 'ready:3'; the number changes when the content must be made again.
const PATIENCE = 400;
function load(fn) {
  const shown = state('pending'), data = state(), error = state(), again = state(0);
  let id = 0, round = 0, now = 'pending', refresh = false;
  const show = s => { shown.value = now = s; };
  effect(() => {
    again.value;
    const my = ++id, ready = now.startsWith('ready'), same = refresh && ready; refresh = false;
    let timer;
    // The old content stays while new data comes, so nothing flickers. If something it depends on
    // changed and the answer takes long, pending shows. reload() asks for the same again: no pending.
    if (!ready) show('pending');
    else if (!same) timer = setTimeout(() => { if (my === id) show('pending'); }, PATIENCE);
    let p; try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
    p.then(v => { if (my === id) { clearTimeout(timer); data.value = v; if (!same) round++; show('ready:' + round); } },
           e => { if (my === id) { clearTimeout(timer); error.value = e; show('failed'); } });
    onDispose(() => { clearTimeout(timer); if (my === id) id++; });
  });
  return { get value() { return data.value; }, get shown() { return shown.value; }, get error() { return error.value; },
    reload() { refresh = true; untrack(() => again.value++); } };
}

// ---------- Runtime: DOM ----------
function text(v) {
  const t = document.createTextNode('');
  if (typeof v === 'function') effect(() => { t.data = v(); }); else t.data = v;
  return t;
}
function setAttr(el, k, v) {
  if (k === 'value') el[VALUE] = v;
  if (k === 'value' || k === 'checked' || k === 'disabled') { if (el[k] !== v) el[k] = v; }
  else if (v === false || v == null) el.removeAttribute(k);
  else el.setAttribute(k, v === true ? '' : v);
}
const SVG = /^(svg|path|circle|ellipse|rect|line|polyline|polygon|g|defs|text|tspan|linearGradient|radialGradient|stop|clipPath|mask|use|symbol)$/;
function el(tag, attrs, kids = []) {
  const e = SVG.test(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  e.append(...kids);
  let bound;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'ref') { v(e); onDispose(() => v(null)); }
    else if (k === 'bind') bound = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (typeof v === 'function') effect(() => setAttr(e, k, v())); else setAttr(e, k, v);
  }
  if (bound) bind(e, ...bound); // Last, when type, value and the options are known.
  return e;
}

// What a radio button, checkbox or option stands for: value={2} gives the number, not "2".
const VALUE = Symbol('value');
const valueOf = e => (VALUE in e ? e[VALUE] : e.value);

function bind(e, get, set) {
  const on = (event, f) => e.addEventListener(event, f);
  if (e.type === 'radio') {
    effect(() => { e.checked = same(get(), valueOf(e)); });
    on('change', () => { if (e.checked) set(valueOf(e)); });
  } else if (e.type === 'checkbox') {
    // With a list, the box adds and removes its value. Otherwise it is true or false.
    const at = () => get().findIndex(x => same(x, valueOf(e)));
    effect(() => { e.checked = Array.isArray(get()) ? at() >= 0 : !!get(); });
    on('change', () => {
      if (!Array.isArray(get())) return set(e.checked);
      const rest = get().filter(x => !same(x, valueOf(e)));
      set(e.checked ? [...rest, valueOf(e)] : rest);
    });
  } else if (e.tagName === 'SELECT') {
    const show = () => {
      const v = get(), chosen = o => (e.multiple ? (v || []).some(x => same(x, valueOf(o))) : same(v ?? '', valueOf(o)));
      let found = false;
      for (const o of e.options) { const yes = chosen(o) && (e.multiple || !found); if (o.selected !== yes) o.selected = yes; found ||= yes; }
      if (!found && !e.multiple) e.selectedIndex = -1;
    };
    effect(show);
    // Options that arrive later must show the choice too.
    const Observer = globalThis.MutationObserver;
    if (Observer) { const o = new Observer(show); o.observe(e, { childList: true, subtree: true }); onDispose(() => o.disconnect()); }
    on('change', () => { const list = [...e.selectedOptions].map(valueOf); set(e.multiple ? list : list[0]); });
  } else if (/^(number|range)$/.test(e.type)) {
    // An empty box is null. Half a number, such as "-", waits for the rest.
    effect(() => { const v = get(); if (v == null || Number.isNaN(v)) { if (!e.validity?.badInput) e.value = ''; } else if (e.valueAsNumber !== v) e.value = v; });
    on('input', () => { if (!e.validity?.badInput) set(e.value === '' ? null : e.valueAsNumber); });
  } else {
    effect(() => { const v = String(get() ?? ''); if (e.value !== v) e.value = v; });
    on('input', () => set(e.value));
  }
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
// Only where the code runs without the Vite plugin.
function css(mark, text) {
  let e = document.querySelector(`style[data-nava="${mark}"]`);
  if (!e) { e = document.createElement('style'); e.setAttribute('data-nava', mark); document.head.append(e); }
  e.textContent = text;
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
const when = (l, parts) => block(() => l.shown, s => parts[s.split(':')[0]](() => l.error));
// try { } failed e { }: whatever crashes inside, now or later, shows the second block instead.
function attempt(render, failed) {
  const bad = state(null), again = () => { bad.value = null; };
  return block(() => bad.value, b => {
    if (b) return failed(() => b.e, again);
    const outer = catcher; let done = false;
    catcher = e => { if (done) return; done = true; console.error(e); bad.value = { e }; };
    try { return render(); } catch (e) { catcher(e); return []; } finally { catcher = outer; }
  });
}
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
function each(list, render, otherwise) {
  const f = document.createDocumentFragment(), end = document.createComment(''); f.append(end);
  let rows = new Map();
  const empty = state(false);
  effect(() => {
    const next = new Map(), count = new Map();
    for (const item of [...(list() || [])]) {
      const c = count.get(item) || 0; count.set(item, c + 1);
      const key = c || typeof item !== 'object' ? typeof item + ':' + String(item) + ':' + c : item;
      let row = rows.get(key);
      if (!row) {
        const hold = owner, place = state(next.size); owner = null;
        try { row = scope(() => [document.createComment(''), ...render(item, place).flatMap(n => n.nodeType === 11 ? [...n.childNodes] : [n]), document.createComment('')]); }
        finally { owner = hold; }
        row.a = row.value[0]; row.b = row.value.at(-1); row.fresh = true; row.place = place;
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
      r.at = j; r.place.value = j; at = r.a;
    }
    rows = next; empty.value = !next.size;
  });
  if (otherwise) f.append(cond(() => empty.value, otherwise));
  onDispose(() => { for (const r of rows.values()) r.dispose(); });
  return f;
}
const none = { value: undefined }; // a prop that was not passed
function run(Comp, props, children) {
  if (children && Comp.length < 2) throw new Error(`${Comp.name} was given content, but its view has no \`children\`.`);
  return Comp(props, children);
}
const slot = children => { const f = document.createDocumentFragment(); if (children) f.append(...children()); return f; };
// A component that crashes while it is made is left out, and the rest of the app goes on.
function use(Comp, props = {}, children) {
  const f = document.createDocumentFragment();
  const make = () => run(Comp, Object.fromEntries(Object.entries(props).map(([k, v]) => [k, derived(v)])), children);
  if (catcher) { f.append(...make()); return f; }
  try { const s = scope(make); onDispose(s.dispose); f.append(...s.value); }
  catch (e) { report(e); if (hots.size) f.append(crashed(Comp, e)); }
  return f;
}
// Development only: a box where the component should have been.
function crashed(Comp, e) {
  const box = document.createElement('div');
  box.setAttribute('style', 'margin:8px 0;padding:10px 14px;border:2px solid #d11d3f;border-radius:8px;background:#fff1f3;color:#7a0f24;font:14px/1.5 system-ui,sans-serif');
  box.textContent = `${Comp.label?.() || Comp.name} crashed: ${e?.message ?? e}`;
  return box;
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
  h.wrapper.label = () => h.comp.name;
  hots.set(id, h);
  return h.wrapper;
}

export { state, derived, effect, watch, connect, load, text, el, when, attempt, cond, each, use, block, title, css, slot, none, same, search, mount, hot, fresh, sealed };
