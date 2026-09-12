const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const { parseEnvFile } = require('./export-web-production');

const helper = path.join(__dirname, 'export-web-production.js');
const validator = path.join(__dirname, 'validate-web-export.js');
const validValues = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://production-fixture.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_production_fixture',
};

assert.deepEqual(parseEnvFile('# comentário\r\nA=one\r\nexport B="two"\r\nC=\'three\'\r\n'), {
  A: 'one', B: 'two', C: 'three',
});
assert.throws(() => parseEnvFile('linha inválida'), /linha inválida/);

const root = mkdtempSync(path.join(os.tmpdir(), 'tcdf web export test '));
try {
  const cliDirectory = path.join(root, 'controlled cli with spaces');
  mkdirSync(cliDirectory);
  const npmCli = path.join(cliDirectory, 'fake npm cli.js');
  const expoCli = path.join(cliDirectory, 'fake expo cli.js');
  writeFileSync(npmCli, fakeNpmCliSource());
  writeFileSync(expoCli, fakeExpoCliSource());

  const successfulProject = createProject('success project');
  const success = runHelper(successfulProject);
  assert.equal(success.status, 0, success.output);
  const calls = readTrace(successfulProject);
  assert.deepEqual(calls.map((call) => call.step), ['eas', 'expo']);
  assert.deepEqual(calls[0].args.slice(0, 7), ['exec', '--yes', '--', 'eas-cli@latest', 'env:pull', '--environment', 'production']);
  assert.equal(calls[0].args.at(-1), '--non-interactive');
  assert.match(calls[0].args[calls[0].args.indexOf('--path') + 1], /success project.+temporary.+tcdf-eas-production-/);
  assert.deepEqual(calls[1].args, ['export', '--platform', 'web', '--clear']);
  assert.equal(calls[1].url, validValues.EXPO_PUBLIC_SUPABASE_URL);
  assert.equal(calls[1].key, validValues.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calls[1].extra, null, 'EXPO_PUBLIC_ extra herdada chegou ao Expo');
  assert.equal(calls[1].dotenvDisabled, '1');
  assert.equal(readFileSync(path.join(successfulProject, '.env'), 'utf8'), 'EXPO_PUBLIC_SUPABASE_URL=https://local-env.invalid\n');
  assert.equal(readFileSync(path.join(successfulProject, '.env.local'), 'utf8'), 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_secret_local_fixture\n');
  assert.deepEqual(readdirSync(path.join(successfulProject, 'temporary')), [], 'temporário não foi limpo após sucesso');

  const invalidProject = createProject('invalid production');
  const invalid = runHelper(invalidProject, { FAKE_EAS_VALUES: 'invalid' });
  assert.notEqual(invalid.status, 0);
  assert.deepEqual(readTrace(invalidProject).map((call) => call.step), ['eas']);
  assert.deepEqual(readdirSync(path.join(invalidProject, 'temporary')), [], 'temporário não foi limpo após configuração inválida');

  const pullFailureProject = createProject('pull failure');
  const pullFailure = runHelper(pullFailureProject, { FAKE_EAS_FAIL: '1' });
  assert.notEqual(pullFailure.status, 0);
  assert.deepEqual(readTrace(pullFailureProject).map((call) => call.step), ['eas']);
  assert.deepEqual(readdirSync(path.join(pullFailureProject, 'temporary')), [], 'temporário não foi limpo após falha do pull');

  const exportFailureProject = createProject('export failure');
  const exportFailure = runHelper(exportFailureProject, { FAKE_EXPO_FAIL: '1' });
  assert.notEqual(exportFailure.status, 0);
  assert.deepEqual(readTrace(exportFailureProject).map((call) => call.step), ['eas', 'expo']);
  assert.doesNotMatch(exportFailure.output, /Validando arquivos e rotas/);
  assert.deepEqual(readdirSync(path.join(exportFailureProject, 'temporary')), [], 'temporário não foi limpo após falha do Expo');

  const sourceProject = createProject('provided source');
  const source = path.join(sourceProject, 'provided source with spaces.env');
  writeFileSync(source, serialize(validValues));
  const fromSource = runHelper(sourceProject, {}, ['--source', source]);
  assert.equal(fromSource.status, 0, fromSource.output);
  assert.ok(existsSync(source), '--source foi removido');
  assert.deepEqual(readTrace(sourceProject).map((call) => call.step), ['expo']);

  testPublishedTextValidation(root);
  testInitialAuthState();

  console.log(`Fluxo completo do helper passou em ${process.platform}: subprocessos Node, isolamento de ambiente/dotenv, falhas, limpeza, caminhos com espaços, output e estado inicial de autenticação.`);

  function createProject(name) {
    const directory = path.join(root, name);
    mkdirSync(path.join(directory, 'temporary'), { recursive: true });
    writeFileSync(path.join(directory, '.env'), 'EXPO_PUBLIC_SUPABASE_URL=https://local-env.invalid\n');
    writeFileSync(path.join(directory, '.env.local'), 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_secret_local_fixture\n');
    return directory;
  }

  function runHelper(cwd, overrides = {}, args = []) {
    const result = spawnSync(process.execPath, [helper, ...args], {
      cwd,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TCDF_WEB_EXPORT_TEST_NPM_CLI: npmCli,
        TCDF_WEB_EXPORT_TEST_EXPO_CLI: expoCli,
        TCDF_WEB_EXPORT_TEST_TEMP_ROOT: path.join(cwd, 'temporary'),
        TCDF_WEB_EXPORT_TEST_TRACE: path.join(cwd, 'trace.jsonl'),
        EXPO_PUBLIC_SUPABASE_URL: 'https://stale-session.invalid',
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_stale_session_fixture',
        EXPO_PUBLIC_UNUSED_FIXTURE: 'must-not-reach-expo',
        ...overrides,
      },
    });
    return { ...result, output: `${result.stdout}${result.stderr}` };
  }
} finally {
  rmSync(root, { force: true, recursive: true });
}

function readTrace(directory) {
  const trace = path.join(directory, 'trace.jsonl');
  return existsSync(trace)
    ? readFileSync(trace, 'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse)
    : [];
}

function serialize(values) {
  return Object.entries(values).map(([name, value]) => `${name}=${value}`).join('\n') + '\n';
}

function fakeNpmCliSource() {
  return `const fs=require('node:fs');
const args=process.argv.slice(2);const trace=process.env.TCDF_WEB_EXPORT_TEST_TRACE;
fs.appendFileSync(trace,JSON.stringify({step:'eas',args})+'\\n');
if(process.env.FAKE_EAS_FAIL)process.exit(19);
const output=args[args.indexOf('--path')+1];
const invalid=process.env.FAKE_EAS_VALUES==='invalid';
fs.writeFileSync(output,invalid?'EXPO_PUBLIC_SUPABASE_URL=https://example.supabase.co\\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_secret_invalid_fixture\\n':${JSON.stringify(serialize(validValues))});`;
}

function fakeExpoCliSource() {
  return `const fs=require('node:fs'),path=require('node:path');const trace=process.env.TCDF_WEB_EXPORT_TEST_TRACE;
fs.appendFileSync(trace,JSON.stringify({step:'expo',args:process.argv.slice(2),url:process.env.EXPO_PUBLIC_SUPABASE_URL,key:process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,extra:process.env.EXPO_PUBLIC_UNUSED_FIXTURE||null,dotenvDisabled:process.env.EXPO_NO_DOTENV||null})+'\\n');
if(process.env.FAKE_EXPO_FAIL)process.exit(23);const dist=path.resolve('dist');fs.mkdirSync(path.join(dist,'_expo','static'),{recursive:true});
for(const route of ['', 'conta','edital','metas','diagnostico','dashboard','plano','registrar','questoes','revisoes','simulados','discursivas'])fs.writeFileSync(path.join(dist,route?route+'.html':'index.html'),'Restaurando sua sessão…<script src="/_expo/static/app.js"></script>');
fs.writeFileSync(path.join(dist,'_expo','static','app.js'),'console.log("fixture")');fs.writeFileSync(path.join(dist,'metadata.json'),'{}');`;
}

function testPublishedTextValidation(root) {
  const output = path.join(root, 'validator fixture');
  mkdirSync(path.join(output, '_expo'), { recursive: true });
  for (const route of ['', 'conta','edital','metas','diagnostico','dashboard','plano','registrar','questoes','revisoes','simulados','discursivas']) {
    writeFileSync(path.join(output, route ? `${route}.html` : 'index.html'), 'Restaurando sua sessão…<script src="/_expo/app.js"></script>');
  }
  const bundle = path.join(output, '_expo', 'app.js');
  writeFileSync(bundle, 'const fieldName="sb_secret_";');
  assert.equal(spawnSync(process.execPath, [validator, output]).status, 0, 'referência legítima gerou falso positivo');
  writeFileSync(bundle, 'const leaked="sb_secret_complete_synthetic_123456";');
  const leaked = spawnSync(process.execPath, [validator, output], { encoding: 'utf8' });
  assert.notEqual(leaked.status, 0, 'credencial sintética completa no bundle não foi rejeitada');
}

function testInitialAuthState() {
  const source = ts.transpile(readFileSync(path.join(__dirname, '..', 'src', 'domain', 'auth-initial-state.ts'), 'utf8'), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  });
  const box = { module: { exports: {} }, exports: {} };
  box.exports = box.module.exports;
  vm.runInNewContext(source, box);
  const initial = box.module.exports.shouldInitiallyRestoreSession;
  assert.equal(initial({ clientAvailable: false, configurationError: null, isStaticWebRendering: true }), true);
  assert.equal(initial({ clientAvailable: true, configurationError: null, isStaticWebRendering: false }), true);
  assert.equal(initial({ clientAvailable: false, configurationError: 'ausente', isStaticWebRendering: true }), false);
}
