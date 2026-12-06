// PWA: manifesto, registro do service worker e funcionamento offline após a primeira visita.
const { test, expect, pagePath } = require('./fixtures');

test.use({
  serviceWorkers: 'allow',
  // Sem conexão, o navegador registra as falhas de rede dos blocos de mapa no console.
  allowedConsoleErrors: [/ERR_INTERNET_DISCONNECTED|Failed to load resource/]
});

test('manifesto válido e ícones disponíveis', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get('/' + href)).json();
  expect(manifest).toMatchObject({
    name: 'Rotas do Transporte | MVV',
    short_name: 'Rotas MVV',
    lang: 'pt-BR',
    start_url: './',
    display: 'standalone',
    theme_color: '#1D5735',
    background_color: '#f1f1f1'
  });
  expect(manifest.icons.some(icon => icon.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons) {
    const response = await request.get('/' + icon.src);
    expect(response.ok(), icon.src).toBe(true);
    expect(response.headers()['content-type']).toContain(icon.type.split('+')[0]);
  }
});

test('registra o service worker e abre sem conexão após a primeira visita', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Visão geral');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active?.state)).toBe('activated');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Com o service worker no controle, os blocos de mapa vistos passam a ser guardados (cache limitado).
  await page.reload();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('rotas-mvv-mapas-v3')).keys()).length)).toBeGreaterThan(0);

  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys()) for (const req of await (await caches.open(key)).keys()) urls.push(req.url);
    return urls;
  });
  for (const file of ['index.html', 'app.js', 'services.js', 'geo.js', 'style.css', 'leaflet/leaflet.js', 'fonts/primeicons.woff2', 'manifest.webmanifest', 'cabine/van.webp', 'cabine/onibus.webp', 'cabine/poltrona.webp']) {
    expect(cached.some(url => url.endsWith('/' + file)), file).toBe(true);
  }
  // As APIs de endereços e rotas nunca são guardadas pelo service worker.
  expect(cached.filter(url => /nominatim|osrm/.test(url))).toEqual([]);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Visão geral');
  await page.getByRole('navigation', { name: 'Transporte' }).getByRole('link', { name: 'Motoristas' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motoristas');
  await expect(page.getByRole('row', { name: /Marina Santos/ })).toBeVisible();
  // A fonte de ícones e o Leaflet também vêm do cache.
  expect(await page.evaluate(() => document.fonts.check('16px primeicons'))).toBe(true);
  await page.goto(pagePath.mapa);
  await expect(page.locator('#route-map.leaflet-container')).toBeVisible();
  await context.setOffline(false);
});
