import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };

// Extra hostnames permitted by the dev/preview servers (comma-separated env var),
// e.g. VITE_ALLOWED_HOSTS=mygame.local,towerdef.internal
// IP-literal Host headers (e.g. http://192.168.x.x:5173) are allowed by Vite
// by default, so LAN access needs no hardcoded entries here.
const allowedHosts = (process.env.VITE_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build also works on GitHub Pages subpaths.
  base: './',
  // Build-time app version (menu footer + runtime update check).
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    // Listen on all interfaces (0.0.0.0) so the game is reachable via
    // localhost AND any LAN address: http://<your-lan-ip>:5173
    host: true,
    port: 5173,
    open: false,
    allowedHosts,
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts,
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
  test: {
    // phaser's package `main` points at its src build, which requires
    // browser-only dev deps (phaser3spectorjs) at import time; tests and the
    // jsdom scene-flow harness get the shipped UMD bundle instead.
    alias: {
      phaser: 'phaser/dist/phaser.js',
    },
    // canvas-2d feature gate for the jsdom scene-flow harness (see file)
    setupFiles: ['./tests/setup-canvas.ts'],
  },
});
