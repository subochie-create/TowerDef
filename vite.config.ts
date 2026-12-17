import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build also works on GitHub Pages subpaths.
  base: './',
  server: {
    // Listen on all interfaces (0.0.0.0) so the game is reachable via
    // localhost AND any LAN address, e.g. http://192.168.50.50:5173
    host: true,
    port: 5173,
    open: false,
    // Allow LAN access by IP/hostname (Vite's host-header check).
    allowedHosts: ['localhost', '192.168.50.50'],
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: ['localhost', '192.168.50.50'],
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    // Split the heavy engine out for better caching; it legitimately exceeds
    // the default 500 kB advisory, so raise the limit for the vendor chunk.
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
});
