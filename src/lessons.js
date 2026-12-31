// The tutorial. Each body item is a paragraph, { live } for an editable example,
// { code } for a fixed one or { pairs } for a table with two columns ({ head } names them).
export const lessons = [
  { id: 'start', group: 'Start', title: 'Get started', body: [
    'Nava is a small language for building user interfaces. You write `.nava` files, and a compiler turns them into JavaScript that updates the page directly.',
    { h: 'Try it' },
    'Every example here is live. Change the code and the result follows.',
    { live: `component Hello {
  state name = "world"

  view {
    h2 "Hello {name}"
    input bind={name} aria-label="Name"
  }
}` },
    { h: 'Set up a project' },
    'To build something on your own computer you need Node 22.12 or newer. Nava is not on npm yet, so start from the starter project, which contains the compiler, the Vite plugin and the VS Code extension.',
    { download: true },
    'Unzip it, open the folder in a terminal and run:',
    { code: `npm install
npm run dev` },
    { h: 'VS Code' },
    'For colors and live errors in VS Code, right-click `nava-language.vsix` in the file list and choose Install Extension VSIX.'
  ] },
  { id: 'view', group: 'Basics', title: 'Components and views', body: [
    'A component is a piece of the page. Its name starts with a capital letter, and its `view` says what to show.',
    { h: 'Tags and text' },
    'Inside a view you write the tag, then its attributes, then its content. Content is text in quotes, or a block with more tags.',
    { live: `component Card {
  view {
    article {
      h2 "A heading"
      p class="note" "Attributes come before the text."
      a href="https://developer.mozilla.org" "A link"
    }
  }
}` },
    { h: 'Attributes' },
    'Use quotes for fixed attribute values and braces for JavaScript: `class={done ? "done" : ""}`. Inside text, braces insert a value: `"Hello {name}"`.'
  ] },
  { id: 'state', group: 'Basics', title: 'State and events', body: [
    '`state` is a value that can change. Assign to it and the parts of the page that use it update. The component itself does not run again.',
    { live: `component Counter {
  state count = 0

  view {
    h2 "{count}"
    button onclick={count -= 1} "Less"
    button onclick={count += 1} "More"
  }
}` },
    { h: 'Events and functions' },
    'Event names are the normal HTML ones in lower case. For longer code, move it to a `fn` and pass its name. The function receives the event.',
    { live: `component Names {
  state text = ""
  state names = ["Ada"]

  fn add(event) {
    event.preventDefault()
    if (!text.trim()) return
    names.push(text.trim())
    text = ""
  }

  view {
    form onsubmit={add} {
      input bind={text} placeholder="A name" aria-label="A name"
      button "Add"
    }
    p "{names.join(", ")}"
  }
}` },
    { h: 'Inputs' },
    '`bind` connects an input to a `state` in both directions. `names.push()` just works, so there is no need to copy the array first.'
  ] },
  { id: 'derived', group: 'Basics', title: 'Derived values', body: [
    'If a value can be computed from others, make it `derived`. It stays correct by itself.',
    { live: `component Cart {
  state price = 20
  state amount = 2
  derived total = price * amount
  derived free = total >= 100

  view {
    label { "Amount " input type="number" min="0" bind={amount} }
    h2 "{total} kr"
    p "{free ? "Free shipping" : "Shipping is added at checkout"}"
  }
}` },
    { h: 'What it refuses' },
    'A `derived` only computes. Try changing `price` inside `total`, for example `price++ * amount`, and the compiler stops you.'
  ] },
  { id: 'lists', group: 'Basics', title: 'Conditions and lists', body: [
    'Use `if` and `else` to choose what to show, and `each` to repeat something for every item in a list.',
    { live: `component Tasks {
  state onlyOpen = false
  state tasks = [
    { title: "Learn state", done: true },
    { title: "Learn each", done: false }
  ]
  derived shown = tasks.filter(t => !onlyOpen || !t.done)

  view {
    label { input type="checkbox" bind={onlyOpen} "Only open tasks" }
    if {shown.length} {
      ul {
        each {shown} as t {
          li { label { input type="checkbox" bind={t.done} "{t.title}" } }
        }
      }
    } else {
      p "All done."
    }
  }
}` },
    { h: 'No keys' },
    'You do not write keys. Nava recognizes each object in the list and moves its elements when the order changes.'
  ] },
  { id: 'props', group: 'Basics', title: 'Props and children', body: [
    'Components take values in parentheses, called props. Whatever you write in a block after a component appears where it says `children`.',
    { live: `component Panel(title) {
  state open = true

  view {
    section {
      button onclick={open = !open} "{open ? "Hide" : "Show"} {title}"
      if {open} { children }
    }
  }
}

component App {
  state likes = 3

  view {
    Panel title="details" {
      p "{likes} likes"
      button onclick={likes += 1} "Like"
    }
  }
}` },
    { h: 'Talking to the parent' },
    'Pass a function as a prop to let a component tell its parent something: `Todo item={t} remove={remove}`.',
    { h: 'Several files' },
    'In a project, each file is a module. A file with several components marks the shared ones with `export`:',
    { code: `import { getUser } from "./api.js"

component Avatar(user) {
  view { img src={user.photo} alt="" }
}

export component Profile(user) {
  view {
    Avatar user={user}
    h2 "{user.name}"
  }
}` },
    { code: `import Profile from "./Profile.nava"` }
  ] },
  { id: 'load', group: 'Beyond the page', title: 'Loading data', body: [
    '`load` is for data that takes time. When a value it uses changes, it loads again. If an older answer arrives after a newer one, it is ignored.',
    { h: 'Three cases, always' },
    'The view shows it with `when`, which needs all three cases: `pending`, `failed` and `ready`. Leave one out and the code does not compile.',
    { live: `component Users {
  state id = 1
  load user = getUser(id)

  // A pretend server. User 3 always fails.
  fn getUser(id) {
    await new Promise(done => setTimeout(done, 700))
    if (id === 3) throw new Error("User 3 was not found")
    return { name: id === 1 ? "Sara" : "Omid" }
  }

  view {
    each {[1, 2, 3]} as n {
      button onclick={id = n} "User {n}"
    }
    when user {
      pending { p "Loading..." }
      failed e {
        p "{e.message}"
        button onclick={reload(user)} "Try again"
      }
      ready { h2 "{user.name}" }
    }
  }
}` },
    { h: 'Try again' },
    '`reload(user)` asks again with the same values.'
  ] },
  { id: 'watch', group: 'Beyond the page', title: 'Watching a change', body: [
    'Sometimes a change should cause something outside the view, such as saving. `watch` runs its code when the value you name changes, and not the first time.',
    { live: `component Notes {
  state note = ""
  state saves = 0

  watch note { saves += 1 }

  view {
    input bind={note} placeholder="Type here" aria-label="Note"
    p "Saved {saves} times"
  }
}` },
    { h: 'Infinite loops' },
    'Do not use `watch` to compute a value; that is what `derived` is for. If a `watch` changes the value it watches, or two of them change each other, the compiler reports an infinite loop.',
    { live: `component Loop {
  state price = 100
  state tax = 25

  watch price { tax = price * 0.25 }
  watch tax { price = tax * 4 }

  view { p "{price} + {tax}" }
}` },
    { note: 'To fix it, delete both `watch` lines and `state tax`, then write `derived tax = price * 0.25`.' }
  ] },
  { id: 'connect', group: 'Beyond the page', title: 'Connecting to the outside', body: [
    'Timers, sockets and browser events live outside your component. `connect` starts them, and its `cleanup` stops them when the component goes away.',
    { live: `component Clock {
  state seconds = 0
  state speed = 1000

  connect {
    const timer = setInterval(() => seconds += 1, speed)
    cleanup { clearInterval(timer) }
  }

  view {
    h2 "{seconds}"
    button onclick={speed = 1000} "Normal"
    button onclick={speed = 200} "Fast"
  }
}` },
    { h: 'When it connects again' },
    '`speed` is read directly in `connect`, so changing it cleans up the old timer and starts a new one. `seconds` is only used later, inside the timer, so it does not.',
    { h: 'Getting an element' },
    'If you need the element itself, use `ref` with a `state`: `canvas ref={box}`. It is `null` until the element exists.'
  ] },
  { id: 'share', group: 'Bigger apps', title: 'Share state', body: [
    'Some state belongs to the whole app: the cart, the user, the theme. This is often called global state. In Nava you write `state` outside a component, and every component can use it. There is no library to add and nothing to wrap your app in.',
    { live: `state items = []
derived total = items.reduce((sum, i) => sum + i.price, 0)

fn add(product) { items.push(product) }

component Shop {
  view {
    button onclick={add({ price: 120 })} "Buy a book"
    button onclick={add({ price: 20 })} "Buy a pen"
  }
}

component Cart {
  view { h2 "{total} kr" p "{items.length} items" }
}

component App {
  view { Shop Cart }
}` },
    '`Shop` and `Cart` do not know about each other and get no props. They use the same `items`.',
    { h: 'A store is a file' },
    'In a project, put shared state in its own `.nava` file and write `export` before what other files should get. That file is a store.',
    { code: `// cart.nava
export state items = []
export derived total = items.reduce((sum, i) => sum + i.price, 0)

export fn add(product) { items.push(product) }
export fn clear() { items = [] }

watch items { localStorage.setItem("cart", JSON.stringify(items)) }` },
    { h: 'Use it anywhere' },
    'Import what you need. Each component updates when the values it shows change.',
    { code: `// CartInfo.nava
import { items, total, clear } from "./cart.nava"

component CartInfo {
  view {
    p "{items.length} items, {total} kr"
    button onclick={clear} "Empty the cart"
  }
}` },
    { h: 'One place to change it' },
    'Only `cart.nava` can change `items`. Writing `items = []` or `items.push(product)` in another file does not compile; call `add` or `clear` instead. When the cart is wrong, you know which file to open.',
    { note: 'The compiler does not follow an object that you pass on as a prop. A child component can still change it.' },
    { h: 'Shared loading' },
    'An exported `load` is fetched once and shared. Each component that shows it uses `when`.'
  ] },
  { id: 'pages', group: 'Bigger apps', title: 'Pages and links', body: [
    'Nava has its own router. Each file in `src/pages` is a page, so there is no list of routes to keep up to date.',
    { head: ['File in src/pages', 'Address'], pairs: [
      ['`index.nava`', '/'], ['`about.nava`', '/about'], ['`product/[id].nava`', '/product/7'], ['`docs/[...rest].nava`', '/docs/ and all below it'], ['`404.nava`', 'An address with no page']
    ] },
    'Files that start with a capital letter, such as `Card.nava`, are ordinary components and not pages.',
    { h: 'Turn it on' },
    'Show `Pages` from `main.js` instead of your own component:',
    { code: `import { mount } from "navajs"
import { Pages } from "navajs/router"

mount(Pages, document.getElementById("app"))` },
    { h: 'A page with a value' },
    'What is in brackets in the file name arrives as a prop. At `/product/7`, `id` is `"7"`.',
    { code: `// src/pages/product/[id].nava
import { getProduct } from "../../products.js"

component Product(id) {
  load product = getProduct(id)

  view {
    title "Product {id}"
    when product {
      pending { p "Loading..." }
      failed e { p "{e.message}" }
      ready { h1 "{product.name}" }
    }
  }
}` },
    '`title` sets the name in the browser tab.',
    { h: 'Links' },
    'Links are normal links: `a href="/about" "About us"`. If there is no such page, as in `href="/abuot"`, the code does not compile. For an address your server handles, add `rel="external"`.',
    { h: 'The same frame on every page' },
    '`layout.nava` wraps the pages in its folder. The page appears where it says `children`, and the layout stays in place when the page changes.',
    { code: `// src/pages/layout.nava
import { path } from "navajs/router"

component Layout {
  view {
    nav {
      a href="/" aria-current={path === "/" ? "page" : null} "Home"
      a href="/about" aria-current={path === "/about" ? "page" : null} "About"
    }
    children
  }
}` },
    { h: 'Read or change the address' },
    '`path`, `query` and `loading` update like any `state`. `go` opens a page from code.',
    { code: `import { query, loading, go } from "navajs/router"

component Tools {
  view {
    p "Sorted by {query.sort || "name"}"
    if {loading} { p "One moment..." }
    button onclick={go("?sort=price")} "Sort by price"
    button onclick={go(-1)} "Back"
  }
}` },
    { h: 'When you put it online' },
    'Your host must answer unknown addresses with `index.html`. The build also writes that page as `404.html`, which is enough for GitHub Pages.'
  ] },
  { id: 'react', group: 'More', title: 'Coming from React', body: [
    'The biggest difference is that a Nava component runs once. There is no render to repeat, so there is nothing to memoize and no dependency array.',
    { pairs: [
      ['useState', 'state'], ['useMemo', 'derived'], ['useEffect to compute a value', 'derived'], ['useEffect to fetch', 'load'],
      ['useEffect to subscribe', 'connect'], ['useEffect to react to a change', 'watch'], ['useRef for an element', 'ref with a state'], ['useCallback, memo', 'Not needed'], ['key', 'Not needed'], ['props.children', 'children'],
      ['Context, Redux, Zustand', 'export state in its own file'], ['React Router', 'files in src/pages'], ['useParams', 'a prop'], ['useSearchParams', 'query'], ['useNavigate', 'go()']
    ] },
    { h: 'How updates work' },
    'The way updates work is close to Solid: each value knows which parts of the page use it. What Nava adds is a small set of words with one job each, and a compiler that checks how you use them.'
  ] },
  { id: 'limits', group: 'More', title: 'What is missing', body: [
    { note: 'Nava 0.1 is an experiment. Do not use it for something people depend on.' },
    { h: 'Not there yet' },
    'These are not there yet: TypeScript, server rendering, styles that belong to one component, and developer tools.',
    'Errors that happen while the app runs point to the generated JavaScript, not to your `.nava` line.',
    { h: 'Limits of the checks' },
    'The infinite loop check looks at one component at a time. A loop between two components is stopped while running, after 100 rounds. The check is also strict: it can refuse a `watch` that would have stopped by itself.',
    'When you save a file, its components keep their `state`, but components inside them start over.'
  ] }
];

// The lessons in the order of the menu: [{ name, lessons }]
export const groups = [...new Set(lessons.map(l => l.group))].map(name => ({ name, lessons: lessons.filter(l => l.group === name) }));
