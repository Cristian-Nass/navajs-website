# Nava

A small language for user interfaces. Seven words, one job each.

> Version 0.1 is an experiment. Do not use it for something people depend on.

```
component Counter {
  state count = 0
  derived double = count * 2

  view {
    h1 "{count}"
    p "Twice that is {double}"
    button onclick={count += 1} "More"
  }
}
```

There are no hooks and no dependency arrays. A component runs once, and after that each value updates its own spot on the page.

## Start a new app

    npm create navajs@latest my-app
    npm create navajs@latest my-app router     with several pages

## Add it to a Vite project

    npm install navajs

```js
// vite.config.js
import { defineConfig } from 'vite';
import nava from 'navajs/vite';

export default defineConfig({ plugins: [nava()] });
```

```js
// main.js
import { mount } from 'navajs';
import Counter from './Counter.nava';

mount(Counter, document.getElementById('app'));
```

With TypeScript, add `/// <reference types="navajs/client" />` to a `.d.ts` file. Nava files themselves are not type-checked.

## The seven words

| Word | Its job |
| --- | --- |
| `state x = 0` | A value that can change |
| `derived y = x * 2` | A value computed from others |
| `load user = getUser(id)` | Data that takes time; the view handles `pending`, `failed` and `ready` |
| `watch x { }` | Code that runs when `x` changes |
| `connect { cleanup { } }` | A link to something outside, and how to undo it |
| `fn add() { }` | A function |
| `view { }` | What appears on the screen |

The compiler refuses infinite loops, a `connect` that starts something and never stops it, and a `load` whose failure is not handled.

`connect` can also run something once, when the component appears, such as `connect { box?.focus() }`. If it starts something that keeps going, such as `setInterval` or `addEventListener`, the compiler asks for `cleanup`.

## Inputs and lists

`bind` connects an input to a `state`, in both directions:

| Input | What the state holds |
| --- | --- |
| Text, `textarea` | The text |
| `type="number"` | A number, or `null` when it is empty |
| `type="checkbox"` | `true` or `false` |
| Several checkboxes with a `value`, and a list | The values that are ticked |
| `type="radio"` with a `value` | The value that is chosen |
| `select` | The value that is chosen; with `multiple={true}`, a list |

`value={2}` gives the number 2, not the text "2". Objects work too.

A list can say what to show when it is empty:

```
component Tasks(tasks) {
  view {
    each {tasks} as t { p "{t.title}" } else { p "Nothing to do." }
  }
}
```

The index comes after the item. It starts at 0 and follows the item when the list changes:

```
each {tasks} as t, i { p "{i + 1}. {t.title}" }
```

## CSS for one component

Write `style` outside the component, in the same file:

```
component Card(title) {
  view {
    article { h2 "{title}" children }
  }
}

style {
  article { padding: 1rem; border-radius: 12px }
  h2 { color: crimson }
  h2:hover { color: black }
}
```

It only matches elements written in that file, so this `h2` changes no other `h2`. Nested rules and `@media` work as usual. What you pass in as `children` belongs to the file where you wrote it. For something outside, such as an element a library makes, write `:global(.name)`.

Names in `@keyframes` are not limited to the file, so give them names of their own. For CSS that is for the whole app, use a normal `.css` file.

## When something goes wrong

A component that crashes while it is made is left out, and the rest of the app goes on. During development you see a red box with the error in its place. If something crashes later, the last good content stays. Every error still reaches the console and services such as Sentry.

To show something of your own instead, use `try`:

```
component Page(data) {
  view {
    h1 "Report"
    try { Chart data={data} }
    failed e, again {
      p "The chart could not be shown: {e.message}"
      button onclick={again} "Try again"
    }
  }
}

component Chart(data) {
  view { p "{data.total}" }
}
```

It catches what happens while showing its content, now or later. Errors in a click belong to the code of the click, and a `load` has its own `failed`.

## Loading without flicker

When something a `load` depends on changes, the old content stays until the new data is there. Only if that takes more than 0.4 seconds does `pending` show. `reload(user)` asks for the same again and keeps the content on the screen the whole time.

## Share state between components

Write `state` outside a component, in its own file, and `export` it. That file is a store:

```
// cart.nava
export state items = []
export derived total = items.reduce((sum, i) => sum + i.price, 0)

export fn add(product) { items.push(product) }
export fn clear() { items = [] }

watch items { localStorage.setItem("cart", JSON.stringify(items)) }
```

Any component can use it, and each one updates when it changes:

```
import { items, total, add } from "./cart.nava"

component Cart(product) {
  view {
    p "{items.length} items, {total} kr"
    button onclick={add(product)} "Buy"
  }
}
```

Only `cart.nava` can change `items`. Writing `items = []` or `items.push(product)` in another file is a compile error, so when the cart is wrong, you know where to look.

- `import * as cart from "./cart.nava"` works too: `cart.items`, `cart.add(product)`.
- An exported `load` is fetched once and shared. Each component that shows it uses `when`.
- In a plain `.js` file, read an imported state with `.value`, as in `items.value`.
- The check follows `each` and `derived`, but not an object you pass on as a prop. A child component can still change such an object with `bind={item.done}`.

## Pages

Each file in `src/pages` is a page. There is no list of routes to keep up to date.

| File | Address |
| --- | --- |
| `index.nava` | `/` |
| `about.nava` | `/about` |
| `product/[id].nava` | `/product/7` |
| `docs/[...rest].nava` | everything under `/docs/` |
| `404.nava` | an address with no page |

Show them from `main.js`:

```js
import { mount } from 'navajs';
import { Pages } from 'navajs/router';

mount(Pages, document.getElementById('app'));
```

What is in brackets arrives as a prop, and links are normal links:

```
// src/pages/product/[id].nava
component Product(id) {
  load product = getProduct(id)

  view {
    title "Product {id}"
    when product {
      pending { p "Loading..." }
      failed e { p "{e.message}" }
      ready { h1 "{product.name}" a href="/about" "About us" }
    }
  }
}
```

- **Wrong links do not compile.** `href="/abuot"` is an error when there is no such page. Addresses your server handles need `rel="external"`.
- **`layout.nava`** wraps the pages in its folder, where it says `children`. It stays in place when the page changes. Layouts in inner folders go inside the outer ones.
- **`title "About"`** in a view sets the name in the browser tab.
- **Each page is its own file for the browser**, fetched when someone points at a link to it. The page that is open stays until the next one is ready.
- **Forms work too:** `form action="/search" { input name="q" }` opens `/search?q=...` without a reload.
- Files that start with a capital letter, such as `src/pages/Card.nava`, are components, not pages.

Read or change the address anywhere:

```
import { path, query, loading, go } from "navajs/router"

component Tools {
  view {
    p "You are at {path}, sorted by {query.sort}"
    if {loading} { p "One moment..." }
    button onclick={go("?sort=price")} "Sort by price"
    button onclick={go(-1)} "Back"
  }
}
```

The router uses the browser's Navigation API, in all major browsers since January 2026. In an older browser, links load the page the normal way.

Your host must answer unknown addresses with `index.html`. The build also writes it as `404.html`, which is enough for GitHub Pages. In a subfolder, set `base: "/my-app/"` in `vite.config.js`; links written as text get it automatically.

## Not there yet

TypeScript inside `.nava` files, server rendering, and source maps.
