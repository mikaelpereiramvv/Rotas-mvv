'use strict';
// Service worker do Rotas MVV: funcionamento offline do aplicativo e cache leve de blocos de mapa.
// Ao alterar qualquer arquivo listado em SHELL, aumente VERSION para que os clientes atualizem o cache.
const VERSION = 'v2';
const PREFIX = 'rotas-mvv-';
const SHELL_CACHE = PREFIX + 'app-' + VERSION;
const TILE_CACHE = PREFIX + 'mapas-' + VERSION;
const SHELL = [
  './',
  'index.html',
  'style.css',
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
  'storage.js',
  'sync.js',
  'dados.js',
  'app.js',
  'pwa.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];
// Blocos de mapa: só guarda o que o usuário já viu (sem download em massa, conforme a política de uso
// dos blocos do OpenStreetMap), com limite de entradas e validade.
const TILE_HOSTS = [/^tile\.openstreetmap\.org$/, /^[a-d]\.basemaps\.cartocdn\.com$/, /^[a-c]\.tile\.opentopomap\.org$/];
const MAX_TILES = 300;
const TILE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const CACHED_AT = 'x-sw-cached-at';
// Nominatim, OSRM e Supabase NUNCA são interceptados: as consultas vão sempre direto à rede.
// O Supabase (sincronização opcional) leva tokens de acesso e dados pessoais: jamais pode ir para o cache.
const NEVER_CACHE = [/\.supabase\.co$/, /^nominatim\.openstreetmap\.org$/, /^router\.project-osrm\.org$/];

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
  if (NEVER_CACHE.some(host => host.test(url.hostname))) return;
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') event.respondWith(networkFirst(event));
    else event.respondWith(staleWhileRevalidate(event));
    return;
  }
  if (url.protocol === 'https:' && TILE_HOSTS.some(host => host.test(url.hostname))) event.respondWith(tile(event));
});

// Páginas: rede primeiro (conteúdo atualizado); sem conexão, usa a cópia guardada.
async function networkFirst(event) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(event.request);
    const page = new URL(event.request.url).pathname;
    if (response.ok && /\/(index\.html)?$/.test(page)) event.waitUntil(cache.put('index.html', response.clone()));
    return response;
  } catch (err) {
    return (await cache.match(event.request, { ignoreSearch: true })) || (await cache.match('index.html')) || Response.error();
  }
}

// Arquivos do próprio site: responde do cache e atualiza em segundo plano.
async function staleWhileRevalidate(event) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(event.request, { ignoreSearch: true });
  const update = fetch(event.request)
    .then(response => {
      if (response.ok && response.type === 'basic') return cache.put(event.request, response.clone()).then(() => response);
      return response;
    });
  if (cached) {
    event.waitUntil(update.catch(() => {}));
    return cached;
  }
  return update;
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
