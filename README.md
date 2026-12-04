# Rotas do Transporte | MVV

Protótipo web para o setor de transporte cadastrar e consultar as **rotas de ônibus e vans dos colaboradores**, com motoristas, passageiros, paradas de embarque e mapa. É um site **estático** (HTML, CSS e JavaScript puros, sem etapa de build), que funciona em qualquer hospedagem de arquivos e pode ser **instalado como aplicativo** (PWA) no celular ou no computador.

> Ambiente demonstrativo: por padrão os dados ficam apenas no navegador de quem usa (veja [Armazenamento dos dados](#armazenamento-dos-dados)). A [sincronização com o Supabase](#sincronização-opcional-com-o-supabase-gratuito) é opcional.

## Funcionalidades

**Cadastros e consulta**

- Visão geral com totais de rotas, motoristas, passageiros e paradas ativas, mapa dos itinerários e horários de saída.
- Consulta de rotas, motoristas e passageiros com busca (sem diferenciar acentos), filtro por status e paginação.
- Cadastro, edição e **exclusão com confirmação** dentro do próprio formulário; aviso antes de descartar alterações não salvas.
- Regras de consistência: motorista atribuído a rotas não pode ser excluído nem inativado; a capacidade do veículo não pode ficar abaixo dos passageiros ativos; rota lotada não aceita novos passageiros; ao inativar ou excluir uma rota, os passageiros podem ser desvinculados.
- Passageiros vinculados a uma **parada de embarque** da rota, com contagem de embarques por parada.
- Código de rota sequencial (`ROT-000001`) e migração automática dos dados salvos na versão anterior.

**Mapas e integrações (gratuitas e sem chave)**

- Mapas com Leaflet e camadas de fundo OpenStreetMap, CARTO Positron e OpenTopoMap (a escolha fica salva).
- Botão **Minha localização** (geolocalização do aparelho; só em HTTPS ou `localhost`).
- Paradas marcadas clicando no mapa, por coordenadas, pela localização atual ou pela **busca de endereços** (Nominatim), com **sugestão automática do nome** da parada.
- **Traçado pelas ruas** com o OSRM, com distância e duração estimadas; desenho manual do traçado e importação de trilhas **GPX**.
- Links de navegação por parada para Google Maps e Waze.
- **Compartilhamento do itinerário** (compartilhar do sistema, área de transferência ou WhatsApp) e **exportação GPX**.

**Backup e dados** (página *Backup e dados* no menu)

- **Exportar backup (JSON)** com todos os cadastros, a versão do formato e a data da exportação.
- **Importar backup (JSON)**: valida o arquivo com a mesma migração/validação usada ao abrir o app (aceita também backups da versão 1), mostra um resumo (rotas, motoristas, passageiros) e pede confirmação antes de substituir. Limite de 5 MB e mensagens de erro claras.
- **Exportar CSV** de motoristas, passageiros (com nome da rota e da parada) e rotas (com número de paradas, itinerário, distância e duração), em UTF-8 com BOM e separador `;` para abrir direto no Excel em português. Células que começam com `=`, `+`, `-` ou `@` recebem um apóstrofo na frente (proteção contra injeção de fórmulas; por isso um telefone como `+55…` aparece como `'+55…`).
- **Restaurar dados de demonstração**, com confirmação.
- **Sincronização (opcional)** com um projeto gratuito do Supabase, com login por e-mail e senha.

**Aplicativo (PWA)**

- Instalável (manifesto e ícones próprios) e **funciona sem conexão** depois da primeira visita: a interface, os cadastros e os blocos de mapa já vistos continuam disponíveis. Busca de endereços e traçado pelas ruas exigem internet.

## Executar localmente

Qualquer servidor de arquivos estáticos serve. Com Node.js 20.19 ou superior:

```sh
npm install
npm start          # http://localhost:8080
```

Sem Node.js:

```sh
python3 -m http.server 8000 --directory dist   # http://localhost:8000
```

Abra pelo endereço `http://localhost:…` (não pelo arquivo `index.html` direto): o service worker e a geolocalização só funcionam em `localhost` ou HTTPS.

## Qualidade e testes

```sh
npm run lint       # ESLint (configuração em eslint.config.mjs)
npx playwright install chromium   # uma vez, para baixar o navegador de testes
npm test           # testes de ponta a ponta com Playwright
npm run test:report               # abre o relatório HTML (gerado no CI)
```

Os testes (pasta `tests/`) sobem um servidor local para `dist/`, **bloqueiam toda a rede externa** e simulam as respostas do Nominatim, do OSRM e dos blocos de mapa. Cobrem: carregamento sem erros no console, navegação pelas 6 páginas, cartões de resumo, cadastro de motorista, busca, cadastro de rota com paradas por coordenadas e traçado pelas ruas, detalhe da rota no mapa, exclusão com confirmação, regras de exclusão, manifesto do PWA, registro do service worker e uso offline, a Content-Security-Policy de produção (garante que ela não bloqueia o app) e a página *Backup e dados* (`tests/dados.spec.js`: exportação e importação de backup, arquivos inválidos, CSV com BOM e proteção contra fórmulas, restauração da demonstração e sincronização com um Supabase simulado — login, renovação do token, teste de conexão, envio, recebimento, conflito e envio automático).

O GitHub Actions roda lint e testes em cada push e pull request (`.github/workflows/ci.yml`); se algum teste falhar, o relatório fica disponível como artefato da execução. O Dependabot propõe atualizações mensais das dependências de desenvolvimento e das actions.

## Publicação gratuita

O site é a pasta `dist/` como está: **não há comando de build**.

| Opção | Como publicar | Observações |
| --- | --- | --- |
| **Cloudflare Pages** (recomendado para repositório privado) | Workers & Pages → Create → Pages → conectar o GitHub e escolher o repositório. Framework: *None*; comando de build: vazio; diretório de saída: `dist`. | Plano gratuito com repositório privado. Usa os cabeçalhos de `dist/_headers`. |
| **Netlify** | Add new site → Import from Git. As configurações vêm de `netlify.toml` (`publish = "dist"`, sem build). | Plano gratuito com repositório privado. Usa os cabeçalhos de `netlify.toml` (e também lê `dist/_headers`, que tem o mesmo conteúdo). |
| **Vercel** | Add New → Project → importar o repositório. Framework: *Other*; Build Command: vazio (sobrescrever); Output Directory: `dist`. | Plano Hobby gratuito (uso não comercial). Os cabeçalhos de segurança não são aplicados sem um `vercel.json`. |
| **GitHub Pages** | Settings → Pages → Source: *GitHub Actions*. O workflow `.github/workflows/pages.yml` publica `dist/` a cada push na `main`. | **Em repositório privado exige plano pago.** No plano gratuito, só com o repositório público. Não permite cabeçalhos HTTP próprios. |

A hospedagem configurada em `.openai/hosting.json` também aponta para `dist/` e continua válida.

**Cabeçalhos de segurança.** `netlify.toml` e `dist/_headers` definem a mesma Content-Security-Policy (só scripts do próprio site; estilos inline permitidos porque a interface usa atributos `style`; imagens e conexões liberadas apenas para os servidores de mapa, Nominatim, OSRM e, para a sincronização opcional, `https://*.supabase.co`), além de `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (geolocalização só no próprio site) e `Cross-Origin-Opener-Policy`. Ao adicionar um serviço externo, inclua o domínio nos **dois** arquivos; o teste `tests/headers.spec.js` falha se eles divergirem.

## Instalar como aplicativo

Abra o site publicado (HTTPS) e:

- **Android (Chrome/Edge):** menu ⋮ → *Instalar app* ou *Adicionar à tela inicial*.
- **iPhone/iPad (Safari):** botão Compartilhar → *Adicionar à Tela de Início*.
- **Computador (Chrome/Edge):** ícone de instalação na barra de endereço.

Depois da primeira visita o app abre sem internet. Ao publicar uma nova versão, o service worker atualiza os arquivos em segundo plano; recarregue a página para ver as mudanças. Se alterar algum arquivo da lista `SHELL` em `dist/sw.js`, aumente a constante `VERSION` para renovar o cache.

## Armazenamento dos dados

- Por padrão, todos os cadastros ficam **somente no `localStorage` do navegador** (chave `mvv-rotas-transporte-v2`): cada navegador/aparelho tem seus próprios dados, e limpar os dados do site apaga os cadastros. Faça **backups em JSON** pela página *Backup e dados*. Os dados de demonstração são recriados quando não há nada salvo.
- A gravação passa por uma pequena camada de armazenamento (`dist/storage.js`, adaptador padrão = `localStorage`). Todo dado que chega de fora (backup importado ou nuvem) passa pela mesma função de migração/validação (`acceptData` → `normalizeData` em `app.js`) usada ao abrir o app.
- A configuração da sincronização e a sessão do Supabase ficam em chaves próprias (`mvv-rotas-sync-config-v1`, `mvv-rotas-sync-sessao-v1`, `mvv-rotas-sync-meta-v1`). A senha **nunca** é guardada; ficam só o token de acesso (curto) e o token de renovação.
- **LGPD:** nomes e telefones de motoristas e passageiros são **dados pessoais**. Sem a sincronização, eles não saem do aparelho, mas qualquer pessoa com acesso ao navegador consegue vê-los. Os arquivos de backup e CSV também contêm esses dados: guarde-os em local seguro e apague cópias desnecessárias. Com a sincronização, os dados passam a ser tratados também pelo Supabase (operador): escolha a região do projeto, registre isso no seu inventário de dados/contratos e verifique as regras de transferência internacional. Antes de usar com dados reais, defina a base legal e a finalidade, informe os titulares, restrinja o acesso (contas individuais, cadastro público desativado) e prefira dados mínimos (por exemplo, sem telefone pessoal). Não use dados reais em ambientes públicos de demonstração.
- As buscas de endereço enviam ao Nominatim apenas o texto pesquisado ou as coordenadas da parada; o traçado envia ao OSRM só as coordenadas das paradas. Nenhum nome de pessoa é enviado a serviços externos.

## Sincronização opcional com o Supabase (gratuito)

Permite que a equipe compartilhe os mesmos cadastros entre aparelhos. Fica **desligada por padrão**; sem ela, nada muda. O app conversa com a API REST do Supabase usando `fetch` (sem SDK nem script externo, compatível com a CSP `script-src 'self'`).

**Como funciona.** Todos os cadastros são guardados como **um único documento JSON** na tabela `mvv_estado` (linha `principal`). Vale o último envio (*last-write-wins*), com verificação de conflito: cada envio só grava se a nuvem ainda estiver na versão (`atualizado_em`) vista na última sincronização deste navegador; se outra pessoa tiver enviado antes, o app pergunta **qual versão manter** (a da nuvem ou a deste navegador). Ao baixar com alterações locais ainda não enviadas, o app pede confirmação. O envio automático (opcional) acontece alguns segundos depois de cada alteração salva. Não há mesclagem de alterações simultâneas: para equipes grandes editando ao mesmo tempo, o próximo passo seria uma tabela por cadastro.

### Passo a passo

1. **Crie o projeto**: em [supabase.com](https://supabase.com) → *Start your project* (conta gratuita) → *New project*. Escolha a região mais próxima (ex.: São Paulo, `sa-east-1`) e anote a senha do banco.
2. **Crie a tabela e as regras de acesso**: *SQL Editor* → *New query* → cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) → *Run*. Ele cria a tabela `mvv_estado`, o carimbo automático de data e as políticas de **Row Level Security** (somente usuários autenticados leem e gravam; visitantes anônimos não têm acesso).
3. **Desative o cadastro público**: *Authentication* → *Sign In / Providers* → desligue *Allow new users to sign up*. Sem isso, qualquer pessoa com a chave pública poderia criar uma conta e ler os dados.
4. **Crie os usuários da equipe**: *Authentication* → *Users* → *Add user* → *Create new user* (e-mail e senha; marque *Auto Confirm User*). Opcionalmente, restrinja a uma lista de e-mails com o bloco comentado no fim do `schema.sql`.
5. **Copie o endereço e a chave pública**: *Project Settings* → *API Keys* (ou o botão *Connect*): o endereço `https://<projeto>.supabase.co` e a chave **publishable** (`sb_publishable_…`) ou a chave **anon** antiga (`eyJ…`). **Nunca** use a chave *secret*/*service_role* no app (ele recusa essas chaves).
6. **Configure o app**: página *Backup e dados* → *Sincronização (opcional)* → informe endereço e chave, marque *Ativar sincronização* (e, se quiser, *Enviar automaticamente*) → *Salvar configuração* → entre com o e-mail e a senha criados → *Testar conexão*.
7. No primeiro aparelho, use **Enviar para a nuvem**; nos demais, **Baixar da nuvem**. A configuração é por navegador (cada aparelho informa endereço, chave e login).

### Segurança

- A chave anon/publishable é **pública** por definição: quem protege os dados é o RLS. O `schema.sql` revoga todo acesso do papel `anon` e só libera leitura, inclusão e alteração para `authenticated` (sem exclusão).
- As requisições usam o **token do usuário** (`Authorization: Bearer …`), obtido em `/auth/v1/token?grant_type=password` e renovado automaticamente com o token de renovação; *Sair* chama `/auth/v1/logout` e apaga a sessão local.
- Os tokens ficam no `localStorage`: um script malicioso na página poderia lê-los. A CSP (`script-src 'self'`) e o escape de todo conteúdo exibido reduzem esse risco; use aparelhos de confiança e saia da conta em computadores compartilhados.
- O service worker **nunca** intercepta nem guarda em cache requisições ao Supabase.
- A CSP de `netlify.toml` e `dist/_headers` libera `connect-src https://*.supabase.co` (domínio personalizado do Supabase exigiria incluir o domínio nos dois arquivos e ajustar a validação em `dist/sync.js`).

### Limites do plano gratuito

Conforme a [página de preços](https://supabase.com/pricing) e a [documentação sobre pausa de projetos](https://supabase.com/docs/guides/platform/free-project-pausing) do Supabase (consultadas em dezembro de 2026; confira antes de usar, pois podem mudar):

- **Projetos gratuitos são pausados após cerca de 1 semana de pouca atividade.** Para reativar: painel → projeto → *Resume project* (os dados são mantidos; a restauração pelo painel fica disponível por até 1 ano). Enquanto pausado, a sincronização falha e o app continua funcionando com os dados locais.
- Até **2 projetos ativos** por organização gratuita; **500 MB** de banco por projeto; **5 GB** de tráfego de saída; **50 mil** usuários ativos por mês no Auth.
- **Sem backups automáticos** no plano gratuito: continue exportando o **backup em JSON** periodicamente.
- Suporte apenas pela comunidade.

Este app usa muito pouco desses limites: o documento inteiro tem poucos kB a algumas centenas de kB.

## Serviços externos gratuitos e limites

Todos são gratuitos, sem chave de API, mantidos por comunidades ou empresas com políticas de uso justo. Para uso intenso em produção, contrate um provedor ou hospede seu próprio servidor.

| Serviço | Uso no app | Política e limites |
| --- | --- | --- |
| [Blocos do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Camada *Ruas* | Uso leve, com atribuição visível. **Proibido baixar blocos em massa** (o service worker só guarda os blocos já vistos, até 300, por 7 dias). Sem garantia de disponibilidade. |
| [CARTO basemaps](https://github.com/CartoDB/basemap-styles) | Camada *Claro* | Uso gratuito limitado (não comercial / baixo volume) com atribuição a CARTO e OpenStreetMap; uso empresarial pode exigir licença. |
| [OpenTopoMap](https://opentopomap.org/about) | Camada *Relevo* | Servidor comunitário, CC-BY-SA, uso leve; zoom máximo 17. |
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Busca de endereços e sugestão de nome da parada | **No máximo 1 requisição por segundo**, sem autocompletar a cada tecla, resultados em cache e atribuição. O app segue isso (fila com intervalo de 1,1 s, busca só com Enter/botão, cache em memória). O service worker nunca guarda respostas. |
| [OSRM (servidor de demonstração)](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) | Traçado pelas ruas, distância e duração | Apenas para testes e uso leve, cerca de 1 requisição por segundo, **sem garantia de disponibilidade**. Em produção, troque `OSRM_BASE` em `dist/services.js` por um OSRM próprio ou adapte para o OpenRouteService (chave gratuita). |
| [Supabase](https://supabase.com/pricing) (opcional) | Sincronização dos cadastros entre aparelhos e login | Plano gratuito com pausa por inatividade e cotas (veja acima). Desligado por padrão. |
| Google Maps, Waze e WhatsApp | Apenas links que abrem os apps | Nada é carregado desses serviços dentro do app. |

## Estrutura do projeto

```text
dist/                      site publicado (sem build)
  index.html               página única
  style.css                estilos
  app.js                   telas, cadastros, regras, migração/validação dos dados
  geo.js                   mapas Leaflet, camadas, localização, edição de paradas e GPX
  services.js              Nominatim, OSRM, compartilhamento e exportação GPX
  storage.js               camada de armazenamento (adaptador localStorage)
  sync.js                  sincronização opcional com o Supabase (REST + Auth, sem SDK)
  dados.js                 página Backup e dados (JSON, CSV, demonstração, sincronização)
  pwa.js                   registro do service worker
  sw.js                    service worker (offline e cache de blocos de mapa)
  manifest.webmanifest     manifesto do aplicativo
  icons/                   ícones do aplicativo (SVG e PNG)
  _headers                 cabeçalhos HTTP (Cloudflare Pages / Netlify)
  leaflet/, primeicons.css, fonts/   bibliotecas incluídas no repositório
supabase/schema.sql        tabela, carimbo de data e políticas RLS para a sincronização opcional
tests/                     testes Playwright (fixtures.js bloqueia a rede e simula as APIs)
scripts/gerar-icones.py    gera os ícones PNG (Python + Pillow)
.github/workflows/         CI (lint + testes) e deploy no GitHub Pages
eslint.config.mjs          regras de lint e globais compartilhados entre os scripts
playwright.config.js       configuração dos testes
netlify.toml               configuração do Netlify
```

Os scripts de `dist/` são clássicos (sem módulos) e compartilham funções pelo escopo global, na ordem `leaflet.js → geo.js → services.js → storage.js → sync.js → dados.js → app.js`. Ao usar em um arquivo uma função declarada em outro, registre o nome em `eslint.config.mjs`.

## Próximos passos

- **Perfis de acesso** (leitura × edição) nas políticas RLS e tela de login para o app inteiro, requisito para uso com dados pessoais reais.
- Sincronização por registro (uma tabela por cadastro) com mesclagem de alterações simultâneas, se a equipe crescer.
- Servidor próprio de rotas (OSRM) ou provedor com chave para uso em produção.

## Licença

Ainda não definida pelo proprietário do repositório. As bibliotecas incluídas mantêm suas licenças: Leaflet (BSD-2-Clause, `dist/leaflet/LICENSE`) e PrimeIcons (MIT, `dist/primeicons-LICENSE.md`).
