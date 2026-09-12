const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const validator = path.join(__dirname, 'validate-build-env.js');
const validFixture = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://synthetic-project-ref.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic-fixture',
};

const cases = [
  ['formato sintético válido', validFixture, 0, 'Formato local válido. Isso não comprova'],
  ['variáveis ausentes', {}, 1, 'Configuração de build ausente'],
  ['variáveis vazias', { EXPO_PUBLIC_SUPABASE_URL: ' ', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' }, 1, 'Configuração de build ausente'],
  ['exemplo genérico', { ...validFixture, EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }, 1, 'placeholder'],
  ['placeholders do .env.example', {
    EXPO_PUBLIC_SUPABASE_URL: 'https://SEU_PROJECT_REF.supabase.co',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_SUBSTITUA_NO_SEU_ENV_LOCAL',
  }, 1, 'placeholder'],
  ['prefixo sem conteúdo', { ...validFixture, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' }, 1, 'incompleta'],
  ['service role', { ...validFixture, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'service_role_fixture' }, 1, 'proibido'],
  ['chave secreta', { ...validFixture, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fixture' }, 1, 'proibido'],
  ['JWT legado', { ...validFixture, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'eyJsynthetic' }, 1, 'proibido'],
  ['URL malformada', { ...validFixture, EXPO_PUBLIC_SUPABASE_URL: 'não-é-url' }, 1, 'URL válida'],
  ['URL HTTP', { ...validFixture, EXPO_PUBLIC_SUPABASE_URL: 'http://synthetic-project-ref.supabase.co' }, 1, 'HTTPS'],
  ['domínio incompatível', { ...validFixture, EXPO_PUBLIC_SUPABASE_URL: 'https://supabase.invalid' }, 1, 'subdomínio'],
  ['credenciais na URL', { ...validFixture, EXPO_PUBLIC_SUPABASE_URL: 'https://user:password@synthetic-project-ref.supabase.co' }, 1, 'credenciais embutidas'],
];

for (const [name, fixture, expectedStatus, expectedMessage] of cases) {
  const result = spawnSync(process.execPath, [validator], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      EXPO_PUBLIC_SUPABASE_URL: '',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      ...fixture,
    },
  });
  const output = `${result.stdout}${result.stderr}`;
  assert.equal(result.status, expectedStatus, `${name}: saída inesperada: ${output}`);
  assert.match(output, new RegExp(expectedMessage, 'i'), `${name}: mensagem inesperada: ${output}`);
}

const fixtureDirectory = mkdtempSync(path.join(os.tmpdir(), 'tcdf-build-env-'));
const envFile = path.join(fixtureDirectory, '.env.eas-production-validation');
try {
  writeFileSync(envFile, Object.entries(validFixture).map(([name, value]) => `${name}=${value}`).join('\n'));
  const loadedFromFile = spawnSync(process.execPath, [`--env-file=${envFile}`, validator], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  });
  assert.equal(loadedFromFile.status, 0, `--env-file: saída inesperada: ${loadedFromFile.stdout}${loadedFromFile.stderr}`);
  assert.match(loadedFromFile.stdout, /Formato local válido\. Isso não comprova/i);
} finally {
  rmSync(fixtureDirectory, { force: true, recursive: true });
}

console.log(`${cases.length} casos do validador real e o carregamento por --env-file passaram.`);
