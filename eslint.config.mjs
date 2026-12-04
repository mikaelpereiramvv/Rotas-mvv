// Configuração do ESLint (flat config).
// Os arquivos de dist/ são scripts clássicos (sem módulos) carregados em ordem pelo index.html:
//   leaflet/leaflet.js → geo.js → services.js → app.js
// Eles compartilham declarações de nível superior pelo escopo global. Para o ESLint entender isso,
// cada arquivo recebe como globais os nomes que os OUTROS arquivos expõem (listas abaixo).
// Ao usar em um arquivo uma função declarada em outro, acrescente o nome à lista do arquivo de origem.
import js from '@eslint/js';
import globals from 'globals';

const provides = {
  'dist/app.js': {
    $: 'readonly', icons: 'readonly', action: 'readonly', escape: 'readonly', color: 'readonly',
    db: 'readonly', dialog: 'readonly', draft: 'readonly', editing: 'readonly', pendingPoint: 'writable',
    drawEditor: 'readonly', refreshPoints: 'readonly', addPoint: 'readonly', plural: 'readonly',
    driver: 'readonly', showToast: 'readonly'
  },
  'dist/geo.js': {
    geoViews: 'readonly', validCoordinate: 'readonly', located: 'readonly', positionLabel: 'readonly',
    navigationLinks: 'readonly', releaseMap: 'readonly', displayMap: 'readonly', geoEditorTools: 'readonly',
    trackStatus: 'readonly', setMode: 'readonly', placeStop: 'readonly', insertCoords: 'readonly',
    currentPosition: 'readonly'
  },
  'dist/services.js': {
    hasMetrics: 'readonly', routeMetrics: 'readonly', shareActions: 'readonly', resetRouting: 'readonly',
    geoSearchTools: 'readonly', routingTools: 'readonly', suggesting: 'readonly', metricsStatus: 'readonly',
    clearRouteMetrics: 'readonly', suggestStopName: 'readonly'
  }
};
const vendor = { L: 'readonly' };
const sharedFrom = file => Object.assign({}, ...Object.entries(provides).filter(([name]) => name !== file).map(([, names]) => names));

export default [
  { ignores: ['node_modules/**', 'dist/leaflet/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  {
    files: ['dist/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser, ...vendor }
    },
    rules: {
      // Declarações de nível superior são usadas por outros scripts; só checa variáveis locais.
      'no-unused-vars': ['error', { vars: 'local', args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }],
      // app.js declara "escape" e "stop", que também existem em window: o sombreamento é intencional.
      'no-redeclare': ['error', { builtinGlobals: false }],
      // catch {} vazio é usado de propósito quando o armazenamento local está bloqueado.
      'no-empty': ['error', { allowEmptyCatch: true }],
      // xmlText() remove caracteres de controle inválidos em XML com uma regex.
      'no-control-regex': 'off',
      // Erros são relançados com mensagens amigáveis em português, sem encadear a causa.
      'preserve-caught-error': 'off'
    }
  },
  ...Object.keys(provides).map(file => ({ files: [file], languageOptions: { globals: sharedFrom(file) } })),
  {
    files: ['dist/sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } }
  },
  {
    files: ['tests/**/*.js', 'playwright.config.js', 'scripts/**/*.js'],
    // Trechos passados a page.evaluate() rodam no navegador: inclui também os globais do navegador.
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } },
    // Fixtures do Playwright exigem a desestruturação vazia ({}) quando não usam outras fixtures.
    rules: { 'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }] }
  },
  {
    files: ['eslint.config.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node } }
  }
];
