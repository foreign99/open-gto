import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// Explore shows the solved library when the build has one (scripts/install-library.mjs puts it
// in public/library), and the five old spots otherwise.
const LIBRARY_PRESENT = existsSync(path.resolve(__dirname, 'public/library/current.json'));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __LIBRARY_PRESENT__: JSON.stringify(LIBRARY_PRESENT),
  },
  resolve: {
    alias: {
      '@schema': path.resolve(__dirname, '../schema'),
    },
  },
  server: {
    headers: ISOLATION_HEADERS,
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
  },
  preview: {
    headers: ISOLATION_HEADERS,
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['solver-st', 'solver-mt'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
