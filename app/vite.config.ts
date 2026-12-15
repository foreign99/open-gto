import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { previewHeaders } from './scripts/site-headers.mjs';
import { generateChartPages } from './scripts/generate-chart-pages.mjs';
import { generateLearningPages } from './scripts/generate-learning-pages.mjs';
import { writeSitemap } from './scripts/sitemap.mjs';
import { TITLE_NAME } from './src/lib/brand';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Vite copies everything under public/ into dist. The old precomputed flop chunks used to live
 * in public/chunks, Explore no longer reads them, and a local copy of that folder must not ship.
 */
function dropOldChunks(): Plugin {
  return {
    name: 'drop-old-chunks',
    apply: 'build',
    closeBundle() {
      rmSync(path.resolve(__dirname, 'dist/chunks'), { recursive: true, force: true });
    },
  };
}

/** Puts the same product name in the static page title that the app puts in the tab title, so a beta shows "Beta" before the app loads. */
function pageTitle(): Plugin {
  return {
    name: 'page-title',
    transformIndexHtml: (html) => html.replaceAll('%TITLE_NAME%', TITLE_NAME),
  };
}

/** Generates static /charts/ and /learn-poker/ HTML pages, then writes dist/sitemap.xml. */
function generateStaticSeoPages(): Plugin {
  return {
    name: 'generate-static-seo-pages',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      generateChartPages(distDir);
      generateLearningPages(distDir);
      writeSitemap(distDir);
    },
  };
}

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react(), tailwindcss(), pageTitle(), dropOldChunks(), generateStaticSeoPages()],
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
  // The preview sends the live site's headers from public/_headers, CSP included, so the
  // Playwright suite fails on anything the live CSP would block.
  preview: {
    headers: previewHeaders(path.resolve(__dirname, 'public/_headers')),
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
