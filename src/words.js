// The seven words of the language. Their colors are in style.css.
export const words = [
  { name: 'state', job: 'A value that can change.', example: 'state count = 0',
    more: 'Assign to it like a normal variable. Arrays and objects can be changed in place, as in `list.push(x)`. Only the parts of the page that use the value update.' },
  { name: 'derived', job: 'A value computed from other values.', example: 'derived total = price * count',
    more: 'It updates by itself and cannot be assigned. Changing a `state` inside it is a compile error.' },
  { name: 'load', job: 'Data that takes time to arrive.', example: 'load user = getUser(id)',
    more: 'It loads again when a value it uses changes, and ignores answers that arrive too late. The old content stays while it waits. The view must handle `pending`, `failed` and `ready` with `when`.' },
  { name: 'watch', job: 'Code that runs when a value changes.', example: 'watch theme { save(theme) }',
    more: 'It runs only for the values you name, and not when the component appears. Name several with commas: `watch a, b { }`.' },
  { name: 'connect', job: 'A link to something outside, and how to undo it.', example: 'connect {\n  const t = setInterval(tick, 1000)\n  cleanup { clearInterval(t) }\n}',
    more: 'Use it for timers, sockets and listeners. `cleanup` comes last, and the compiler asks for it when you start something that keeps going. If a value it reads directly changes, it cleans up and connects again.' },
  { name: 'fn', job: 'A function, usually run by a click.', example: 'fn add() { count += 1 }',
    more: 'The body is normal JavaScript. Write `await` when you need it; there is no `async` keyword to add.' },
  { name: 'view', job: 'What appears on the screen.', example: 'view { h1 "Hello {name}" }',
    more: 'Every component has exactly one. Write a tag, then its attributes, then its text or a block.' }
];
