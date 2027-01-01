# Navajs

The website for the Nava language, written in Nava.

    npm install
    npm run dev

- `src/lessons.js`: the tutorial text and its live examples
- `src/words.js`, `src/reference.js`: the reference page
- `src/pages/`: Home, Learn, Reference and Playground
- `src/parts/`: Header, Search, Live (editor and result), Code, the seven words and the number board
- `src/samples.js`: the examples on the home page
- `src/style.css`: all colors are at the top; each of the seven words has its own
- `nava/`: a copy of the language from [navajs](https://github.com/Cristian-Nass/navajs) (`packages/navajs`). Change it there, not here
- `public/*.zip`: the starter projects that visitors download, made with `create-navajs` and a copy of `nava/`

`npm run build` writes the finished site to `dist/`. It works from any static host or subfolder.
