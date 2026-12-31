// The examples on the home page and in the playground.
export const tour = [
  { file: 'Counter.nava', code: `component Counter {
  state count = 1
  derived double = count * 2

  view {
    h2 "{count}"
    p "Twice that is {double}"
    button onclick={count -= 1} "Less"
    button onclick={count += 1} "More"
  }
}` },
  { file: 'Todos.nava', code: `component Todos {
  state title = ""
  state todos = [
    { title: "Try the playground", done: true },
    { title: "Break something", done: false }
  ]
  derived left = todos.filter(t => !t.done).length

  fn add(event) {
    event.preventDefault()
    if (!title.trim()) return
    todos.push({ title: title.trim(), done: false })
    title = ""
  }

  view {
    h2 "{left} left"
    form onsubmit={add} {
      input bind={title} placeholder="New task" aria-label="New task"
      button "Add"
    }
    ul {
      each {todos} as t {
        li {
          label {
            input type="checkbox" bind={t.done}
            "{t.title}"
          }
        }
      }
    }
  }
}` },
  { file: 'Users.nava', code: `component Users {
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
  { file: 'Clock.nava', code: `component Clock {
  state seconds = 0
  state speed = 1000

  // Connects again by itself when speed changes.
  connect {
    const timer = setInterval(() => seconds += 1, speed)
    cleanup { clearInterval(timer) }
  }

  view {
    h2 "{seconds}"
    button onclick={speed = 1000} "Normal"
    button onclick={speed = 200} "Fast"
  }
}` }
];

export const mistake = `component Price {
  state price = 100
  state tax = 25

  watch price { tax = price * 0.25 }
  watch tax { price = tax * 4 }

  view {
    h2 "{price} kr"
    p "Tax: {tax} kr"
    button onclick={price += 100} "Raise the price"
  }
}`;

export const compare = [
  { name: 'Fetch', why: 'Late answers are ignored for you, and the view must handle pending, failed and ready.',
    react: `const [user, setUser] = useState(null);
const [error, setError] = useState(null);

useEffect(() => {
  let old = false;
  setUser(null);
  setError(null);
  getUser(id)
    .then(u => { if (!old) setUser(u); })
    .catch(e => { if (!old) setError(e); });
  return () => { old = true; };
}, [id]);`,
    nava: `load user = getUser(id)` },
  { name: 'Compute', why: 'React has useMemo for this, but an effect works too, renders twice, and is easy to reach for.',
    react: `const [total, setTotal] = useState(0);

useEffect(() => {
  setTotal(price * count);
}, [price, count]);`,
    nava: `derived total = price * count` },
  { name: 'Subscribe', why: 'Forget the cleanup and Nava does not compile. There is no array to keep in step with the code.',
    react: `useEffect(() => {
  const socket = open(room);
  return () => socket.close();
}, [room]);`,
    nava: `connect {
  const socket = open(room)
  cleanup { socket.close() }
}` },
  { name: 'React to a change', why: 'watch runs for the values you name, and not on the first render.',
    react: `const first = useRef(true);

useEffect(() => {
  if (first.current) {
    first.current = false;
    return;
  }
  save(theme);
}, [theme]);`,
    nava: `watch theme { save(theme) }` }
];

// Measured with the same table app in each, minified and gzipped.
export const sizes = [{ name: 'Nava', kb: 2.4 }, { name: 'Solid', kb: 6.3 }, { name: 'React', kb: 68.1 }];
