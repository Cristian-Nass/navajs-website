// Makes the CSS of a `style { }` block match only elements of its own file: "h1 b:hover" becomes
// "h1 b[n-1a2b]:hover". Nested rules, @media and the like are followed. :global(...) is left alone.
export function scopeCss(css, mark, fail = (m => { throw new Error(m); })) {
  let i = 0;

  // Jumps over a comment, a text or a pair of brackets, so their content is not taken for CSS rules.
  function skip() {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? css.length : e + 2; }
    else if (c === '"' || c === "'") { i++; while (i < css.length && css[i] !== c) i += css[i] === '\\' ? 2 : 1; i++; }
    else if (c === '(' || c === '[') { const end = c === '(' ? ')' : ']'; i++; while (i < css.length && css[i] !== end) skip(); i++; }
    else i += c === '\\' ? 2 : 1;
  }

  function rules(plain) {
    let out = '', from = i;
    while (i < css.length && css[i] !== '}') {
      if (css[i] === ';') { i++; out += css.slice(from, i); from = i; continue; }
      if (css[i] !== '{') { skip(); continue; }
      const head = css.slice(from, i), at = /^(?:\s|\/\*[\s\S]*?\*\/)*@([\w-]+)/.exec(head)?.[1], start = from; i++;
      const untouched = plain || (at && !/^(media|supports|container|layer|scope|starting-style)$/.test(at));
      const inside = rules(untouched);
      if (css[i] !== '}') fail('This `style` block has a `{` that is never closed.', start);
      i++; from = i;
      out += `${at || untouched ? head : select(head, start)}{${inside}}`;
    }
    return out + css.slice(from, i);
  }

  function select(head, start) {
    const parts = []; let from = 0;
    const save = [css, i]; css = head; i = 0;
    while (i < css.length) { if (css[i] === ',') { parts.push(css.slice(from, i)); from = ++i; } else skip(); }
    parts.push(css.slice(from));
    const out = parts.map(p => one(p, start)).join(',');
    [css, i] = save; return out;
  }

  // The mark goes on the last element of the selector, before things like :hover and ::before.
  function one(text, start) {
    const [, before, body, after] = /^((?:\s|\/\*[\s\S]*?\*\/)*)([\s\S]*?)(\s*)$/.exec(text);
    if (!body) return text;
    css = body; i = 0; let last = 0, cut = -1;
    while (i < css.length) {
      if (/[\s>+~]/.test(css[i])) { while (/[\s>+~]/.test(css[i] || '')) i++; if (i < css.length) { last = i; cut = -1; } continue; }
      if (css[i] === ':' && cut < 0) cut = i;
      skip();
    }
    const tail = body.slice(last);
    if (tail.includes(':global(')) return before + body.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1') + after;
    if (/^(html|body|:root)\b/.test(tail)) fail(`\`${tail}\` is not inside this file's components. Put it in a .css file, or write \`:global(${tail})\`.`, start);
    const at = cut < 0 ? body.length : cut;
    return before + `${body.slice(0, at)}[${mark}]${body.slice(at)}`.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1') + after;
  }

  const out = rules(false);
  if (i < css.length) fail('This `style` block has a `}` too many.', i);
  return out.trim();
}

// A short, stable name for a file.
export function markFor(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33) ^ text.charCodeAt(i);
  return 'n-' + (h >>> 0).toString(36);
}
