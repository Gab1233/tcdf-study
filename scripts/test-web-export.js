const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseEnvFile } = require('./export-web-production');

assert.deepEqual(parseEnvFile('# comentário\r\nA=one\r\nexport B="two"\r\nC=\'three\'\r\n'), {
  A: 'one', B: 'two', C: 'three',
});
assert.throws(() => parseEnvFile('linha inválida'), /linha inválida/);

const fixtureDirectory = mkdtempSync(path.join(os.tmpdir(), 'tcdf-web-export-test-'));
try {
  const valid = path.join(fixtureDirectory, 'valid.env');
  const invalid = path.join(fixtureDirectory, 'invalid.env');
  writeFileSync(valid, 'EXPO_PUBLIC_SUPABASE_URL=https://synthetic-ref.supabase.co\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic\n');
  writeFileSync(invalid, 'EXPO_PUBLIC_SUPABASE_URL=https://example.supabase.co\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_secret_forbidden\n');

  const cleanEnvironment = { PATH: process.env.PATH };
  const invalidResult = require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, 'export-web-production.js'), '--source', invalid], {
    encoding: 'utf8', env: cleanEnvironment,
  });
  assert.notEqual(invalidResult.status, 0);
  assert.match(`${invalidResult.stdout}${invalidResult.stderr}`, /placeholder|proibido/i);
  assert.doesNotMatch(`${invalidResult.stdout}${invalidResult.stderr}`, /sb_secret_forbidden/);
} finally {
  rmSync(fixtureDirectory, { force: true, recursive: true });
}

console.log('Parser production, rejeição antes da exportação e ocultação de valores passaram.');
