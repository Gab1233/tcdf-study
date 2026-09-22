const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function loadTs(file) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)(require, module, module.exports);
  return module.exports;
}

const { tcegoA01SyllabusNodes: nodes } = loadTs('src/data/tcego-a01-2026.ts');
const { buildNoticeReadingOutline, filterReadingEntries, normalizeReadingSearch } = loadTs('src/domain/notice-reading-outline.ts');
const before = JSON.stringify(nodes);
const outlines = buildNoticeReadingOutline(nodes);
const subjects = nodes.filter((node) => node.kind === 'SUBJECT');
const normalized = (text) => text.replace(/\s+/g, ' ').trim();
const flatten = (entries) => entries.flatMap((entry) => [entry, ...flatten(entry.children)]);
const reconstruct = (entries) => entries.map((entry) => [entry.text, entry.description || '', reconstruct(entry.children)].filter(Boolean).join(' ')).join(' ');
const subject = (suffix) => subjects.find((node) => node.stableKey.endsWith(`/subject:${suffix}`));
const outline = (suffix) => outlines.get(subject(suffix).id);
const revised = new Set(['nocoes-de-administracao-publica', 'contabilidade-aplicada-ao-setor-publico', 'administracao-geral', 'administracao-estrategica', 'comportamento-organizacional', 'gestao-de-pessoas', 'legislacao-institucional']);

assert.equal(outlines.size, 14);
for (const node of subjects) {
  const entries = outlines.get(node.id);
  assert.equal(normalized(reconstruct(entries)), normalized(node.rawSourceText), `Every word and punctuation mark is preserved in ${node.canonicalText}`);
  const all = flatten(entries);
  assert.equal(new Set(all.map((entry) => entry.key)).size, all.length, 'Reading keys are unique within the subject');
  for (const entry of all) {
    assert(entry.key.startsWith('reading:'), 'Editorial keys cannot be mistaken for persisted UUIDs');
    assert(entry.sourceNodeIds.length > 0);
    assert(entry.sourceNodeIds.every((id) => nodes.some((source) => source.id === id && source.parentId === node.id)), 'Only real source nodes are referenced');
  }
  if (!revised.has(node.stableKey.split('/subject:')[1])) {
    const sourceChildren = nodes.filter((child) => child.parentId === node.id);
    assert.deepEqual(entries.map((entry) => entry.text), sourceChildren.map((child) => child.canonicalText), `${node.canonicalText} stays unchanged`);
    assert(entries.every((entry) => entry.children.length === 0));
  }
}

const legislation = outline('legislacao-institucional');
const legislationSource = nodes.filter((node) => node.parentId === subject('legislacao-institucional').id);
assert.equal(legislation.length, 8, 'Institutional legislation retains its eight original top-level topics');
assert.deepEqual(legislation.map((entry) => entry.sourceNodeIds), legislationSource.map((node) => [node.id]), 'Every topic retains the same original source node');
assert.equal(legislation[0].text, 'Constituição da República Federativa do Brasil de 1988:');
assert.deepEqual(legislation[0].children.map((entry) => entry.text), [
  'Administração Pública;',
  'fiscalização contábil, financeira, orçamentária, operacional e patrimonial;',
  'controle interno e controle externo.',
], 'The comma-separated scope of fiscal oversight remains one compact subtopic');
assert.equal(legislation[1].text, 'Constituição do Estado de Goiás:');
assert.equal(legislation[1].description, 'disposições relativas ao Tribunal de Contas do Estado de Goiás.');
assert(legislation.slice(1, 7).every((entry) => entry.children.length === 0), 'The six remaining topics do not gain artificial children');
assert.deepEqual(legislation.slice(2, 7).map((entry) => entry.text), legislationSource.slice(2, 7).map((node) => node.canonicalText));
assert.equal(legislation[7].children.length, 7);
assert.deepEqual(legislation[7].children.map((entry) => entry.text), [
  '(Resolução Administrativa nº 14/2025, que define a estrutura organizacional com as respectivas competências.',
  'Resolução Administrativa nº 17/2024, que dispõe sobre a Política de Segurança da Informação.',
  'Resolução Normativa nº 5/2024 que regulamenta o tratamento e a proteção de dados pessoais.',
  'Resolução Administrativa nº 24/2024, que dispõe sobre o uso de ferramentas de Inteligência Artificial.',
  'Resolução Administrativa nº 5/2024, que dispõe sobre a Política de Gestão de Pessoas.',
  'Resolução Administrativa nº 19/2024, que dispõe sobre a Política de Comunicação.',
  'Resolução Administrativa nº 15/2024, que dispõe sobre o Sistema de Planejamento e Gestão).',
], 'Each resolution keeps its complete scope and punctuation, including the closing parenthesis');
assert(legislation[7].children[0].text.startsWith('('), 'The opening parenthesis remains adjacent to its original resolution in the reconstructible source');
assert(legislation[7].children[0].displayText.startsWith('Resolução Administrativa'), 'The presentation omits only the opening parenthesis, without losing the scope of the resolution');
const byResolution = filterReadingEntries(legislation, '17/2024');
assert.equal(byResolution.length, 1);
assert.equal(byResolution[0].key, legislation[7].key);
assert.deepEqual(byResolution[0].children, [legislation[7].children[1]], 'Resolution search retains the parent and its original subtopic key');
const oversight = filterReadingEntries(legislation, 'fiscalizacao contabil');
assert.deepEqual(oversight[0].children, [legislation[0].children[1]]);

const publicAdmin = outline('nocoes-de-administracao-publica');
assert.equal(publicAdmin.length, 6);
assert.equal(publicAdmin[0].text, 'Características básicas das organizações formais modernas:');
assert.equal(publicAdmin[0].description, 'tipos de estrutura organizacional, natureza, finalidades e critérios de departamentalização.');
assert.equal(publicAdmin[1].description, 'planejamento, organização, direção, coordenação, comunicação, controle e avaliação;');
assert.equal(publicAdmin[2].text, 'Princípios Básicos da Administração Pública.');
assert.equal(publicAdmin[3].text, 'Gestão da Qualidade:');
assert.equal(publicAdmin[3].children.length, 14);
assert(publicAdmin[3].children[1].text.includes('Decreto nº 9.094/2017;'), 'A legal citation is never split at the decimal-like dot');
assert.equal(publicAdmin[3].children[2].text, 'ferramentas de análise para gestão e planejamento estratégico, tático e operacional;', 'An explanatory comma list remains together');

const casp = outline('contabilidade-aplicada-ao-setor-publico');
assert.equal(casp.length, 5, 'CASP keeps its five existing top-level subjects');
assert.deepEqual(casp[0].children.map((entry) => entry.text), ['NBC TSP Estrutura Conceitual;', 'NBC TSP 01 a 04,', '06 a 13,', '15,', '23,', '25 e', '34.']);
assert.deepEqual(casp[0].children.map((entry) => entry.displayText), ['NBC TSP Estrutura Conceitual', 'NBC TSP 01 a 04', 'NBC TSP 06 a 13', 'NBC TSP 15', 'NBC TSP 23', 'NBC TSP 25', 'NBC TSP 34'], 'Short norm references retain their NBC TSP context in the presentation');
assert.deepEqual(casp[1].children.map((entry) => entry.text), [
  'Parte I – Procedimentos Contábeis Orçamentários;', 'Parte II – Procedimentos Contábeis Patrimoniais;',
  'Parte IV – Plano de Contas Aplicado ao Setor Público;', 'Parte V – Demonstrações Contábeis Aplicadas ao Setor Público.',
]);
assert(!reconstruct(casp).includes('Parte III'), 'No extra MCASP part is invented');
assert.equal(casp[3].text, 'Lei nº 4.320/1964 e alterações.');
assert(casp[0].children.every((entry) => entry.sourceNodeIds.length === 1 && entry.sourceNodeIds[0] === casp[0].sourceNodeIds[0]), 'Reading subitems stay tied to the original aggregate');

assert.equal(outline('administracao-geral').length, 14);
const strategic = outline('administracao-estrategica');
assert.equal(strategic.length, 6);
assert.deepEqual(strategic.slice(0, 2).map((entry) => [entry.text, entry.children.length]), [['Planejamento Estratégico:', 3], ['Ferramentas de diagnóstico:', 3]]);
const behavior = outline('comportamento-organizacional');
assert.equal(behavior.length, 9);
assert.equal(behavior[1].text, 'valores, atitudes e satisfação no trabalho,');
assert.equal(behavior[2].text, 'Personalidade, emoções e motivação,');
const people = outline('gestao-de-pessoas');
assert.equal(people.length, 16);
assert.equal(people[5].text, 'Gestão Estratégica de Recursos Humanos:');
assert.deepEqual(people[5].children.map((entry) => entry.text), ['planejamento;', 'retenção de talentos;', 'plano de carreira;']);
assert.equal(people[6].text, 'Gestão do Conhecimento;');
assert.equal(people.at(-1).text, 'Legislação aplicável ao servidor público estadual (Lei Estadual nº 20.756/2020).');

assert.equal(normalizeReadingSearch('  GESTÃO   PÚBLICA  '), 'gestao publica');
assert.deepEqual(filterReadingEntries(casp, 'NBC TSP'), [casp[0]], 'A heading match keeps every child');
for (const reference of ['NBC TSP 06 a 13', 'NBC TSP 15', 'NBC TSP 25', 'NBC TSP 34']) {
  const found = filterReadingEntries(casp, reference);
  assert.equal(found.length, 1);
  assert.equal(found[0].key, casp[0].key, 'A specific norm match preserves the NBC TSP parent');
  assert.equal(found[0].children.length, 1);
  assert.equal(found[0].children[0].displayText, reference, 'Search includes the contextual display label');
}
const byPart = filterReadingEntries(casp, 'patrimoniais');
assert.equal(byPart.length, 1);
assert.equal(byPart[0].key, casp[1].key);
assert.deepEqual(byPart[0].children, [casp[1].children[1]], 'A child match retains the parent and stable original key');
assert.equal(filterReadingEntries(publicAdmin, 'departamentalizacao')[0].key, publicAdmin[0].key, 'Search includes descriptions and ignores accents');
assert.deepEqual(filterReadingEntries(casp, 'xyz-inexistente'), []);
assert.deepEqual(filterReadingEntries(casp, '  '), casp);
assert.deepEqual([...buildNoticeReadingOutline([...nodes].reverse())], [...outlines], 'Input/query order does not renumber reading entries');

// A future source revision must fall back to the original catalogue, not apply stale spans.
const changedNodes = structuredClone(nodes);
const changedSubject = changedNodes.find((node) => node.id === subject('nocoes-de-administracao-publica').id);
changedSubject.rawSourceText = changedSubject.rawSourceText.replace('Gestão da Qualidade:', 'Título alterado em fonte futura:');
for (const node of changedNodes.filter((node) => node.parentId === changedSubject.id)) {
  node.rawSourceText = node.rawSourceText.replace('Gestão da Qualidade:', 'Título alterado em fonte futura:');
  node.canonicalText = node.rawSourceText;
}
const fallback = buildNoticeReadingOutline(changedNodes).get(changedSubject.id);
assert.equal(fallback.length, 5);
assert(fallback.every((entry) => entry.children.length === 0));
assert.equal(normalized(reconstruct(fallback)), normalized(changedSubject.rawSourceText));
assert.equal(JSON.stringify(nodes), before, 'Reading and filtering never mutate the official catalogue, node IDs or coverage inputs');
assert.equal(nodes.length, 172);
assert.equal(nodes.filter((node) => node.kind === 'SUBTOPIC').length, 0);
console.log('Edital: sete hierarquias editoriais validadas, Legislação com oito tópicos e dez subtópicos, fonte integral preservada, busca contextual e sete disciplinas intactas; nenhum nó persistido criado.');
