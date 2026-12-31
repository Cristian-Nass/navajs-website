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
- `nava/`: the compiler, runtime and Vite plugin
- `public/nava-starter.zip`: the starter project that visitors download

`npm run build` writes the finished site to `dist/`. It works from any static host or subfolder.
