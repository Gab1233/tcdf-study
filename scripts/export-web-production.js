const { spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REQUIRED_VARIABLES = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];

function parseEnvFile(contents) {
  const values = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new Error('O arquivo production contém uma linha inválida.');
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} terminou com código ${result.status}.`);
}

function main(argv = process.argv.slice(2)) {
  const sourceIndex = argv.indexOf('--source');
  const suppliedSource = sourceIndex >= 0 ? argv[sourceIndex + 1] : null;
  if (sourceIndex >= 0 && !suppliedSource) throw new Error('Informe um arquivo após --source.');

  const temporaryRoot = process.env.TCDF_WEB_EXPORT_TEST_TEMP_ROOT || os.tmpdir();
  const temporaryDirectory = suppliedSource ? null : mkdtempSync(path.join(temporaryRoot, 'tcdf-eas-production-'));
  const source = suppliedSource ? path.resolve(suppliedSource) : path.join(temporaryDirectory, 'production.env');
  const npmCli = resolveNpmCli();
  const expoCli = process.env.TCDF_WEB_EXPORT_TEST_EXPO_CLI || require.resolve('expo/bin/cli');

  try {
    if (!suppliedSource) {
      console.log('Obtendo as variáveis do ambiente production do projeto Expo (sem alterar .env ou .env.local)...');
      run(process.execPath, [npmCli, 'exec', '--yes', '--', 'eas-cli@latest', 'env:pull', '--environment', 'production', '--path', source, '--non-interactive']);
    }

    const pulled = parseEnvFile(readFileSync(source, 'utf8'));
    const selected = Object.fromEntries(REQUIRED_VARIABLES.map((name) => [name, pulled[name] ?? '']));
    const cleanEnvironment = { ...process.env };
    for (const name of Object.keys(cleanEnvironment)) {
      if (name.startsWith('EXPO_PUBLIC_')) delete cleanEnvironment[name];
    }
    Object.assign(cleanEnvironment, selected);
    cleanEnvironment.EXPO_NO_DOTENV = '1';

    console.log('Validando exclusivamente as variáveis production selecionadas (valores ocultos)...');
    run(process.execPath, [path.join(__dirname, 'validate-build-env.js')], { env: cleanEnvironment });
    console.log('Exportando a Web somente após a validação...');
    run(process.execPath, [expoCli, 'export', '--platform', 'web', '--clear'], { env: cleanEnvironment });
    console.log('Validando arquivos e rotas da exportação estática...');
    run(process.execPath, [path.join(__dirname, 'validate-web-export.js')], { env: cleanEnvironment });
  } finally {
    if (temporaryDirectory) rmSync(temporaryDirectory, { force: true, recursive: true });
  }
}

function resolveNpmCli() {
  const candidates = [
    process.env.TCDF_WEB_EXPORT_TEST_NPM_CLI,
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(Boolean);
  const npmCli = candidates.find(existsSync);
  if (!npmCli) {
    throw new Error('Não foi possível localizar o entrypoint JavaScript do npm. Execute por npm.cmd run export:web:production.');
  }
  return npmCli;
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

module.exports = { parseEnvFile, resolveNpmCli };
