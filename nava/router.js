// Shows the pages in src/pages. The browser's Navigation API does the hard parts: it reports every
// link, form and Back button, keeps scroll positions and moves the focus. In a browser without it,
// links load the page the normal way, and everything still works.
import { block, connect, state, use } from 'navajs';
import { missing, pages } from 'virtual:nava-pages';

const root = import.meta.env.BASE_URL.replace(/\/$/, '');
const strip = pathname => {
  if (root && pathname !== root && !pathname.startsWith(root + '/')) return null;
  return pathname.slice(root.length).replace(/\/+$/, '') || '/';
};

const routes = pages.map(p => ({ ...p, parts: p.route.split('/').slice(1) }));
const names = [...new Set(pages.flatMap(p => [...p.route.matchAll(/\[(?:\.\.\.)?(.*?)\]/g)].map(m => m[1])))];

function match(pathname) {
  const at = strip(pathname);
  if (at == null) return null;
  const parts = at.split('/').slice(1);
  next: for (const page of routes) {
    const params = {};
    for (let i = 0; i < page.parts.length; i++) {
      const part = page.parts[i], rest = /^\[\.\.\.(.*)\]$/.exec(part);
      if (rest) { if (i >= parts.length) continue next; params[rest[1]] = decode(parts.slice(i).join('/')); return { page, params }; }
      if (i >= parts.length) continue next;
      const one = /^\[(.*)\]$/.exec(part);
      if (one && parts[i]) params[one[1]] = decode(parts[i]); else if (part !== decode(parts[i])) continue next;
    }
    if (parts.length === page.parts.length) return { page, params };
  }
  return null;
}
const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };

// ---------- What an app can read ----------
const path = state(strip(location.pathname) ?? '/');
const query = state(Object.fromEntries(new URLSearchParams(location.search)));
const loading = state(false);

/** Opens a page: go("/about"), go("?page=2"), go(-1) for Back, go("/login", { replace: true }). */
function go(to, { replace = false } = {}) {
  if (typeof to === 'number') return history.go(to);
  const url = new URL(to.startsWith('/') ? root + to : to, location.href).href;
  if (globalThis.navigation) navigation.navigate(url, { history: replace ? 'replace' : 'auto' }).finished?.catch(() => {});
  else location[replace ? 'replace' : 'assign'](url);
}

// ---------- Loading ----------
const loaded = new Map();
const get = (file, load) => loaded.get(file) || (loaded.set(file, load().catch(e => { loaded.delete(file); throw e; })), loaded.get(file));
const fetchPage = page => Promise.all([...page.layouts, page].map(p => get(p.file, p.load))).then(list => list.map((m, i) => {
  if (!m.default) throw new Error(`${[...page.layouts, page][i].file} needs one component that it exports.`);
  return m.default;
}));

// ---------- Showing ----------
// One slot per level: the layouts first, then the page. A layout that both pages share stays as it is.
let slots = [], chain = [], params = {};

function level(i) {
  const slot = slots[i] = { comp: chain[i], show: state(0), params: state(params) };
  return block(() => slot.show.value, () => {
    // Its own params: a page that is about to leave never sees those of the next one.
    const mine = slot.params, Comp = slot.comp;
    return [use(Comp, Object.fromEntries(names.map(n => [n, () => mine.value[n]])), i < chain.length - 1 ? () => [level(i + 1)] : undefined)];
  });
}

function show(comps, next) {
  chain = comps; params = next;
  let d = 0;
  while (d < slots.length && d < comps.length && slots[d].comp === comps[d]) d++;
  const same = JSON.stringify(next);
  for (const slot of slots.slice(0, d)) if (JSON.stringify(slot.params.value) !== same) slot.params.value = next;
  if (d === comps.length && d === slots.length) return;
  // From the first level that differs, everything below is made again.
  const slot = slots[Math.min(d, slots.length - 1)];
  slots.length = slots.indexOf(slot) + 1;
  slot.comp = comps[slots.length - 1]; slot.params = state(next); slot.show.value++;
}

function Pages() {
  const first = match(location.pathname) || (missing && { page: missing, params: {} });
  const ready = state(false);

  async function open(url, hit, signal) {
    loading.value = true;
    try {
      const comps = await fetchPage(hit.page);
      if (signal?.aborted) return;
      if (ready.value) show(comps, hit.params); else { chain = comps; params = hit.params; ready.value = true; }
      path.value = strip(url.pathname) ?? '/';
      const search = Object.fromEntries(new URLSearchParams(url.search));
      if (JSON.stringify(search) !== JSON.stringify(query.value)) query.value = search;
      await null; // The page is on the screen now, so the browser can scroll.
    } finally { if (!signal?.aborted) loading.value = false; }
  }

  connect(() => {
    if (first) open(location, first); else console.error('Nava: there is no page for ' + location.pathname + '. Add src/pages/404.nava to show something here.');

    const onNavigate = e => {
      const url = new URL(e.destination.url);
      if (!e.canIntercept || e.hashChange || e.downloadRequest != null || e.formData || e.navigationType === 'reload') return;
      const hit = match(url.pathname);
      if (!hit) return; // Not one of our pages: let the browser ask the server.
      e.intercept({ handler: () => open(url, hit, e.signal).catch(error => {
        // Usually a new version of the site is online and the old files are gone.
        if (!import.meta.env.DEV && navigator.onLine) location.assign(url.href);
        throw error;
      }) });
    };
    // Fetch the code of a page when someone is about to click.
    const prepare = e => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.origin !== location.origin || a.target || a.hasAttribute('download')) return;
      const hit = match(a.pathname);
      if (hit) fetchPage(hit.page).catch(() => {});
    };
    globalThis.navigation?.addEventListener('navigate', onNavigate);
    for (const type of ['pointerover', 'touchstart', 'focusin']) addEventListener(type, prepare, { passive: true });
    return () => {
      globalThis.navigation?.removeEventListener('navigate', onNavigate);
      for (const type of ['pointerover', 'touchstart', 'focusin']) removeEventListener(type, prepare);
      slots = [];
    };
  });

  return [block(() => ready.value, on => (on ? [level(0)] : []))];
}

export { Pages, path, query, loading, go };
