const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const generatedPath = resolve(__dirname, '../src/data/tcdf-analista-v2.ts');
const sourcePath = resolve(__dirname, '../docs/TCDF_Analista_conteudo_programatico_v2.txt');
const generated = readFileSync(generatedPath, 'utf8');
const sourceLines = readFileSync(sourcePath, 'utf8').split(/\r?\n/);
const arrayMatch = generated.match(/export const tcdfAnalystSyllabusNodes = (\[[\s\S]*\]) as const satisfies readonly SyllabusNode\[\];/);
if (!arrayMatch) throw new Error('Não foi possível ler os nós gerados.');
const nodes = JSON.parse(arrayMatch[1]);
const ids = new Set(nodes.map(({ id }) => id));
const stableKeys = new Set(nodes.map(({ stableKey }) => stableKey));
const sourceContentLines = sourceLines.slice(6).filter((line) => line.trim());

if (stableKeys.size !== nodes.length) throw new Error('StableKeys duplicadas.');
if (ids.size !== nodes.length) throw new Error('IDs duplicados.');
if (sourceContentLines.length !== nodes.length) throw new Error('A quantidade de linhas oficiais e nós diverge.');
for (const node of nodes) {
  if (node.parentId !== null && !ids.has(node.parentId)) throw new Error(`Pai inválido: ${node.stableKey}`);
  if (node.parentId === null && node.kind !== 'SECTION') throw new Error(`Raiz inválida: ${node.stableKey}`);
  if (sourceLines[node.sourceStartLine - 1] !== node.rawSourceText) throw new Error(`Texto bruto divergente: ${node.stableKey}`);
  if (createHash('sha256').update(node.rawSourceText).digest('hex') !== node.rawSourceTextHash) throw new Error(`Hash textual divergente: ${node.stableKey}`);
}

const counts = Object.fromEntries(['SECTION', 'SUBJECT', 'TOPIC', 'SUBTOPIC'].map((kind) => [kind, nodes.filter((node) => node.kind === kind).length]));
console.log(JSON.stringify({ ...counts, totalNodes: nodes.length, uniqueStableKeys: stableKeys.size, hierarchy: 'valid' }, null, 2));
