/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';

const PAGES_BASE_DEFAULT = '/hold-the-night-v2/';

/**
 * Writes `sw.js` next to the build. It caches every built file the first time the page loads,
 * so the game and the leaderboard open again with no network, even after a reload.
 */
function offlineWorker(): Plugin {
  let base = '/';
  return {
    name: 'htn-offline-worker',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((name) => name !== 'sw.js');
      const urls = [base, `${base}leaderboard/`, ...files.map((name) => `${base}${name}`)];
      const version = files
        .filter((name) => name.startsWith('assets/'))
        .sort()
        .join('|');
      let hash = 5381;
      for (let index = 0; index < version.length; index += 1) {
        hash = (Math.imul(hash, 33) ^ version.charCodeAt(index)) >>> 0;
      }
      const source = `const CACHE = 'htn-${hash.toString(36)}';
const URLS = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(URLS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches
      .match(event.request, { ignoreSearch: true, ignoreVary: true })
      .then((cached) => cached || fetch(event.request)),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'HTN_');
  const base = mode === 'pages' ? (env['HTN_BASE'] ?? PAGES_BASE_DEFAULT) : '/';
  return {
    base,
    plugins: [offlineWorker()],
    build: {
      target: 'es2022',
      rollupOptions: {
        input: {
          main: 'index.html',
          leaderboard: 'leaderboard/index.html',
        },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
