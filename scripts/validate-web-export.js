const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const dist = path.resolve(process.argv[2] || 'dist');
const routes = [
  '', 'conta', 'edital', 'metas', 'diagnostico', 'dashboard', 'plano',
  'registrar', 'questoes', 'revisoes', 'simulados', 'discursivas',
];

assert.ok(existsSync(dist), `Diretório de exportação ausente: ${dist}`);
for (const route of routes) {
  const candidates = route
    ? [path.join(dist, `${route}.html`), path.join(dist, route, 'index.html')]
    : [path.join(dist, 'index.html')];
  assert.ok(candidates.some(existsSync), `Rota /${route} não foi gerada como HTML estático.`);
}

const files = walk(dist);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
assert.ok(files.some((file) => /(?:^|[\\/])_expo[\\/].+\.js$/.test(file)), 'Bundle JavaScript de _expo ausente.');
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  assert.doesNotMatch(html, /service_role|sb_secret_/i, `${file} contém marcador de credencial proibida.`);
  for (const match of html.matchAll(/(?:src|href)=["'](\/[^"'#?]+)["']/g)) {
    const relative = decodeURIComponent(match[1]).replace(/^\/+|\/+$/g, '');
    const targets = !relative
      ? [path.join(dist, 'index.html')]
      : path.extname(relative)
      ? [path.join(dist, relative)]
      : [path.join(dist, `${relative}.html`), path.join(dist, relative, 'index.html')];
    assert.ok(targets.some(existsSync), `Destino local ausente em ${file}: ${match[1]}`);
  }
}

console.log(`${routes.length} rotas estáticas, assets referenciados e ausência de marcadores secretos foram validados.`);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  });
}
