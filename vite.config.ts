import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function getThemeImagePrecacheEntries(): Array<{url: string; revision: string}> {
  const dir = path.resolve(__dirname, 'src/assets/images');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort()
    .map((file) => {
      const content = fs.readFileSync(path.join(dir, file));
      const revision = crypto.createHash('md5').update(content).digest('hex');
      return {
        url: `src/assets/images/${file}`,
        revision,
      };
    });
}

export default defineConfig(() => {
  const themePrecacheEntries = getThemeImagePrecacheEntries();

  return {
    base: '/Kelal-Bingo/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeManifestIcons: false,
        manifest: {
          id: '/Kelal-Bingo/',
          name: 'Kelal Bingo — Offline Hall Manager',
          short_name: 'KelalBingo',
          description:
            'Offline-ready 75-ball Bingo caller with signed cartela unlock and coin recharge packages, Amharic voice packs, and printable cards.',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'landscape',
          start_url: '/Kelal-Bingo/',
          scope: '/Kelal-Bingo/',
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
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2,mp3,json}'],
          globIgnores: ['src/assets/images/**', 'assets/aistudio/**'],
          additionalManifestEntries: themePrecacheEntries,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallback: '/Kelal-Bingo/index.html',
          runtimeCaching: [
            {
              urlPattern: /\/assets\/audio\/(nigus|bereket|arada_formal|aradaa|sfx)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'kelal-bingo-voice-packs-cache',
                expiration: {
                  maxEntries: 360,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so subpath URLs like
      // "src/assets/images/..." resolve in production builds.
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
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'icons-vendor';
            }
            if (id.includes('node_modules/qrcode')) {
              return 'qr-vendor';
            }
            if (id.includes('src/data/officialDeck.json')) {
              return 'official-deck';
            }
            return undefined;
          },
        },
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'qrcode',
        'workbox-window',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
