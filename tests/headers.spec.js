// Cabeçalhos de segurança: netlify.toml e dist/_headers devem ser iguais, e a CSP não pode quebrar o app.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, pagePath, isLocal } = require('./fixtures');

const root = path.join(__dirname, '..');

// Leitura simples dos dois formatos (suficiente para os arquivos deste repositório).
function netlifyHeaders() {
  const rules = {};
  let current = null;
  for (const line of fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8').split('\n')) {
    const forMatch = line.match(/^\s*for\s*=\s*"(.+)"/);
    if (forMatch) { current = rules[forMatch[1]] = {}; continue; }
    if (/^\s*\[/.test(line) && !/headers\.values/.test(line)) { if (!/\[\[headers\]\]/.test(line)) current = null; continue; }
    const value = line.match(/^\s*([A-Za-z-]+)\s*=\s*"(.*)"\s*$/);
    if (current && value) current[value[1].toLowerCase()] = value[2];
  }
  return rules;
}
function cloudflareHeaders() {
  const rules = {};
  let current = null;
  for (const line of fs.readFileSync(path.join(root, 'dist', '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { current = rules[line.trim()] = {}; continue; }
    const index = line.indexOf(':');
    current[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim();
  }
  return rules;
}

test('netlify.toml e dist/_headers definem os mesmos cabeçalhos', () => {
  const netlify = netlifyHeaders();
  expect(Object.keys(netlify)).toEqual(['/*', '/sw.js', '/manifest.webmanifest']);
  expect(cloudflareHeaders()).toEqual(netlify);
  const csp = netlify['/*']['content-security-policy'];
  for (const host of ['tile.openstreetmap.org', '*.basemaps.cartocdn.com', '*.tile.opentopomap.org', 'nominatim.openstreetmap.org', 'router.project-osrm.org', '*.supabase.co']) {
    expect(csp).toContain('https://' + host);
  }
  expect(csp).toContain("script-src 'self';");
});

test.describe('com a Content-Security-Policy de produção', () => {
  const headers = netlifyHeaders()['/*'];

  test.beforeEach(async ({ context }) => {
    // Aplica os cabeçalhos de produção às respostas do servidor local.
    await context.route(url => isLocal(url), async route => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
    });
    await context.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', e => window.__cspViolations.push(e.violatedDirective + ' ' + e.blockedURI));
    });
  });

  test('não bloqueia mapas, busca de endereços, traçado nem estilos', async ({ page, externalRequests }) => {
    await page.goto('/');
    await expect(page.locator('#route-map .leaflet-tile-loaded').first()).toBeAttached();
    await page.goto(pagePath.mapa);
    await page.getByRole('combobox', { name: 'Itinerário' }).selectOption({ label: 'Arapiraca · Unidade MVV' });
    await expect(page.getByRole('heading', { level: 2, name: 'Arapiraca · Unidade MVV' })).toBeVisible();

    // Troca de camada (CARTO e OpenTopoMap).
    await page.locator('#route-map .leaflet-control-layers').hover();
    await page.getByRole('radio', { name: 'Relevo (OpenTopoMap)' }).check();
    await page.getByRole('radio', { name: 'Claro (CARTO Positron)' }).check();
    await expect.poll(() => externalRequests.some(url => url.includes('opentopomap.org'))).toBe(true);
    await expect.poll(() => externalRequests.some(url => url.includes('basemaps.cartocdn.com'))).toBe(true);

    await page.getByRole('button', { name: 'Editar rota' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar rota' });
    await dialog.getByRole('searchbox', { name: 'Buscar endereço ou local' }).fill('Praça Simulada');
    await dialog.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(dialog.getByText('1 resultado encontrado')).toBeVisible();
    await dialog.getByRole('button', { name: 'Traçar pelas ruas' }).click();
    await expect(dialog.getByText(/Percurso pelas ruas: 12,3 km/)).toBeVisible();

    expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
    expect(externalRequests.some(url => url.startsWith('https://nominatim.openstreetmap.org/search'))).toBe(true);
    expect(externalRequests.some(url => url.startsWith('https://router.project-osrm.org/route'))).toBe(true);
  });
});
