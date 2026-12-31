export const syntax = [
  { id: 'tags', name: 'Tags', text: 'The tag, then its attributes, then text or a block. No `< >` and no `;`.', example: 'p class="note" "Hello {name}"' },
  { id: 'attributes', name: 'Attributes', text: 'Quotes for text, braces for JavaScript. `null` and `false` remove the attribute.', example: 'button disabled={busy} title="Save" "Save"' },
  { id: 'events', name: 'Events', text: 'HTML event names in lower case. Write code, or the name of a `fn`. The event is called `event`.', example: 'button onclick={count += 1} "Add"\nform onsubmit={save} { ... }' },
  { id: 'bind', name: 'bind', text: 'Links an input, checkbox, select or textarea to a `state` in both directions.', example: 'input type="checkbox" bind={todo.done}' },
  { id: 'ref', name: 'ref', text: 'Puts the element in a `state`, and `null` when it is gone.', example: 'state box = null\nview { canvas ref={box} }' },
  { id: 'if', name: 'if', text: 'Shows one block or another. `else` is optional.', example: 'if {user} { p "Hi" }\nelse if {busy} { p "Wait" }\nelse { p "Sign in" }' },
  { id: 'each', name: 'each', text: 'Repeats a block for each item. No keys.', example: 'each {todos} as t { li "{t.title}" }' },
  { id: 'when', name: 'when', text: 'Shows a `load`. All three cases are required. The name after `failed` holds the error.', example: 'when user {\n  pending { p "Loading" }\n  failed e { p "{e.message}" }\n  ready { p "{user.name}" }\n}' },
  { id: 'children', name: 'children', text: 'Shows the block written after the component.', example: 'component Card(title) {\n  view { section { h2 "{title}" children } }\n}' },
  { id: 'modules', name: 'export and import', text: 'A file with one component needs no `export`. A single export is also the default.', example: 'import Card from "./Card.nava"\nimport { A, B } from "./both.nava"' }
];

export const checks = [
  'A `derived` or a `view` that changes a `state`.',
  'Assigning to a `derived`, a `load` or a prop.',
  'A `watch` that changes what it watches, directly or through other values and functions.',
  'A `connect` without `cleanup`.',
  'A `load` without a `when` that handles `pending`, `failed` and `ready`.',
  'A component that is not defined or imported.',
  'JavaScript that does not parse, with the line it is on.'
];
