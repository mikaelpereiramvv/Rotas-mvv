// Testes de fumaça das principais telas e fluxos (dados de demonstração, rede externa bloqueada).
const { test, expect, pagePath, toast } = require('./fixtures');

const nav = page => page.getByRole('navigation', { name: 'Transporte' });
const heading = page => page.getByRole('heading', { level: 1 });

test('carrega a visão geral sem erros no console', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Rotas do Transporte | MVV');
  await expect(heading(page)).toHaveText('Visão geral');
  await expect(page.getByRole('link', { name: 'Visão geral' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#route-map .leaflet-marker-icon').first()).toBeVisible();
});

test('navega pelas 6 páginas pelo menu e pelo histórico', async ({ page }) => {
  await page.goto('/');
  const pages = [
    ['Ocupação', 'Ocupação das rotas', '/#/rotas-transporte/ocupacao'],
    ['Rotas', 'Rotas', pagePath.rotas],
    ['Mapa de rotas', 'Mapa de rotas', pagePath.mapa],
    ['Motoristas', 'Motoristas', pagePath.motoristas],
    ['Passageiros', 'Passageiros', pagePath.passageiros],
    ['Visão geral', 'Visão geral', pagePath.painel]
  ];
  for (const [link, title, path] of pages) {
    await nav(page).getByRole('link', { name: link, exact: true }).click();
    await expect(heading(page)).toHaveText(title);
    await expect(page).toHaveURL(new RegExp(path.replace('/', '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
    await expect(nav(page).getByRole('link', { name: link, exact: true })).toHaveAttribute('aria-current', 'page');
  }
  await page.goBack();
  await expect(heading(page)).toHaveText('Passageiros');
  await page.goto(pagePath.mapa);
  await expect(heading(page)).toHaveText('Mapa de rotas');
});

test('cartões de resumo mostram os totais e filtram a consulta', async ({ page }) => {
  await page.goto('/');
  const card = name => page.getByRole('button', { name: new RegExp('^' + name) });
  await expect(card('Rotas ativas')).toContainText('3');
  await expect(card('Rotas ativas')).toContainText('4 rotas cadastradas');
  await expect(card('Motoristas ativos')).toContainText('5 motoristas cadastrados');
  await expect(card('Passageiros ativos')).toContainText('8 vinculados a rotas');
  await expect(card('Paradas ativas')).toContainText('12');

  await card('Rotas ativas').click();
  await expect(heading(page)).toHaveText('Rotas');
  await expect(page.getByLabel('Status')).toHaveValue('Ativa');
  await expect(page.getByText('3 registros · Página 1 de 1')).toBeVisible();
});

test('cadastra um motorista e exibe confirmação e linha na tabela', async ({ page }) => {
  await page.goto(pagePath.motoristas);
  await page.getByRole('button', { name: 'Cadastrar motorista' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cadastrar motorista' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Nome *' }).fill('Carla Teste');
  await dialog.getByRole('combobox', { name: 'Categoria da CNH *' }).selectOption('D');
  await dialog.getByRole('textbox', { name: 'Telefone' }).fill('(82) 90000-0199');
  await dialog.getByRole('button', { name: 'Salvar motorista' }).click();

  await expect(dialog).toBeHidden();
  await expect(toast(page, 'Motorista salvo com sucesso.')).toBeVisible();
  const row = page.getByRole('row', { name: /Carla Teste/ });
  await expect(row).toContainText('(82) 90000-0199');
  await expect(page.getByText('6 registros')).toBeVisible();

  // Persistência no armazenamento local do navegador.
  await page.reload();
  await expect(page.getByRole('row', { name: /Carla Teste/ })).toBeVisible();
});

test('filtra a consulta pela busca, sem diferenciar acentos', async ({ page }) => {
  await page.goto(pagePath.motoristas);
  const search = page.getByRole('searchbox', { name: 'Buscar' });
  await search.fill('patricia');
  await page.getByRole('button', { name: 'Pesquisar' }).click();
  await expect(page.getByText('1 registro · Página 1 de 1')).toBeVisible();
  await expect(page.getByRole('row', { name: /Patrícia Melo/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /André Lima/ })).toHaveCount(0);

  await search.fill('nenhum-motorista');
  await search.press('Enter');
  await expect(page.getByText('Nenhum registro encontrado para os filtros informados.')).toBeVisible();

  await page.getByRole('button', { name: 'Limpar' }).click();
  await expect(page.getByText('5 registros · Página 1 de 1')).toBeVisible();
});

test('cadastra uma rota com duas paradas informadas por coordenadas', async ({ page }) => {
  await page.goto(pagePath.rotas);
  await page.getByRole('button', { name: 'Cadastrar rota' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cadastrar rota' });
  await dialog.getByRole('textbox', { name: 'Nome *' }).fill('Rota de Teste');
  await dialog.getByRole('combobox', { name: 'Motorista *' }).selectOption({ label: 'André Lima' });
  await dialog.getByLabel('Horário de saída *').fill('07:15');
  await dialog.getByRole('combobox', { name: 'Turno *' }).selectOption('Manhã');
  await dialog.getByRole('textbox', { name: 'Veículo *' }).fill('Van 05');
  await dialog.getByRole('spinbutton', { name: 'Capacidade de passageiros *' }).fill('15');

  const addStop = async (lat, lng) => {
    await dialog.getByRole('spinbutton', { name: 'Latitude' }).fill(String(lat));
    await dialog.getByRole('spinbutton', { name: 'Longitude' }).fill(String(lng));
    await dialog.getByRole('button', { name: 'Aplicar coordenadas' }).click();
  };
  await addStop(-9.7525, -36.6612);
  // O nome é sugerido pela geocodificação reversa (Nominatim simulado).
  await expect(dialog.getByRole('textbox', { name: 'Nome da parada 1' })).toHaveValue('Rua Simulada, Centro');
  await addStop(-9.65, -36.73);
  const second = dialog.getByRole('textbox', { name: 'Nome da parada 2' });
  await expect(second).toHaveValue('Rua Simulada, Centro');
  await second.fill('Portaria de Teste');
  await expect(dialog.getByText('-9.75250, -36.66120')).toBeVisible();

  // Traçado pelas ruas com OSRM simulado.
  await dialog.getByRole('button', { name: 'Traçar pelas ruas' }).click();
  await expect(dialog.getByText('Percurso pelas ruas: 12,3 km · cerca de 25 min.')).toBeVisible();

  await dialog.getByRole('button', { name: 'Salvar rota' }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, 'Rota salva com sucesso.')).toBeVisible();
  const row = page.getByRole('row', { name: /Rota de Teste/ });
  await expect(row).toContainText('ROT-000005');
  await expect(row).toContainText('07:15');
  await expect(row).toContainText('0 / 15');
  await expect(row).toContainText('Planejada');
});

test('exibe o detalhe de uma rota na página do mapa', async ({ page }) => {
  await page.goto(pagePath.rotas);
  await page.getByRole('button', { name: 'Ver no mapa: Arapiraca · Unidade MVV' }).click();
  await expect(heading(page)).toHaveText('Mapa de rotas');
  await expect(page.getByRole('combobox', { name: 'Itinerário' })).toHaveValue('r1');
  await expect(page.getByRole('heading', { level: 2, name: 'Arapiraca · Unidade MVV' })).toBeVisible();
  await expect(page.getByText('Ocupação 3 de 32 vagas')).toBeVisible();
  await expect(page.getByText('Motorista André Lima')).toBeVisible();
  const stops = page.locator('ol.itinerary > li');
  await expect(stops).toHaveCount(4);
  await expect(stops.first()).toContainText('Terminal Arapiraca');
  await expect(stops.first()).toContainText('1 passageiro embarca nesta parada');
  await expect(stops.first().getByRole('link', { name: 'Google Maps' })).toHaveAttribute('href', /destination=-9\.7525,-36\.6612/);
  await expect(page.getByRole('button', { name: 'Compartilhar itinerário' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exportar GPX' })).toBeVisible();
  await expect(page.locator('#route-map .geo-stop')).toHaveCount(4);

  await page.getByRole('combobox', { name: 'Itinerário' }).selectOption({ label: 'Todas as rotas' });
  await expect(page.getByRole('heading', { level: 2, name: 'Itinerários cadastrados' })).toBeVisible();
});

test('exclusão pede confirmação, permite voltar e desvincula passageiros', async ({ page }) => {
  await page.goto(pagePath.rotas);
  await page.getByRole('button', { name: 'Editar rota: Arapiraca · Unidade MVV' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar rota' });
  await dialog.getByRole('button', { name: 'Excluir', exact: true }).click();
  const question = dialog.getByRole('alert').filter({ hasText: 'Excluir a rota' });
  await expect(question).toHaveText('Excluir a rota “Arapiraca · Unidade MVV”? 3 pessoas perderão o vínculo com esta rota. Esta ação não pode ser desfeita.');

  // Voltar cancela a exclusão.
  await dialog.getByRole('button', { name: 'Voltar' }).click();
  await expect(question).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Salvar rota' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Excluir', exact: true }).click();
  await dialog.getByRole('button', { name: 'Excluir rota' }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, 'Rota excluída com sucesso. 3 passageiros desvinculados.')).toBeVisible();
  await expect(page.getByRole('row', { name: /Arapiraca · Unidade MVV/ })).toHaveCount(0);
  await expect(page.getByText('3 registros')).toBeVisible();
});

test('impede excluir motorista atribuído a uma rota', async ({ page }) => {
  await page.goto(pagePath.motoristas);
  await page.getByRole('button', { name: 'Editar motorista: André Lima' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar motorista' });
  await dialog.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Não é possível excluir este motorista');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
});

test('preserva os embarques ao cancelar a remoção de uma parada vinculada', async ({ page }) => {
  await page.goto(pagePath.rotas);
  await page.getByRole('button', { name: 'Editar rota: Arapiraca · Unidade MVV', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Remover parada 1', exact: true }).click();
  await expect(dialog.getByText(/sem parada de embarque/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(dialog.getByRole('textbox', { name: 'Nome da parada 1', exact: true })).toHaveValue('Terminal Arapiraca');
});

test('reserva ida e volta em veículos diferentes no mesmo ponto residencial', async ({ page }) => {
  await page.goto('/#/rotas-transporte/ocupacao');
  await page.getByRole('button', { name: /Arapiraca · Unidade MVV/ }).first().click();
  await page.getByRole('button', { name: 'Poltrona 04 · livre', exact: true }).click();
  await page.getByRole('button', { name: 'Vincular à poltrona 4' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Nome *', { exact: true }).fill('Pessoa de Teste');
  await modal.getByLabel('Setor *').fill('Estágio');
  const trip = modal.locator('[data-travel]');
  await trip.nth(0).locator('[name=parada]').selectOption('r1-4');
  await trip.nth(0).getByLabel('Sentido').selectOption('Ida');
  await modal.getByRole('button', { name: 'Adicionar viagem' }).click();
  await trip.nth(1).locator('[name=rota]').selectOption('r2');
  await expect(trip.nth(1).locator('[name=parada]')).toHaveValue('r2-4');
  await trip.nth(1).getByLabel('Sentido').selectOption('Volta');
  await trip.nth(1).locator('[name=parada]').selectOption('r2-1');
  await modal.getByRole('button', { name: 'Salvar passageiro' }).click();
  await expect(modal.getByRole('alert').filter({ hasText: 'mesma parada residencial' })).toBeVisible();
  await trip.nth(1).locator('[name=parada]').selectOption('r2-4');
  await modal.getByRole('button', { name: 'Salvar passageiro' }).click();
  await expect(page.getByRole('button', { name: 'Poltrona 04 · Pessoa de Teste', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Craíbas · Unidade MVV/ }).first().click();
  await expect(page.getByRole('button', { name: 'Poltrona 04 · Pessoa de Teste', exact: true })).toBeVisible();
  await page.locator('#nearby-stop').selectOption('r2-4');
  await expect(page.locator('.alternatives').getByText('Arapiraca · Unidade MVV', {exact:true})).toBeVisible();
});

test('cabine e simulação de apoio respeitam o tamanho do grupo e o horário', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/#/rotas-transporte/ocupacao');
  await page.locator('[data-occupied-route="r2"]').click();
  await expect(page.locator('.seat')).toHaveCount(20);
  await expect(page.locator('.vehicle-frame.coach')).toBeVisible();
  await page.getByText('Lista de passageiros por parada · 3').click();
  await expect(page.locator('.trip-manifest section').filter({ hasText:'Parada a definir' })).toContainText('Felipe Gomes');
  await expect(page.locator('.trip-manifest section').filter({ hasText:'Praça de Craíbas' })).toContainText('Daniel Silva');
  await page.locator('#nearby-stop').selectOption('r2-4');
  const results = page.locator('.alternatives li');
  await expect(results.filter({ hasText: 'Arapiraca' })).toContainText('30 min');
  await page.getByLabel('Pessoas sem vaga').fill('100');
  await page.getByRole('button', { name: 'Buscar apoio' }).click();
  await expect(results).toHaveCount(0);
  await page.getByLabel('Pessoas sem vaga').fill('2');
  await page.getByLabel('Diferença entre saídas').selectOption('15');
  await page.getByRole('button', { name: 'Buscar apoio' }).click();
  await expect(results).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('centraliza uma parada e abre a cabine da mesma rota no celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(pagePath.rotas);
  await page.locator('[data-view="r1"]').click();
  await page.locator('[data-point="1"]').click();
  await expect(page.locator('.leaflet-popup-content')).toContainText('Ponto Primavera');
  await page.getByRole('button', { name: 'Ampliar mapa' }).click();
  await expect(page.locator('.mvv-expanded')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mvv-expanded')).toHaveCount(0);
  await page.locator('[data-cabin="r1"]').click();
  await expect(page.locator('.seat-head')).toContainText('Arapiraca');
  await expect(page.locator('.seat')).toHaveCount(32);
  const height = await page.locator('.vehicle').evaluate(el => el.offsetHeight);
  await page.getByRole('button', { name: 'Vista compacta' }).click();
  expect(await page.locator('.vehicle').evaluate(el => el.offsetHeight)).toBeLessThan(height);
  await page.getByRole('button', { name: 'Destacar livres' }).click();
  await page.locator('[data-free-seat="4"]').click();
  await expect(page.locator('#seat-assign')).toBeVisible();
  await expect(page.locator('.seat[aria-pressed=true]')).toHaveAttribute('data-free-seat', '4');
});
