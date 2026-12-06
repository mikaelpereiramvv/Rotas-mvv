# Rotas do Transporte | MVV

Protótipo web para o setor de transporte cadastrar e consultar as **rotas de ônibus e vans dos colaboradores**, com motoristas, passageiros, paradas de embarque e mapa. É um site **estático** (HTML, CSS e JavaScript puros, sem etapa de build), que funciona em qualquer hospedagem de arquivos e pode ser **instalado como aplicativo** (PWA) no celular ou no computador.

> Ambiente demonstrativo: os dados ficam apenas no navegador de quem usa (veja [Armazenamento dos dados](#armazenamento-dos-dados)).

## Funcionalidades

**Cadastros e consulta**

- Visão geral com totais de rotas, motoristas, passageiros e paradas ativas, mapa dos itinerários e horários de saída.
- Consulta de rotas, motoristas e passageiros com busca (sem diferenciar acentos), filtro por status e paginação.
- Cadastro, edição e **exclusão com confirmação** dentro do próprio formulário; aviso antes de descartar alterações não salvas.
- Regras de consistência: motorista atribuído a rotas não pode ser excluído nem inativado; a capacidade do veículo não pode ficar abaixo dos passageiros ativos; rota lotada não aceita novos passageiros; ao inativar ou excluir uma rota, os passageiros podem ser desvinculados.
- Passageiros vinculados a uma **parada de embarque** da rota, com contagem de embarques por parada.
- Código de rota sequencial (`ROT-000001`) e migração automática dos dados salvos na versão anterior.

**Mapas e integrações (gratuitas e sem chave)**

- Mapas com Leaflet e camadas de fundo OpenStreetMap e OpenTopoMap (a escolha fica salva).
- Botão **Minha localização** (geolocalização do aparelho; só em HTTPS ou `localhost`).
- Paradas marcadas clicando no mapa, por coordenadas, pela localização atual ou pela **busca de endereços** (Nominatim), com **sugestão automática do nome** da parada.
- **Traçado pelas ruas** com o OSRM, com distância e duração estimadas; desenho manual do traçado e importação de trilhas **GPX**.
- Links de navegação por parada para Google Maps e Waze.
- **Compartilhamento do itinerário** (compartilhar do sistema, área de transferência ou WhatsApp) e **exportação GPX**.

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

Os testes (pasta `tests/`) sobem um servidor local para `dist/`, **bloqueiam toda a rede externa** e simulam as respostas do Nominatim, do OSRM e dos blocos de mapa. Cobrem: carregamento sem erros no console, navegação pelas 5 páginas, cartões de resumo, cadastro de motorista, busca, cadastro de rota com paradas por coordenadas e traçado pelas ruas, detalhe da rota no mapa, exclusão com confirmação, regras de exclusão, manifesto do PWA, registro do service worker e uso offline, e a Content-Security-Policy de produção (garante que ela não bloqueia o app).

O GitHub Actions roda lint e testes em cada push e pull request (`.github/workflows/ci.yml`); se algum teste falhar, o relatório fica disponível como artefato da execução. O Dependabot propõe atualizações mensais das dependências de desenvolvimento e das actions.

## Publicação gratuita

O site é a pasta `dist/` como está: **não há comando de build**.

| Opção | Como publicar | Observações |
| --- | --- | --- |
| **Cloudflare Pages** (recomendado para repositório privado) | Workers & Pages → Create → Pages → conectar o GitHub e escolher o repositório. Framework: *None*; comando de build: vazio; diretório de saída: `dist`. | Plano gratuito com repositório privado. Usa os cabeçalhos de `dist/_headers`. |
| **Netlify** | Add new site → Import from Git. As configurações vêm de `netlify.toml` (`publish = "dist"`, sem build). | Plano gratuito com repositório privado. Usa os cabeçalhos de `netlify.toml` (e também lê `dist/_headers`, que tem o mesmo conteúdo). |
| **Vercel** | Add New → Project → importar o repositório. Framework: *Other*; Build Command: vazio (sobrescrever); Output Directory: `dist`. | Plano Hobby gratuito (uso não comercial). Os cabeçalhos de segurança não são aplicados sem um `vercel.json`. |
| **GitHub Pages** | Settings → Pages → *Deploy from a branch* → **main** → **/(root)** → Save. O endereço e o escopo do PWA instalado continuam os mesmos. Também é possível escolher *GitHub Actions*. O workflow `.github/workflows/pages.yml` publica `dist/` em cada push na `main` enquanto o repositório é público. | **Em repositório privado exige plano pago.** No plano gratuito, só com o repositório público. Não permite cabeçalhos HTTP próprios. |

A hospedagem configurada em `.openai/hosting.json` também aponta para `dist/` e continua válida.

**Cabeçalhos de segurança.** `netlify.toml` e `dist/_headers` definem a mesma Content-Security-Policy (só scripts do próprio site; estilos inline permitidos porque a interface usa atributos `style`; imagens e conexões liberadas apenas para os servidores de mapa, Nominatim e OSRM), além de `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (geolocalização só no próprio site) e `Cross-Origin-Opener-Policy`. Ao adicionar um serviço externo, inclua o domínio nos **dois** arquivos; o teste `tests/headers.spec.js` falha se eles divergirem.

## Instalar como aplicativo

Abra o site publicado (HTTPS) e:

- **Android (Chrome/Edge):** menu ⋮ → *Instalar app* ou *Adicionar à tela inicial*.
- **iPhone/iPad (Safari):** botão Compartilhar → *Adicionar à Tela de Início*.
- **Computador (Chrome/Edge):** ícone de instalação na barra de endereço.

Depois da primeira visita o app abre sem internet. Ao publicar uma nova versão, o service worker atualiza os arquivos em segundo plano; recarregue a página para ver as mudanças. Se alterar algum arquivo da lista `SHELL` em `dist/sw.js`, aumente a constante `VERSION` para renovar o cache.

## Armazenamento dos dados

- Todos os cadastros ficam **somente no `localStorage` do navegador** (chave `mvv-rotas-transporte-v2`). Não há servidor nem sincronização: cada navegador/aparelho tem seus próprios dados, e limpar os dados do site apaga os cadastros. Os dados de demonstração são recriados quando não há nada salvo.
- **LGPD:** nomes e telefones de motoristas e passageiros são **dados pessoais**. Os cadastros ficam no navegador. Compartilhar um itinerário inclui o nome do motorista. As buscas e os cálculos de rota enviam endereços ou coordenadas ao provedor selecionado, mas qualquer pessoa com acesso ao navegador consegue vê-los. Antes de usar com dados reais, defina a base legal e a finalidade, informe os titulares, restrinja o acesso (autenticação) e prefira dados mínimos (por exemplo, sem telefone pessoal). Não use dados reais em ambientes públicos de demonstração.
- As buscas de endereço enviam ao Nominatim apenas o texto pesquisado ou as coordenadas da parada; o traçado envia ao OSRM só as coordenadas das paradas. Nenhum nome de pessoa é enviado a serviços externos.

## Serviços externos gratuitos e limites

Todos são gratuitos, sem chave de API, mantidos por comunidades ou empresas com políticas de uso justo. Para uso intenso em produção, contrate um provedor ou hospede seu próprio servidor.

| Serviço | Uso no app | Política e limites |
| --- | --- | --- |
| [Blocos do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Camada *Ruas* | Uso leve, com atribuição visível. **Proibido baixar blocos em massa** (o service worker só guarda os blocos já vistos, até 300, por 7 dias). Sem garantia de disponibilidade. |
| [OpenTopoMap](https://opentopomap.org/about) | Camada *Relevo* | Servidor comunitário, CC-BY-SA, uso leve; zoom máximo 17. |
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Busca de endereços e sugestão de nome da parada | **No máximo 1 requisição por segundo**, sem autocompletar a cada tecla, resultados em cache e atribuição. O app segue isso (fila com intervalo de 1,1 s, busca só com Enter/botão, cache em memória). O service worker nunca guarda respostas. |
| [OSRM (servidor de demonstração)](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) | Traçado pelas ruas, distância e duração | Apenas para testes e uso leve, cerca de 1 requisição por segundo, **sem garantia de disponibilidade**. Em produção, troque `OSRM_BASE` em `dist/services.js` por um OSRM próprio ou adapte para o OpenRouteService (chave gratuita). |
| Google Maps, Waze e WhatsApp | Apenas links que abrem os apps | Nada é carregado desses serviços dentro do app. |

## Estrutura do projeto

```text
dist/                      site publicado (sem build)
  index.html               página única
  style.css                estilos
  app.js                   telas, cadastros, regras e armazenamento local
  geo.js                   mapas Leaflet, camadas, localização, edição de paradas e GPX
  services.js              Nominatim, OSRM, compartilhamento e exportação GPX
  pwa.js                   registro do service worker
  sw.js                    service worker (offline e cache de blocos de mapa)
  manifest.webmanifest     manifesto do aplicativo
  icons/                   ícones do aplicativo (SVG e PNG)
  _headers                 cabeçalhos HTTP (Cloudflare Pages / Netlify)
  leaflet/, primeicons.css, fonts/   bibliotecas incluídas no repositório
tests/                     testes Playwright (fixtures.js bloqueia a rede e simula as APIs)
scripts/gerar-icones.py    gera os ícones PNG (Python + Pillow)
.github/workflows/         CI (lint + testes) e deploy no GitHub Pages
eslint.config.mjs          regras de lint e globais compartilhados entre os scripts
playwright.config.js       configuração dos testes
netlify.toml               configuração do Netlify
```

Os scripts de `dist/` são clássicos (sem módulos) e compartilham funções pelo escopo global, na ordem `leaflet.js → geo.js → services.js → app.js`. Ao usar em um arquivo uma função declarada em outro, registre o nome em `eslint.config.mjs`.

## Próximos passos

- **Exportar e importar** os cadastros (JSON) para backup e para levar dados entre aparelhos.
- **Backend opcional no Supabase (plano gratuito):** banco Postgres com Row Level Security para compartilhar os cadastros entre a equipe, mantendo o modo local como alternativa. Atenção aos limites do plano gratuito (projetos pausados por inatividade, cotas de armazenamento e tráfego).
- **Autenticação** (por exemplo, Supabase Auth) e perfis de acesso (leitura × edição), requisito para uso com dados pessoais reais.
- Servidor próprio de rotas (OSRM) ou provedor com chave para uso em produção.

## Licença

Ainda não definida pelo proprietário do repositório. As bibliotecas incluídas mantêm suas licenças: Leaflet (BSD-2-Clause, `dist/leaflet/LICENSE`) e PrimeIcons (MIT, `dist/primeicons-LICENSE.md`).

## Gestão de ocupação

Em **Ocupação**, compare capacidade, poltronas reservadas e vagas livres por rota. A categoria **Perto de lotar** começa em 80%. Cada rota pode definir sentido e arranjo visual (1+1, 1+2 ou 2+2). A numeração é ilustrativa e deve ser conferida com o veículo real.

Em **Passageiros**, adicione uma viagem por rota e escolha a poltrona. A opção **Primeira livre** é automática. O sistema preserva os cadastros antigos e atribui poltronas livres aos vínculos legados. Para uma pessoa com mais de uma rota, localize a mesma parada residencial em todas elas. O vínculo de ida representa o embarque em casa e o de volta representa o desembarque. A tolerância entre os marcadores é de 25 metros.

As alternativas consideram rotas ativas com vagas e parada a até 500 m em linha reta. Quando as duas rotas informam o sentido, ele deve coincidir. Confira horário e acesso ao ponto antes de transferir a pessoa.

Ao abrir ou voltar para o PWA, ele verifica a versão publicada. Enquanto estiver visível e conectado, a verificação se repete a cada 20 segundos. Se houver uma edição aberta, a atualização aguarda o fechamento do formulário. Cada publicação no Pages identifica o cache pelo commit, mantendo os arquivos da mesma versão juntos e disponíveis offline.

Na tela **Ocupação**, selecione uma rota para ver o veículo por cima, sem teto, e consultar ou imprimir a lista de passageiros por parada. Em **Rotas de apoio**, indique a parada, o tamanho do grupo e a tolerância entre saídas no mesmo dia. A busca prioriza a menor diferença de horário e depois a menor distância em linha reta. Confira com o motorista a passagem na parada antes de realocar alguém.

![Cabines demonstrativas de van e ônibus vistas de cima](docs/cabines.webp)
