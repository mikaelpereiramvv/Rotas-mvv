// Fixtures comuns: bloqueia toda a rede externa e falha o teste se houver erros no console.
const base = require('@playwright/test');

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const isLocal = url => LOCAL_HOSTS.has(url.hostname);
const TILE_HOST = /(^tile\.openstreetmap\.org$)|(\.basemaps\.cartocdn\.com$)|(\.tile\.opentopomap\.org$)/;
// PNG transparente de 1×1 para os blocos de mapa.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

const json = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

// Respostas mínimas no formato do Nominatim (jsonv2) e do OSRM.
function mockResponse(url) {
  if (url.hostname === 'nominatim.openstreetmap.org') {
    if (url.pathname.startsWith('/reverse')) {
      return json({ name: '', display_name: 'Rua Simulada, Centro, Arapiraca, Alagoas, Brasil', address: { road: 'Rua Simulada', suburb: 'Centro' } });
    }
    return json([{ lat: '-9.7525', lon: '-36.6612', name: 'Praça Simulada', display_name: 'Praça Simulada, Centro, Arapiraca, Alagoas, Brasil', address: {} }]);
  }
  if (url.hostname === 'router.project-osrm.org') {
    const coords = decodeURIComponent(url.pathname.split('/').pop()).split(';').map(pair => pair.split(',').map(Number));
    return json({ code: 'Ok', routes: [{ distance: 12345, duration: 1500, geometry: { type: 'LineString', coordinates: coords } }] });
  }
  if (TILE_HOST.test(url.hostname)) {
    return { status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG };
  }
  return { status: 204, body: '' };
}

async function blockExternalNetwork(context, log = []) {
  await context.route(url => !isLocal(url), route => {
    const url = new URL(route.request().url());
    log.push(url.href);
    return route.fulfill(mockResponse(url));
  });
}

const test = base.test.extend({
  // Padrões (RegExp) de mensagens de console toleradas em um arquivo de teste.
  allowedConsoleErrors: [[], { option: true }],
  externalRequests: async ({}, use) => { await use([]); },
  context: async ({ context, externalRequests }, use) => {
    await blockExternalNetwork(context, externalRequests);
    await use(context);
  },
  consoleErrors: [async ({ page, allowedConsoleErrors }, use) => {
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(String(err)));
    await use(errors);
    const unexpected = errors.filter(text => !allowedConsoleErrors.some(pattern => pattern.test(text)));
    base.expect(unexpected, 'Erros no console do navegador').toEqual([]);
  }, { auto: true }]
});

const pagePath = {
  painel: '/#/rotas-transporte',
  rotas: '/#/rotas-transporte/consulta',
  mapa: '/#/rotas-transporte/mapa',
  motoristas: '/#/rotas-transporte/cadastros/motoristas',
  passageiros: '/#/rotas-transporte/cadastros/passageiros',
  dados: '/#/rotas-transporte/dados'
};

// Mensagem de confirmação (toast) anunciada em uma região role="status".
const toast = (page, text) => page.getByRole('status').filter({ hasText: text });

module.exports = { test, expect: base.expect, pagePath, toast, isLocal };
