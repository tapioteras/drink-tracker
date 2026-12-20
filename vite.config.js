import { defineConfig } from 'vite';

// GitHub Pages serves the app at /drink-tracker/; override with BASE=/ for Firebase Hosting.
export default defineConfig({
  base: process.env.BASE ?? '/drink-tracker/',
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },  // firebase chunk is lazy-loaded
});
