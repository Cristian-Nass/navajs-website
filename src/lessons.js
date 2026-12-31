// The tutorial. Each body item is a paragraph, { live } for an editable example or { code } for a fixed one.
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
  { id: 'react', group: 'More', title: 'Coming from React', body: [
    'The biggest difference is that a Nava component runs once. There is no render to repeat, so there is nothing to memoize and no dependency array.',
    { pairs: [
      ['useState', 'state'], ['useMemo', 'derived'], ['useEffect to compute a value', 'derived'], ['useEffect to fetch', 'load'],
      ['useEffect to subscribe', 'connect'], ['useEffect to react to a change', 'watch'], ['useRef for an element', 'ref with a state'], ['useCallback, memo', 'Not needed'], ['key', 'Not needed'], ['props.children', 'children']
    ] },
    { h: 'How updates work' },
    'The way updates work is close to Solid: each value knows which parts of the page use it. What Nava adds is a small set of words with one job each, and a compiler that checks how you use them.'
  ] },
  { id: 'limits', group: 'More', title: 'What is missing', body: [
    { note: 'Nava 0.1 is an experiment. Do not use it for something people depend on.' },
    { h: 'Not there yet' },
    'These are not there yet: TypeScript, server rendering, a built-in router, styles that belong to one component, state shared between components, and developer tools.',
    'Errors that happen while the app runs point to the generated JavaScript, not to your `.nava` line.',
    { h: 'Limits of the checks' },
    'The infinite loop check looks at one component at a time. A loop between two components is stopped while running, after 100 rounds. The check is also strict: it can refuse a `watch` that would have stopped by itself.',
    'When you save a file, its components keep their `state`, but components inside them start over.'
  ] }
];

// The lessons in the order of the menu: [{ name, lessons }]
export const groups = [...new Set(lessons.map(l => l.group))].map(name => ({ name, lessons: lessons.filter(l => l.group === name) }));
