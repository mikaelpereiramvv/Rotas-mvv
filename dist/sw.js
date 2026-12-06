'use strict';
// Service worker do Rotas MVV: funcionamento offline do aplicativo e cache leve de blocos de mapa.
// A publicação incorpora o identificador da versão. Para testes locais, altere VERSION ao trocar os arquivos do SHELL.
const VERSION = 'v6';
const PREFIX = 'rotas-mvv-';
const SHELL_CACHE = PREFIX + 'app-' + (self.ROTAS_PAGES_REVISION || VERSION);
const TILE_CACHE = PREFIX + 'mapas-v3';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'cabine/van.webp',
  'cabine/onibus.webp',
  'cabine/poltrona.webp',
  'primeicons.css',
  'fonts/primeicons.woff2',
  'leaflet/leaflet.css',
  'leaflet/leaflet.js',
  'leaflet/images/layers.png',
  'leaflet/images/layers-2x.png',
  'leaflet/images/marker-icon.png',
  'leaflet/images/marker-icon-2x.png',
  'leaflet/images/marker-shadow.png',
  'geo.js',
  'services.js',
  'app.js',
  'pwa.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
].map(path => {
  if (self.ROTAS_PAGES_REVISION && !['./', 'index.html', 'manifest.webmanifest'].includes(path)) return 'dist/' + path;
  return path;
});
// Blocos de mapa: só guarda o que o usuário já viu (sem download em massa, conforme a política de uso
// dos blocos do OpenStreetMap), com limite de entradas e validade.
const TILE_HOSTS = [/^tile\.openstreetmap\.org$/, /^[a-d]\.basemaps\.cartocdn\.com$/, /^[a-c]\.tile\.opentopomap\.org$/];
const MAX_TILES = 300;
const TILE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const CACHED_AT = 'x-sw-cached-at';
// Nominatim e OSRM NUNCA são interceptados: as consultas vão sempre direto à rede.

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL.map(path => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  const keep = new Set([SHELL_CACHE, TILE_CACHE]);
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && !keep.has(key)).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    const resource = url.origin + url.pathname;
    if (!SHELL.some(path => new URL(path, self.registration.scope).href === resource)) return;
    event.respondWith(serveShell(request));
    return;
  }
  if (url.protocol === 'https:' && TILE_HOSTS.some(host => host.test(url.hostname))) event.respondWith(tile(event));
});

// O HTML e os arquivos vêm da mesma versão instalada. Um novo worker só assume
// depois de baixar o próximo conjunto completo de arquivos.
async function serveShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const key = request.mode === 'navigate' ? 'index.html' : request;
  return (await cache.match(key, { ignoreSearch: true })) || fetch(request);
}

// Blocos de mapa: cache primeiro, com validade de 7 dias e no máximo MAX_TILES entradas.
async function tile(event) {
  const { request } = event;
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request.url);
  const fresh = cached && Date.now() - Number(cached.headers.get(CACHED_AT) || 0) < TILE_MAX_AGE;
  if (fresh) return cached;
  try {
    // Busca em modo CORS para obter uma resposta legível (os servidores de blocos permitem) e evitar
    // guardar respostas opacas, que ocupam muito espaço na cota do navegador.
    const response = await fetch(request.url, { mode: 'cors', credentials: 'omit', referrer: request.referrer, referrerPolicy: request.referrerPolicy });
    if (response.ok) event.waitUntil(storeTile(cache, request.url, response.clone()));
    return response;
  } catch (err) {
    if (cached) return cached;
    return fetch(request);
  }
}

async function storeTile(cache, url, response) {
  const headers = new Headers(response.headers);
  headers.set(CACHED_AT, String(Date.now()));
  await cache.put(url, new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers }));
  const keys = await cache.keys();
  // cache.keys() devolve as entradas na ordem de inserção: remove as mais antigas.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_TILES)).map(key => cache.delete(key)));
}
