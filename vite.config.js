import { defineConfig } from 'vite';
import nava from 'nava/vite';

// base './' lets the built site work from any folder, such as GitHub Pages.
export default defineConfig({ base: './', plugins: [nava()] });
