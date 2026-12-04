// Página "Backup e dados": backup JSON, importação com validação, CSV, demonstração e sincronização
// com o Supabase (API REST simulada: nenhuma requisição sai da máquina).
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, pagePath, toast, isLocal } = require('./fixtures');

const heading = page => page.getByRole('heading', { level: 1 });
const SUPABASE = 'https://teste.supabase.co';
const KEY = 'sb_publishable_chave-de-teste';

async function download(page, buttonName) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: buttonName }).click()]);
  return { name: file.suggestedFilename(), bytes: fs.readFileSync(await file.path()) };
}
const importFile = (page, name, content, mimeType = 'application/json') =>
  page.getByLabel('Importar backup (JSON)').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(content) ? content : Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) });

// Backup pequeno e válido usado em vários testes.
const smallBackup = (extra = {}) => ({
  app: 'rotas-mvv', version: 2, exportedAt: '2026-11-30T15:00:00.000Z',
  motoristas: [{ id: 'mx', nome: 'Motorista Importado', cnh: 'D', telefone: '', status: 'Ativo' }, { id: 'my', nome: 'Outro Motorista', cnh: 'E', telefone: '', status: 'Inativo' }],
  rotas: [{ id: 'rx', codigo: 'ROT-000010', nome: 'Rota Importada', motorista: 'mx', saida: '06:00', turno: 'Manhã', veiculo: 'Van 10', vagas: 10, status: 'Ativa',
    pontos: [{ id: 'sx1', nome: 'Parada A', lat: -9.7, lng: -36.6 }, { id: 'sx2', nome: 'Parada B', lat: -9.65, lng: -36.73 }], tracado: [], distanciaKm: 12.34, duracaoMin: 25 }],
  passageiros: [{ id: 'px', nome: 'Passageira Importada', setor: 'Operações', rota: 'rx', parada: 'sx2', status: 'Ativo' }],
  ...extra
});

test.describe('backup em JSON', () => {
  test('exporta o banco completo com versão e data', async ({ page }) => {
    await page.goto(pagePath.dados);
    await expect(heading(page)).toHaveText('Backup e dados');
    await expect(page.getByText('Neste navegador: 4 rotas, 5 motoristas e 8 passageiros.')).toBeVisible();
    const { name, bytes } = await download(page, 'Exportar backup (JSON)');
    expect(name).toMatch(/^rotas-mvv-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const backup = JSON.parse(bytes.toString('utf8'));
    expect(backup).toMatchObject({ app: 'rotas-mvv', version: 2 });
    expect(Date.parse(backup.exportedAt)).toBeGreaterThan(Date.now() - 60_000);
    expect([backup.rotas.length, backup.motoristas.length, backup.passageiros.length]).toEqual([4, 5, 8]);
    expect(backup.rotas[0].pontos[0]).toMatchObject({ id: 'r1-1', nome: 'Terminal Arapiraca' });
    await expect(toast(page, 'Backup gerado com 4 rotas, 5 motoristas e 8 passageiros.')).toBeVisible();
  });

  test('importa um backup válido depois de mostrar o resumo e pedir confirmação', async ({ page }) => {
    await page.goto(pagePath.dados);
    await importFile(page, 'backup.json', smallBackup());
    const question = page.getByRole('alert').filter({ hasText: 'backup.json' });
    await expect(question).toContainText('contém 1 rota, 2 motoristas e 1 passageiro');
    await expect(question).toContainText('vai substituir todos os cadastros deste navegador (4 rotas, 5 motoristas e 8 passageiros)');

    // Cancelar não altera nada.
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(question).toBeHidden();
    await expect(page.getByText('Neste navegador: 4 rotas, 5 motoristas e 8 passageiros.')).toBeVisible();

    await importFile(page, 'backup.json', smallBackup());
    await page.getByRole('button', { name: 'Substituir dados' }).click();
    await expect(toast(page, 'Backup importado: 1 rota, 2 motoristas e 1 passageiro.')).toBeVisible();
    await expect(page.getByText('Neste navegador: 1 rota, 2 motoristas e 1 passageiro.')).toBeVisible();

    await page.reload();
    await page.goto(pagePath.passageiros);
    const row = page.getByRole('row', { name: /Passageira Importada/ });
    await expect(row).toContainText('Rota Importada');
    await expect(row).toContainText('Parada B');
  });

  test('migra backups da versão 1 e neutraliza identificadores maliciosos', async ({ page }) => {
    await page.goto(pagePath.dados);
    const evil = '"><img src=x id=injetado>';
    await importFile(page, 'antigo.json', {
      version: 1,
      motoristas: [{ id: 'm1', nome: 'Motorista Antigo', cnh: 'D', status: 'Ativo' }],
      rotas: [{ id: evil, codigo: 'ROT-000001', nome: 'Rota Antiga', motorista: 'm1', saida: '05:00', turno: 'Manhã', veiculo: 'Ônibus', vagas: 30, status: 'Ativa', pontos: [{ nome: 'Ponto 1', x: 10, y: 20 }, { nome: 'Ponto 2', x: 30, y: 40 }] }],
      passageiros: [{ id: 'p1', nome: 'Pessoa Antiga', setor: 'TI', rota: evil, status: 'Ativo' }, { id: 'p1', nome: 'Duplicada', setor: 'TI', status: 'Ativo' }]
    });
    await expect(page.getByRole('alert').filter({ hasText: 'antigo.json' })).toContainText('1 rota, 1 motorista e 1 passageiro');
    await page.getByRole('button', { name: 'Substituir dados' }).click();
    await page.goto(pagePath.rotas);
    await expect(page.getByRole('row', { name: /Rota Antiga/ })).toContainText('1 / 30');
    await expect(page.locator('#injetado')).toHaveCount(0);
    await page.getByRole('button', { name: 'Editar rota: Rota Antiga' }).click();
    await expect(page.getByRole('dialog', { name: 'Editar rota' })).toBeVisible();
  });

  test('recusa arquivos inválidos com mensagens claras', async ({ page }) => {
    await page.goto(pagePath.dados);
    const error = page.locator('#import-error');
    const cases = [
      ['texto.json', 'isto não é json', 'O arquivo não é um JSON válido'],
      ['vazio.json', '', 'O arquivo está vazio.'],
      ['lista.json', { motoristas: [] }, 'O backup não tem as listas de motoristas, rotas e passageiros esperadas.'],
      ['outro.json', { app: 'outro-app', motoristas: [], rotas: [], passageiros: [] }, 'Este arquivo não é um backup do Rotas MVV.'],
      ['futuro.json', smallBackup({ version: 99 }), 'versão mais nova do aplicativo (versão 99)'],
      ['planilha.csv', 'a;b', 'Selecione um arquivo .json', 'text/csv'],
      ['grande.json', Buffer.alloc(5 * 1024 * 1024 + 10, 32), 'o limite é 5 MB']
    ];
    for (const [name, content, message, mime] of cases) {
      await importFile(page, name, content, mime);
      await expect(error, name).toContainText(message);
      await expect(page.getByRole('button', { name: 'Substituir dados' })).toHaveCount(0);
    }
    await expect(error).toContainText('Não foi possível importar:');
    await expect(page.getByText('Neste navegador: 4 rotas, 5 motoristas e 8 passageiros.')).toBeVisible();
  });
});

test('exporta CSV com BOM, ponto e vírgula e proteção contra fórmulas', async ({ page }) => {
  await page.goto(pagePath.dados);
  const backup = smallBackup();
  backup.motoristas[0] = { ...backup.motoristas[0], nome: '=HYPERLINK("http://exemplo.invalid";"clique")', telefone: '+55 82 90000-0000' };
  backup.motoristas[1] = { ...backup.motoristas[1], nome: 'Silva; José "Zé"', telefone: '@SOMA(1)' };
  backup.passageiros[0] = { ...backup.passageiros[0], setor: '-2+3' };
  await importFile(page, 'csv.json', backup);
  await page.getByRole('button', { name: 'Substituir dados' }).click();

  const motoristas = await download(page, 'Exportar CSV de motoristas');
  expect(motoristas.name).toMatch(/^rotas-mvv-motoristas-\d{4}-\d{2}-\d{2}\.csv$/);
  expect([...motoristas.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const lines = motoristas.bytes.toString('utf8').slice(1).split('\r\n');
  expect(lines[0]).toBe('Nome;Categoria da CNH;Telefone;Status');
  expect(lines[1]).toBe('"\'=HYPERLINK(""http://exemplo.invalid"";""clique"")";D;\'+55 82 90000-0000;Ativo');
  expect(lines[2]).toBe('"Silva; José ""Zé""";E;\'@SOMA(1);Inativo');
  expect(lines[3]).toBe('');

  const passageiros = (await download(page, 'Exportar CSV de passageiros')).bytes.toString('utf8');
  expect(passageiros.split('\r\n').slice(0, 2)).toEqual(['﻿Nome;Setor;Rota;Parada de embarque;Status', "Passageira Importada;'-2+3;Rota Importada;Parada B;Ativo"]);

  const rotas = (await download(page, 'Exportar CSV de rotas')).bytes.toString('utf8');
  expect(rotas.split('\r\n')[0]).toBe('﻿Código;Nome;Motorista;Saída;Turno;Veículo;Capacidade;Passageiros ativos;Paradas;Itinerário;Distância (km);Duração (min);Status');
  expect(rotas.split('\r\n')[1]).toBe('ROT-000010;Rota Importada;"\'=HYPERLINK(""http://exemplo.invalid"";""clique"")";06:00;Manhã;Van 10;10;1;2;Parada A > Parada B;12,3;25;Ativa');
  await expect(toast(page, 'Planilha gerada: 1 registro de rotas.')).toBeVisible();
});

test('restaura os dados de demonstração após confirmação', async ({ page }) => {
  await page.goto(pagePath.dados);
  await importFile(page, 'backup.json', smallBackup());
  await page.getByRole('button', { name: 'Substituir dados' }).click();
  await expect(page.getByText('Neste navegador: 1 rota, 2 motoristas e 1 passageiro.')).toBeVisible();

  await page.getByRole('button', { name: 'Restaurar dados de demonstração' }).click();
  const question = page.getByRole('alert').filter({ hasText: 'dados de demonstração' });
  await expect(question).toContainText('(1 rota, 2 motoristas e 1 passageiro) serão substituídos pelos dados de demonstração (4 rotas, 5 motoristas e 8 passageiros)');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Neste navegador: 1 rota, 2 motoristas e 1 passageiro.')).toBeVisible();

  await page.getByRole('button', { name: 'Restaurar dados de demonstração' }).click();
  await page.getByRole('button', { name: 'Restaurar demonstração' }).click();
  await expect(toast(page, 'Dados de demonstração restaurados.')).toBeVisible();
  await expect(page.getByText('Neste navegador: 4 rotas, 5 motoristas e 8 passageiros.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restaurar dados de demonstração' })).toBeFocused();
});

// ---- Supabase simulado ----
// Reproduz o essencial do Auth (senha, renovação, logout) e do PostgREST para a tabela mvv_estado,
// inclusive o RLS: sem token de usuário válido, as consultas não enxergam a linha.
function mockSupabase(page, { remote = null } = {}) {
  const state = { remote, requests: [], tokens: new Set(), seq: 0, refreshes: 0 };
  const stamp = () => '2026-12-03T12:00:' + String(10 + state.seq++).padStart(2, '0') + '.123456+00:00';
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS' };
  const reply = (route, status, body) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const session = (n) => ({ access_token: 'token-' + n, refresh_token: 'refresh-' + n, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: 'equipe@mvv.test' } });
  const pick = (row, select) => Object.fromEntries(select.split(',').map(key => [key, row[key]]));
  page.route(SUPABASE + '/**', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const url = new URL(request.url());
    const headers = request.headers();
    const body = request.postData() ? JSON.parse(request.postData()) : null;
    state.requests.push({ method: request.method(), path: url.pathname + url.search, headers, body });
    if (headers.apikey !== KEY) return reply(route, 401, { message: 'Invalid API key' });
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'password') {
        if (body.password !== 'senha-correta') return reply(route, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        state.tokens.add('token-1');
        return reply(route, 200, session(1));
      }
      if (body.refresh_token !== 'refresh-velho' && !/^refresh-\d+$/.test(body.refresh_token)) return reply(route, 400, { error_code: 'refresh_token_not_found' });
      state.refreshes++;
      state.tokens.add('token-r' + state.refreshes);
      return reply(route, 200, session('r' + state.refreshes));
    }
    if (url.pathname === '/auth/v1/logout') { state.tokens.delete((headers.authorization || '').slice(7)); return reply(route, 204); }
    if (url.pathname !== '/rest/v1/mvv_estado') return reply(route, 404, { code: 'PGRST205' });
    const authorized = state.tokens.has((headers.authorization || '').replace(/^Bearer /, ''));
    if (headers.authorization && !authorized) return reply(route, 401, { code: 'PGRST301', message: 'JWT expired' });
    const select = url.searchParams.get('select');
    if (request.method() === 'GET') return reply(route, 200, authorized && state.remote ? [pick(state.remote, select)] : []);
    if (!authorized) return reply(route, 401, { code: '42501', message: 'permission denied for table mvv_estado' });
    if (request.method() === 'POST') {
      if (state.remote) return reply(route, 409, { code: '23505' });
      state.remote = { id: body.id, dados: body.dados, atualizado_em: stamp() };
      return reply(route, 201, [pick(state.remote, select)]);
    }
    if (request.method() === 'PATCH') {
      const expected = url.searchParams.get('atualizado_em');
      if (!state.remote || (expected && expected !== 'eq.' + state.remote.atualizado_em)) return reply(route, 200, []);
      state.remote = { ...state.remote, dados: body.dados, atualizado_em: stamp() };
      return reply(route, 200, [pick(state.remote, select)]);
    }
    return reply(route, 405, {});
  });
  return state;
}
const remoteDoc = nomes => ({ app: 'rotas-mvv', version: 2, exportedAt: '2026-12-02T10:00:00.000Z', rotas: [], passageiros: [], motoristas: nomes.map((nome, i) => ({ id: 'nuvem-' + i, nome, cnh: 'D', telefone: '', status: 'Ativo' })) });

async function configure(page, { key = KEY, autoSend = false } = {}) {
  await page.goto(pagePath.dados);
  const form = page.locator('#sync-config');
  await form.getByLabel('Endereço do projeto').fill(SUPABASE + '/');
  await form.getByLabel('Chave pública (anon ou publishable)').fill(key);
  await form.getByLabel('Ativar sincronização').check();
  if (autoSend) await form.getByLabel('Enviar automaticamente após cada alteração').check();
  await form.getByRole('button', { name: 'Salvar configuração' }).click();
}
async function login(page, password = 'senha-correta') {
  await page.getByLabel('E-mail').fill('equipe@mvv.test');
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test.describe('sincronização com o Supabase (simulado)', () => {
  // O navegador registra no console as respostas de erro simuladas de propósito (ex.: senha errada).
  test.use({ allowedConsoleErrors: [/Failed to load resource: the server responded with a status of 4\d\d/] });

  test('fica desativada por padrão e recusa configuração insegura', async ({ page }) => {
    const supabase = mockSupabase(page);
    await page.goto(pagePath.dados);
    await expect(page.getByText('Sincronização não configurada: os dados ficam só neste navegador.')).toBeVisible();
    for (const name of ['Testar conexão', 'Enviar para a nuvem', 'Baixar da nuvem']) await expect(page.getByRole('button', { name })).toBeDisabled();

    const form = page.locator('#sync-config');
    await form.getByLabel('Endereço do projeto').fill('https://exemplo.com');
    await form.getByLabel('Chave pública (anon ou publishable)').fill(KEY);
    await form.getByRole('button', { name: 'Salvar configuração' }).click();
    await expect(page.locator('#sync-error')).toHaveText('Informe o endereço do projeto no formato https://seu-projeto.supabase.co.');

    await configure(page, { key: 'sb_secret_nao-use-no-navegador' });
    await expect(page.locator('#sync-error')).toContainText('Esta é uma chave secreta');
    expect(supabase.requests).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('mvv-rotas-sync-config-v1'))).toBeNull();
  });

  test('entra, testa a conexão, envia e baixa com o token do usuário', async ({ page }) => {
    const supabase = mockSupabase(page);
    await configure(page);
    await expect(toast(page, 'Configuração da sincronização salva.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar para a nuvem' })).toBeDisabled();

    await page.getByRole('button', { name: 'Testar conexão' }).click();
    await expect(page.locator('#sync-status')).toHaveText('Conexão OK com o Supabase. Sem login, os dados protegidos não aparecem: entre com seu usuário.');

    await login(page, 'senha-errada');
    await expect(page.locator('#sync-error')).toHaveText('E-mail ou senha incorretos.');
    await login(page);
    await expect(toast(page, 'Conectado como equipe@mvv.test.')).toBeVisible();
    await expect(page.getByText('Conectado como equipe@mvv.test').first()).toBeVisible();

    await page.getByRole('button', { name: 'Testar conexão' }).click();
    await expect(page.locator('#sync-status')).toHaveText('Conexão OK com o Supabase. Ainda não há dados na nuvem.');

    await page.getByRole('button', { name: 'Enviar para a nuvem' }).click();
    await expect(page.locator('#sync-status')).toContainText('Dados enviados para a nuvem às');
    expect(supabase.remote.id).toBe('principal');
    expect(supabase.remote.dados).toMatchObject({ app: 'rotas-mvv', version: 2 });
    expect(supabase.remote.dados.motoristas).toHaveLength(5);
    const insert = supabase.requests.find(r => r.method === 'POST' && r.path.startsWith('/rest/'));
    expect(insert.headers).toMatchObject({ apikey: KEY, authorization: 'Bearer token-1', prefer: 'return=representation' });
    await expect(page.locator('#sync-summary')).toContainText('Tudo sincronizado.');

    // Outro aparelho atualiza a nuvem; como aqui não há alterações pendentes, baixar aplica direto.
    supabase.remote = { ...supabase.remote, dados: remoteDoc(['Motorista da Nuvem']), atualizado_em: '2026-12-03T13:00:00.000001+00:00' };
    await page.getByRole('button', { name: 'Baixar da nuvem' }).click();
    await expect(toast(page, 'Dados da nuvem aplicados neste navegador.')).toBeVisible();
    await expect(page.getByText('Neste navegador: 0 rotas, 1 motorista e 0 passageiros.')).toBeVisible();

    // A senha nunca é guardada; a sessão fica só com os tokens.
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    expect(stored).not.toContain('senha-correta');
    expect(stored).toContain('refresh-1');

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(toast(page, 'Sessão encerrada.')).toBeVisible();
    expect(supabase.requests.some(r => r.path.startsWith('/auth/v1/logout'))).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('mvv-rotas-sync-sessao-v1'))).toBeNull();
    await expect(page.getByLabel('E-mail')).toBeVisible();
  });

  test('pergunta qual versão manter quando a nuvem mudou desde a última sincronização', async ({ page }) => {
    const supabase = mockSupabase(page, { remote: { id: 'principal', dados: remoteDoc(['Da Nuvem A', 'Da Nuvem B']), atualizado_em: '2026-12-03T09:00:00.5+00:00' } });
    await configure(page);
    await login(page);

    await page.getByRole('button', { name: 'Enviar para a nuvem' }).click();
    const question = page.getByRole('alert').filter({ hasText: 'Qual versão deseja manter?' });
    await expect(question).toContainText('A nuvem foi atualizada em 03/12/2026');
    expect(supabase.remote.dados.motoristas).toHaveLength(2);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(question).toBeHidden();
    await expect(page.locator('#sync-summary')).toContainText('Há um conflito com a nuvem');

    // Manter a deste navegador: sobrescreve a nuvem.
    await page.getByRole('button', { name: 'Enviar para a nuvem' }).click();
    await page.getByRole('button', { name: 'Manter a deste navegador' }).click();
    await expect(page.locator('#sync-status')).toContainText('Dados enviados para a nuvem');
    expect(supabase.remote.dados.motoristas).toHaveLength(5);

    // Nova alteração em outro aparelho → conflito → manter a da nuvem.
    supabase.remote = { ...supabase.remote, dados: remoteDoc(['Só Na Nuvem']), atualizado_em: '2026-12-03T14:00:00+00:00' };
    await page.getByRole('button', { name: 'Enviar para a nuvem' }).click();
    await page.getByRole('button', { name: 'Manter a da nuvem' }).click();
    await expect(page.getByText('Neste navegador: 0 rotas, 1 motorista e 0 passageiros.')).toBeVisible();
    expect(supabase.remote.dados.motoristas).toHaveLength(1);
  });

  test('baixar com alterações locais não enviadas pede confirmação', async ({ page }) => {
    mockSupabase(page, { remote: { id: 'principal', dados: remoteDoc(['Da Nuvem']), atualizado_em: '2026-12-03T09:00:00+00:00' } });
    await configure(page);
    await login(page);
    await page.getByRole('button', { name: 'Baixar da nuvem' }).click();
    const question = page.getByRole('alert').filter({ hasText: 'alterações não enviadas' });
    await expect(question).toContainText('(atualizados em 03/12/2026, 06:00: 0 rotas, 1 motorista e 0 passageiros)');
    await page.getByRole('button', { name: 'Substituir pelos da nuvem' }).click();
    await expect(page.getByText('Neste navegador: 0 rotas, 1 motorista e 0 passageiros.')).toBeVisible();
  });

  test('renova o token expirado e envia automaticamente após salvar', async ({ page }) => {
    const supabase = mockSupabase(page);
    await page.addInitScript(([url, key]) => {
      if (sessionStorage.getItem('preparado')) return;
      sessionStorage.setItem('preparado', '1');
      localStorage.setItem('mvv-rotas-sync-config-v1', JSON.stringify({ url, key, enabled: true, autoSend: true }));
      localStorage.setItem('mvv-rotas-sync-sessao-v1', JSON.stringify({ url, access_token: 'token-velho', refresh_token: 'refresh-velho', expires_at: 1, email: 'equipe@mvv.test' }));
    }, [SUPABASE, KEY]);
    await page.goto(pagePath.motoristas);
    await page.getByRole('button', { name: 'Editar motorista: Marina Santos' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar motorista' });
    await dialog.getByRole('textbox', { name: 'Telefone' }).fill('(82) 98888-7777');
    await dialog.getByRole('button', { name: 'Salvar motorista' }).click();
    await expect(toast(page, 'Motorista salvo com sucesso.')).toBeVisible();

    await expect.poll(() => supabase.remote?.dados.motoristas.find(m => m.nome === 'Marina Santos').telefone, { timeout: 8000 }).toBe('(82) 98888-7777');
    expect(supabase.refreshes).toBe(1);
    expect(supabase.requests.filter(r => r.path.startsWith('/rest/')).every(r => r.headers.authorization === 'Bearer token-r1')).toBe(true);
    await page.goto(pagePath.dados);
    await expect(page.locator('#sync-summary')).toContainText('Tudo sincronizado.');
  });

  test('a CSP de produção permite o Supabase', async ({ page, context }) => {
    const toml = fs.readFileSync(path.join(__dirname, '..', 'netlify.toml'), 'utf8');
    const csp = toml.match(/Content-Security-Policy = "(.+)"/)[1];
    await context.route(url => isLocal(url), async route => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
    });
    await context.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', e => window.__cspViolations.push(e.violatedDirective + ' ' + e.blockedURI));
    });
    const supabase = mockSupabase(page);
    await configure(page);
    await page.getByRole('button', { name: 'Testar conexão' }).click();
    await expect(page.locator('#sync-status')).toContainText('Conexão OK com o Supabase.');
    expect(supabase.requests).toHaveLength(1);
    expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  });
});
