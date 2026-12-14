import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Public base path. "/" locally; "/<repo>/" on GitHub Pages (set ONIRIA_BASE in the workflow).
const rawBase = process.env.ONIRIA_BASE || '/';
const BASE = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
const escapedBase = BASE.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export default defineConfig(() => {
  return {
    base: BASE,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'favicon.ico',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: BASE,
          name: 'ONIRIA — The Dream Archive',
          short_name: 'ONIRIA',
          description: 'Un universo construido mientras duermes. Archivo personal y estudio creativo de recuerdos oníricos. Funciona sin servicios externos.',
          theme_color: '#06070d',
          background_color: '#06070d',
          display: 'standalone',
          orientation: 'any',
          start_url: BASE,
          scope: BASE,
          lang: 'es',
          categories: ['lifestyle', 'productivity', 'entertainment'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // App shell (JS/CSS/HTML/fonts/icons) is precached so ONIRIA opens without internet.
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,jpg,woff,woff2}'],
          // The ONNX Runtime WASM binary (~12 MB) is NOT precached: it is downloaded the first
          // time a neural voice is installed or used (same origin only) and then kept offline.
          globIgnores: ['**/*.wasm'],
          navigateFallback: `${BASE}index.html`,
          navigateFallbackDenylist: [new RegExp(`^${escapedBase}api/`), new RegExp(`^${escapedBase}voices/`)],
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('.wasm'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'fer-neural-runtime',
                expiration: { maxEntries: 4 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Set DISABLE_HMR=true to turn off HMR and file watching (useful while an agent edits files).
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
