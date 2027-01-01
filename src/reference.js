export const syntax = [
  { id: 'tags', name: 'Tags', text: 'The tag, then its attributes, then text or a block. No `< >` and no `;`.', example: 'p class="note" "Hello {name}"' },
  { id: 'attributes', name: 'Attributes', text: 'Quotes for text, braces for JavaScript. `null` and `false` remove the attribute.', example: 'button disabled={busy} title="Save" "Save"' },
  { id: 'events', name: 'Events', text: 'HTML event names in lower case. Write code, or the name of a `fn`. The event is called `event`.', example: 'button onclick={count += 1} "Add"\nform onsubmit={save} { ... }' },
  { id: 'bind', name: 'bind', text: 'Links an input, radio button, checkbox, select or textarea to a `state` in both directions. An empty number input gives `null`. Several checkboxes can share a list.', example: 'input type="checkbox" bind={todo.done}\ninput type="radio" value="M" bind={size}' },
  { id: 'ref', name: 'ref', text: 'Puts the element in a `state`, and `null` when it is gone.', example: 'state box = null\nview { canvas ref={box} }' },
  { id: 'if', name: 'if', text: 'Shows one block or another. `else` is optional.', example: 'if {user} { p "Hi" }\nelse if {busy} { p "Wait" }\nelse { p "Sign in" }' },
  { id: 'each', name: 'each', text: 'Repeats a block for each item. No keys. Add a name to get the number of the item, from 0. `else` shows when the list is empty.', example: 'each {todos} as t, i {\n  p "{i + 1}. {t.title}"\n} else {\n  p "Nothing to do."\n}' },
  { id: 'when', name: 'when', text: 'Shows a `load`. All three cases are required. The name after `failed` holds the error.', example: 'when user {\n  pending { p "Loading" }\n  failed e { p "{e.message}" }\n  ready { p "{user.name}" }\n}' },
  { id: 'try', name: 'try', text: 'Shows the second block if something in the first one crashes. `again` makes the first one once more.', example: 'try { Chart data={data} }\nfailed e, again {\n  p "{e.message}"\n  button onclick={again} "Try again"\n}' },
  { id: 'children', name: 'children', text: 'Shows the block written after the component.', example: 'component Card(title) {\n  view { section { h2 "{title}" children } }\n}' }
];

// Around components and between files: styles, stores and the router.
export const files = [
  { id: 'modules', name: 'export and import', text: 'A file with one component needs no `export`. A single export is also the default.', example: 'import Card from "./Card.nava"\nimport { A, B } from "./both.nava"' },
  { id: 'style', name: 'style', text: 'CSS for the elements in this file only. Write it outside the component, once per file. Use `:global(.name)` for elements made elsewhere.', example: 'component Card {\n  view { h2 "Hello" }\n}\n\nstyle {\n  h2 { color: seagreen }\n}' },
  { id: 'store', name: 'Store', text: 'State outside a component, in its own file, is shared by all that import it. Only that file can change it. `watch` and `connect` work there too.', example: '// cart.nava\nexport state items = []\nexport fn add(product) { items.push(product) }' },
  { id: 'pages', name: 'Pages', text: 'Each file in `src/pages` is a page. What is in brackets arrives as a prop. Start with `mount(Pages, ...)` from `navajs/router`.', example: 'index.nava          /\nabout.nava          /about\nproduct/[id].nava   /product/7\n404.nava            no such page' },
  { id: 'links', name: 'Links', text: 'Normal links. A link to a page that does not exist is a compile error. Use `rel="external"` for addresses your server handles.', example: 'a href="/about" "About us"\na href="/product/{p.id}" "{p.name}"' },
  { id: 'layout', name: 'layout.nava', text: 'Wraps the pages in its folder and stays in place when the page changes. Inner folders can have their own.', example: 'component Layout {\n  view {\n    nav { a href="/" "Home" }\n    children\n  }\n}' },
  { id: 'title', name: 'title', text: 'Sets the name in the browser tab.', example: 'view { title "Product {id}" }' },
  { id: 'address', name: 'path, query, loading, go', text: 'Read the address and change it. `go` takes an address, or `-1` for Back.', example: 'import { path, query, loading, go } from "navajs/router"\n\nbutton onclick={go("?page=2")} "Next"' }
];

export const checks = [
  'A `derived` or a `view` that changes a `state`.',
  'Assigning to a `derived`, a `load` or a prop.',
  'A `watch` that changes what it watches, directly or through other values and functions.',
  'A `connect` that starts something that keeps going, such as `setInterval`, and has no `cleanup`.',
  'A `load` without a `when` that handles `pending`, `failed` and `ready`.',
  'Changing state that belongs to another file.',
  'A link to a page that does not exist.',
  'A component that is not defined or imported.',
  'JavaScript that does not parse, with the line it is on.'
];
