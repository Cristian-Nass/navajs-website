// The tutorial. Each body item is a paragraph, { live } for an editable example,
// { code } for a fixed one, { list } for numbered steps, { points } for a plain list or { pairs } for a table with two columns
// ({ head } names them, { plain } means no code in the second). Links: [text](#/learn/id).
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
    'To build something on your own computer you need Node 22.12 or newer. Nava is not on npm yet, so download a starter project. It contains the language and the VS Code extension.',
    { download: [
      { file: 'nava-starter.zip', text: 'Download the starter' },
      { file: 'nava-starter-pages.zip', text: 'The same with several pages' }
    ] },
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
    { h: 'An empty list' },
    '`each` can have an `else`, which shows when there is nothing in the list. The number of the item comes after its name, and starts at 0.',
    { code: `each {tasks} as t, i {
  p "{i + 1}. {t.title}"
} else {
  p "Nothing to do."
}` },
    { h: 'No keys' },
    'You do not write keys. Nava recognizes each object in the list and moves its elements when the order changes. [Why this works](#/learn/less)'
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
  { id: 'inputs', group: 'Basics', title: 'Forms and inputs', body: [
    '`bind` connects an input to a `state`, in both directions. It works the same for every kind of input.',
    { live: `component Order {
  state size = "M"
  state amount = 1
  state extras = []
  state city = "Malmö"

  view {
    each {["S", "M", "L"]} as s {
      label { input type="radio" name="size" value={s} bind={size} "{s}" }
    }
    each {["Gift wrap", "Card"]} as x {
      label { input type="checkbox" value={x} bind={extras} "{x}" }
    }
    input type="number" min="1" bind={amount} aria-label="Amount"
    select bind={city} aria-label="City" {
      option "Malmö"
      option "Lund"
    }
    p "{amount ?? "No"} of size {size} to {city}. Extras: {extras.join(", ") || "none"}."
  }
}` },
    { h: 'What the state holds' },
    { head: ['Input', 'The state holds'], plain: true, pairs: [
      ['Text, `textarea`', 'the text'], ['`type="number"`', 'a number, or null when empty'], ['`type="checkbox"`', 'true or false'], ['Several checkboxes with a `value`', 'a list of the ticked values'], ['`type="radio"` with a `value`', 'the chosen value'], ['`select`', 'the chosen value'], ['`select multiple={true}`', 'a list']
    ] },
    '`value={2}` gives the number 2, not the text "2". Objects work too.'
  ] },
  { id: 'styles', group: 'Basics', title: 'CSS for one component', body: [
    'Write `style` outside the component, in the same file. It only changes elements written in that file.',
    { live: `component Card {
  view {
    article {
      h2 "Only this heading"
      p "Change the color below."
    }
  }
}

style {
  article { padding: 1rem; border: 2px solid; border-radius: 12px }
  h2 { color: seagreen }
  h2:hover { color: crimson }
}` },
    'Another file can have its own `h2` style. The two never mix, so short and simple names are safe.',
    { h: 'Good to know' },
    'A file can have one `style` block. Nested rules and `@media` work as usual. What you pass in as `children` belongs to the file where you wrote it.',
    'For an element that a library makes, write `:global(.name)`. Names in `@keyframes` are shared by the whole app, so give them names of their own. For CSS that is for the whole app, use a normal `.css` file.'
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
    { h: 'No flicker' },
    'When you choose another user, the old one stays on the page until the new one is there. `pending` shows only if that takes more than 0.4 seconds, as it does here.',
    { h: 'Try again' },
    '`reload(user)` asks again with the same values. What is already on the page stays there while it waits.'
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
    'If you need the element itself, use `ref` with a `state`: `canvas ref={box}`. It is `null` until the element exists.',
    { h: 'Do something once' },
    'If there is nothing to stop, leave out `cleanup`. This puts the cursor in the input when it appears:',
    { code: `component SearchBox {
  state box = null

  connect { box?.focus() }

  view { input ref={box} aria-label="Search" }
}` },
    'If you start something that keeps going, such as `setInterval` or `addEventListener`, the compiler asks for `cleanup`. It knows the ones built into the browser. For a library or a function of your own, you must remember it yourself.'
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
  { id: 'errors', group: 'Bigger apps', title: 'When something goes wrong', body: [
    'If a component crashes while it is made, it is left out and the rest of the app goes on. During development you see a red box with the error in its place.',
    { h: 'Show something else' },
    'With `try` you decide what to show instead. In this example there is no data at first, so `Chart` crashes.',
    { live: `component Chart(data) {
  view { h2 "{data.total} kr" }
}

component Report {
  state data = null

  view {
    try { Chart data={data} }
    failed e, again {
      p "The chart could not be shown."
      button onclick={data = { total: 120 }} "Get the data"
      button onclick={again} "Try again"
    }
  }
}` },
    'Press "Get the data" and then "Try again". `e` is the error, and `again` makes the content once more.',
    { h: 'What it catches' },
    '`try` catches what happens while showing its content, now or later. An error in a click belongs to the code of the click, and a `load` has its own `failed`. Every error still reaches the console.'
  ] },
  { id: 'updates', group: 'How Nava works', title: 'A component runs once', body: [
    'In React, a component is a function that runs again after every change. In Nava it runs one time, when it appears. After that, only the values that changed do any work.',
    { h: 'See it yourself' },
    'The time below is written when the component runs. Press the button: the number changes, but the time does not, because the component never runs again.',
    { live: `component Counter {
  state count = 0

  view {
    h2 "{count}"
    p "This component ran at {new Date().toLocaleTimeString()}"
    button onclick={count += 1} "More"
  }
}` },
    { h: 'How does it know what to update?' },
    'When a piece of the page reads a `state`, Nava writes it down: this text uses `count`. When `count` changes, Nava goes straight to that text. This idea is called signals, and Solid works in a similar way.',
    { h: 'What happens when you click' },
    { list: [
      '`count += 1` changes the value.',
      'Nava looks up who uses `count`. Here it is one text.',
      'That text gets its new value. Nothing else is touched.'
    ] },
    'If you change several values in the same click, the page is updated once, right after your code is done.'
  ] },
  { id: 'dom', group: 'How Nava works', title: 'No virtual DOM', body: [
    'The DOM is the page as the browser sees it. A virtual DOM is a copy of it, made of JavaScript objects.',
    { h: 'Why React has one' },
    'React runs your component again and gets a new description of everything it shows. It does not know what is different, so it compares the new description with the old one, and then changes the page where they differ.',
    { h: 'Why Nava does not need one' },
    'Nava already knows what changed, and which text or attribute uses it. There is nothing to compare, so there is no copy to keep.',
    { head: ['After a change, React', 'After a change, Nava'], plain: true, pairs: [
      ['Runs the component again', 'Finds the texts and attributes that use the value'], ['Compares the new description with the old one', 'Updates them'], ['Updates what differs', 'Done']
    ] },
    { h: 'What the compiler makes' },
    'You write this:',
    { code: `h1 "Clicks"
p "You clicked {count} times"` },
    'The compiler turns it into normal JavaScript that makes the elements:',
    { code: `$.el("h1", null, [
  $.text("Clicks")
]),
$.el("p", null, [
  $.text(() => \`You clicked \${count.value} times\`)
])` },
    'The heading has no value inside, so it is written once and never looked at again. The second text is a small function. It is connected to `count`, and runs only when `count` changes.',
    { h: 'Is it faster?' },
    'In our tests Nava is about as fast as React, and Solid is faster than both. What you gain is less to think about, and less code to send: there is no comparing to ship.'
  ] },
  { id: 'lifecycle', group: 'How Nava works', title: 'No lifecycle hooks', body: [
    'Many frameworks let you run code at moments in the life of a component: when it appears, after it updates, before it goes away. You choose the moment, and you must remember what belongs there.',
    'In Nava you do not say when. You say what the code is for, and the right moment follows from that.',
    { head: ['You want to', 'Write'], pairs: [
      ['Start something when the component appears', 'connect'], ['Stop it when the component goes away', 'cleanup'], ['Fetch data, and fetch again when a value changes', 'load'], ['Compute a value from others', 'derived'], ['Do something when a value changes', 'watch'], ['Run code after every update', 'Not needed']
    ] },
    { h: 'Appear and go away' },
    'Remove the timer and show it again. `connect` starts it, and `cleanup` stops it. Both are in the same place, so they are easy to keep together.',
    { live: `state status = ""

component Timer {
  state seconds = 0

  connect {
    status = "Started"
    const timer = setInterval(() => seconds += 1, 1000)
    cleanup {
      clearInterval(timer)
      status = "Stopped"
    }
  }

  view { h2 "{seconds}" }
}

component App {
  state open = true

  view {
    button onclick={open = !open} "{open ? "Remove" : "Show"} the timer"
    p "{status}"
    if {open} { Timer }
  }
}` },
    { h: 'Why there is no "after update"' },
    'In React an effect runs after a render. A Nava component has no second render, so there is no such moment. Each value updates its own place on the page, and `watch` is there for the few times when a change should do something more.'
  ] },
  { id: 'less', group: 'How Nava works', title: 'No memo, arrays or keys', body: [
    'Some things you write in React are there because components run again. Nava components do not, so these things have no job here.',
    { h: 'memo, useMemo and useCallback' },
    'They stop work from being done again at the next render. In Nava there is no next render. A `derived` computes again only when something it uses has changed. In React, the React Compiler can add these for you; in Nava there is nothing to add.',
    { h: 'Dependency arrays' },
    'In React you list the values an effect uses, and a missing one is a bug. Nava sees which values your code reads while it runs. A `watch` names its values itself, as in `watch theme { }`.',
    { h: 'Old values in a timer' },
    'A function in React remembers the values from the render where it was made, so a timer can see an old `count`. In Nava there is one `count`, and reading it always gives the newest value.',
    { h: 'Copying lists and objects' },
    'React needs a new array to see a change: `setList([...list, item])`. In Nava you write `list.push(item)`.',
    { h: 'Keys' },
    'Nava recognizes each object in a list, so it can move its elements without a key. Type something in the boxes and reverse the list: what you typed follows the name.',
    { live: `component People {
  state people = [{ name: "Sara" }, { name: "Omid" }, { name: "Ada" }]

  view {
    button onclick={people.reverse()} "Reverse"
    each {people} as person, i {
      p {
        "{i + 1}. {person.name} "
        input placeholder="Type here" aria-label="Note for {person.name}"
      }
    }
  }
}` },
    { h: 'What you give up' },
    { points: [
      'Your code must be compiled. A `.nava` file does not run in the browser by itself.',
      'Changes are seen inside plain objects and lists. A `Map`, a `Set` or an object of your own class must be replaced with a new one.',
      'The page is updated right after your code is done, not in the middle of it.',
      'React has many years of libraries, tools and answers. Nava is new.'
    ] }
  ] },
  { id: 'react', group: 'More', title: 'Coming from React', body: [
    'The biggest difference is that a Nava component runs once. There is no render to repeat, so there is nothing to memoize and no dependency array. [See how it works](#/learn/updates)',
    { pairs: [
      ['useState', 'state'], ['useMemo', 'derived'], ['useEffect to compute a value', 'derived'], ['useEffect to fetch', 'load'],
      ['useEffect to subscribe', 'connect'], ['useEffect with []', 'connect'], ['useEffect to react to a change', 'watch'], ['useRef for an element', 'ref with a state'], ['useCallback, memo', 'Not needed'], ['key', 'Not needed'], ['props.children', 'children'],
      ['Context, Redux, Zustand', 'export state in its own file'], ['React Router', 'files in src/pages'], ['useParams', 'a prop'], ['useSearchParams', 'query'], ['useNavigate', 'go()'], ['Error boundary', 'try and failed'], ['CSS Modules', 'style']
    ] },
    { h: 'How updates work' },
    'The way updates work is close to Solid: each value knows which parts of the page use it. What Nava adds is a small set of words with one job each, and a compiler that checks how you use them.'
  ] },
  { id: 'limits', group: 'More', title: 'What is missing', body: [
    { note: 'Nava 0.1 is an experiment. Do not use it for something people depend on.' },
    { h: 'Not there yet' },
    'These are not there yet: TypeScript, server rendering and developer tools.',
    'Errors that happen while the app runs point to the generated JavaScript, not to your `.nava` line.',
    { h: 'Limits of the checks' },
    'The infinite loop check looks at one component at a time, together with the shared state in its file. A loop between two components is stopped while running, after 100 rounds. The check is also strict: it can refuse a `watch` that would have stopped by itself.',
    'When you save a file, its components keep their `state`, but components inside them start over.'
  ] }
];

// The lessons in the order of the menu: [{ name, lessons }]
export const groups = [...new Set(lessons.map(l => l.group))].map(name => ({ name, lessons: lessons.filter(l => l.group === name) }));
