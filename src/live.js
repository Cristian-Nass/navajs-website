import { compile } from 'navajs/compiler';
import * as runtime from 'navajs';

// Compiles Nava code in the browser and mounts it. Returns a function that removes it again.
export function runNava(source, target) {
  let result;
  try {
    result = compile(source, { loose: true });
  } catch (e) {
    if (e.pos == null) throw e;
    const line = source.slice(0, e.pos).split('\n').length;
    throw Object.assign(new Error(e.message.replaceAll('`', '')), { line });
  }
  const make = new Function('$', `${result.code}\nreturn ${result.main || result.exported[0]};`);
  return runtime.mount(make(runtime), target);
}

// A small highlighter: [{ text, kind }]
const RULES = [
  ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
  ['text', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\n])*'/y],
  ['word', /\b(?:state|derived|load|watch|connect|fn|view)\b(?=\s+[\w$]+\s*[=,{(]|\s*\{)/y],
  ['keyword', /\b(?:export|component|cleanup|if|else|each|as|when|pending|failed|ready|children|import|from|return|const|let|new|await|throw|null|true|false|function|npm)\b/y],
  ['attribute', /[A-Za-z][\w:-]*(?=="|=\{)/y],
  ['component', /\b[A-Z][\w$]*/y],
  ['call', /[\w$]+(?=\()/y],
  ['tag', /\b[a-z][\w-]*(?=\s+(?:"|\{|[\w:-]+=["{]))/y],
  ['number', /\b\d[\d.]*\b/y],
  ['plain', /[\w$]+|\s+|[^\w\s]/y]
];

export function highlight(code) {
  const out = [];
  let i = 0;
  while (i < code.length) {
    for (const [kind, rule] of RULES) {
      rule.lastIndex = i;
      const m = rule.exec(code);
      if (!m) continue;
      i += m[0].length;
      if (kind === 'plain' && out.at(-1)?.kind === 'plain') out.at(-1).text += m[0];
      else out.push({ text: m[0], kind: kind === 'word' ? `word ${m[0]}` : kind });
      break;
    }
  }
  return out;
}

// "Use `state` here" becomes text and code pieces.
export function pieces(text) {
  return text.split('`').map((t, i) => ({ text: t, code: i % 2 === 1 })).filter(p => p.text);
}
