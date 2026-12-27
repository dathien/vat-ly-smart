import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8')) as {
  version: string;
};

function resolveBuildId(): { version: string; buildId: string; builtAt: string } {
  const version = pkg.version || '0.0.0';
  const builtAt = new Date().toISOString();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.BUILD_ID ||
    '';
  const shortCommit = commit ? commit.slice(0, 12) : '';
  const buildHash = shortCommit || crypto.createHash('sha256').update(`${version}-${builtAt}`).digest('hex').slice(0, 12);
  return {
    version,
    buildId: `${version}-${buildHash}`,
    builtAt,
  };
}

function versionManifestPlugin(meta: { version: string; buildId: string; builtAt: string }): Plugin {
  return {
    name: 'pls-version-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(meta, null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const buildMeta = resolveBuildId();
  const isProd = mode === 'production';

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(isProd ? buildMeta.buildId : `dev-${pkg.version || '0.0.0'}`),
      __APP_VERSION__: JSON.stringify(buildMeta.version),
      __APP_BUILT_AT__: JSON.stringify(isProd ? buildMeta.builtAt : ''),
    },
    plugins: [
      react(),
      tailwindcss(),
      versionManifestPlugin(buildMeta),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: '/',
          name: 'PHYSICS LAB SMART 2026',
          short_name: 'Physics Lab',
          description:
            'Phòng thí nghiệm Vật lý ảo 2D/3D, chương trình Vật lý THPT 10-11-12 GDPT 2018 và hỗ trợ thực hành ngoại tuyến.',
          lang: 'vi',
          theme_color: '#0284c7',
          background_color: '#f8fafc',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['education', 'science', 'utilities'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: false,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/version.json', '**/sw.js', '**/registerSW.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/offline\.html$/,
            /^\/sw\.js$/,
            /^\/workbox-.*\.js$/,
            /^\/registerSW\.js$/,
            /^\/manifest\.webmanifest$/,
            /^\/version\.json$/,
            /^\/assets\//,
          ],
          runtimeCaching: [
            // Luôn lấy mới các tệp điều phối phiên bản và API nội bộ / Firebase
            {
              urlPattern: /^\/(api\/.*|version\.json|sw\.js|registerSW\.js|manifest\.webmanifest)$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern:
                /^https:\/\/(firestore|identitytoolkit|securetoken|firebase|firebaseinstallations)\.googleapis\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/www\.googleapis\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'pls-google-fonts-css-v1',
                expiration: {
                  maxEntries: 15,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'pls-google-fonts-files-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|svg|jpg|jpeg|webp|woff2?)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'pls-static-media-v1',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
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
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/three')) return 'three';
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase';
            if (id.includes('node_modules/mathlive') || id.includes('node_modules/katex')) return 'mathlive';
            if (id.includes('node_modules/xlsx') || id.includes('node_modules/jszip') || id.includes('node_modules/docx')) {
              return 'exportTools';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
