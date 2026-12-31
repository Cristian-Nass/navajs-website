import { defineConfig } from 'vite';
import nava from 'navajs/vite';

// base './' lets the built site work from any folder, such as GitHub Pages.
export default defineConfig({ base: './', plugins: [nava()] });
