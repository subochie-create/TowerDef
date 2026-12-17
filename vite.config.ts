import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build also works on GitHub Pages subpaths.
  base: './',
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
  },
});
