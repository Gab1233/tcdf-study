const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const dist = path.resolve(process.argv[2] || 'dist');
const routes = [
  '', 'conta', 'edital', 'metas', 'diagnostico', 'dashboard', 'plano',
  'registrar', 'questoes', 'revisoes', 'simulados', 'discursivas', 'progresso', 'mais', 'historico',
];

assert.ok(existsSync(dist), `Diretório de exportação ausente: ${dist}`);
for (const route of routes) {
  const candidates = route
    ? [path.join(dist, `${route}.html`), path.join(dist, route, 'index.html')]
    : [path.join(dist, 'index.html')];
  assert.ok(candidates.some(existsSync), `Rota /${route} não foi gerada como HTML estático.`);
}
assert.match(readFileSync(path.join(dist, 'index.html'), 'utf8'), /Restaurando sua sessão/, 'A primeira renderização configurada não exibiu o estado de restauração da sessão.');

const files = walk(dist);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
assert.ok(files.some((file) => /(?:^|[\\/])_expo[\\/].+\.js$/.test(file)), 'Bundle JavaScript de _expo ausente.');
const textualFiles = files.filter((file) => /\.(?:css|html|js|json|map|svg|txt|xml)$/i.test(file));
const credentialShape = /(?:sb_secret_[A-Za-z0-9_-]{8,}|service_role[.:=_-][A-Za-z0-9_-]{8,})/i;
for (const file of textualFiles) {
  assert.doesNotMatch(readFileSync(file, 'utf8'), credentialShape, `${file} contém valor com formato de credencial proibida.`);
}
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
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

console.log(`${routes.length} rotas estáticas e destinos locais foram encontrados; ${textualFiles.length} arquivos textuais publicados não contêm valores com os formatos proibidos verificados.`);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  });
}
