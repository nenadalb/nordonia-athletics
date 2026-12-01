import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves project sites from /<repo-name>/. If you rename the repository, change BASE.
const BASE = '/nordonia-athletics/';

const MANIFEST = {
  id: BASE,
  name: 'Nordonia Knights Athletics',
  short_name: 'Knights',
  description: 'Schedules, scores, rosters and coaches for every Nordonia Knights team.',
  start_url: BASE,
  scope: BASE,
  display: 'standalone',
  background_color: '#052a17',
  theme_color: '#006830',
  lang: 'en-US',
  categories: ['sports', 'education'],
  icons: [
    { src: `${BASE}icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${BASE}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `${BASE}icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Upcoming games', short_name: 'Schedule', url: `${BASE}#teams`, icons: [{ src: `${BASE}icon-192.png`, sizes: '192x192' }] },
  ],
};

// data.json sits next to the code. This copies it into the built site so the app can load it,
// and serves it the same way while running locally.
const shipData = () => ({
  name: 'ship-data',
  configureServer(server) {
    server.middlewares.use(`${BASE}data/data.json`, (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(fs.readFileSync('data.json'));
    });
  },
  closeBundle() {
    fs.mkdirSync('dist/data', { recursive: true });
    fs.copyFileSync('data.json', 'dist/data/data.json');
  },
});

// Makes the site installable on phones: web app manifest, icons and the offline service worker.
const installableApp = () => ({
  name: 'installable-app',
  transformIndexHtml() {
    return [
      { tag: 'link', attrs: { rel: 'manifest', href: `${BASE}manifest.webmanifest` }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${BASE}apple-touch-icon.png` }, injectTo: 'head' },
    ];
  },
  configureServer(server) {
    server.middlewares.use(`${BASE}manifest.webmanifest`, (req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.end(JSON.stringify(MANIFEST));
    });
  },
  closeBundle() {
    fs.mkdirSync('dist', { recursive: true });
    fs.writeFileSync('dist/manifest.webmanifest', JSON.stringify(MANIFEST, null, 2));
    for (const file of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) {
      fs.copyFileSync(file, `dist/${file}`);
    }
    fs.writeFileSync('dist/sw.js', fs.readFileSync('sw.js', 'utf8').replaceAll('__BUILD__', String(Date.now())));
  },
});

export default defineConfig({
  plugins: [react(), shipData(), installableApp()],
  base: BASE,
});
