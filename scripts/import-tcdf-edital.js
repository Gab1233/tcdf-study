const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const sourceRelativePath = 'docs/TCDF_Analista_conteudo_programatico_v2.txt';
const sourcePath = resolve(root, sourceRelativePath);
const outputPath = resolve(root, 'src/data/tcdf-analista-v2.ts');
const noticeStableKey = 'official-notice:tcdf:analista:v2';
const parserVersion = 'tcdf-text-parser-v1';
const importedAt = '2026-09-10T00:00:00.000Z';

const hash = (value) => createHash('sha256').update(value).digest('hex');

function deterministicUuid(value) {
  const bytes = hash(value).slice(0, 32).split('');
  // UUIDv8 reserves the payload for application-defined deterministic data.
  bytes[12] = '8';
  bytes[16] = '8';
  const hex = bytes.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const noticeId = deterministicUuid(noticeStableKey);
const importId = deterministicUuid(`${noticeStableKey}/import:${parserVersion}`);
const source = readFileSync(sourcePath, 'utf8');
const sourceChecksumSha256 = hash(source);
const lines = source.split(/\r?\n/);

function slug(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeId(stableKey) {
  return deterministicUuid(stableKey);
}

function provenance(lineNumber) {
  return {
    kind: 'OFFICIAL_SOURCE',
    sourceEntityId: importId,
    sourceField: `${sourceRelativePath}:${lineNumber}`,
    methodologyVersion: parserVersion,
    recordedAt: importedAt,
  };
}

const nodes = [];
const childCounts = new Map();
const numberedNodes = new Map();
let section = null;
let subject = null;

function addNode({ kind, reference, rawSourceText, canonicalText, parent, lineNumber, stableKey }) {
  const parentKey = parent?.stableKey ?? 'root';
  const position = (childCounts.get(parentKey) ?? 0) + 1;
  childCounts.set(parentKey, position);
  const orderPath = parent ? `${parent.orderPath}.${String(position).padStart(4, '0')}` : String(position).padStart(4, '0');
  const node = {
    id: makeId(stableKey),
    officialNoticeId: noticeId,
    parentId: parent?.id ?? null,
    stableKey,
    kind,
    originalReference: reference,
    rawSourceText,
    canonicalText,
    position,
    depth: parent ? parent.depth + 1 : 0,
    orderPath,
    sourceStartLine: lineNumber,
    sourceEndLine: lineNumber,
    rawSourceTextHash: hash(rawSourceText),
    createdByImportId: importId,
    lastSeenImportId: importId,
    provenance: provenance(lineNumber),
  };
  nodes.push(node);
  return node;
}

for (let index = 6; index < lines.length; index += 1) {
  const rawSourceText = lines[index];
  const trimmed = rawSourceText.trim();
  if (!trimmed) continue;
  const lineNumber = index + 1;

  const sectionMatch = trimmed.match(/^(15\.1\.\d+)\s+(.+)$/);
  if (sectionMatch) {
    const [, reference, canonicalText] = sectionMatch;
    section = addNode({
      kind: 'SECTION',
      reference,
      rawSourceText,
      canonicalText,
      parent: null,
      lineNumber,
      stableKey: `${noticeStableKey}/section:${reference}`,
    });
    subject = null;
    numberedNodes.clear();
    continue;
  }

  if (/^[\p{Lu}\d][\p{Lu}\dÁÉÍÓÚÂÊÔÃÕÇÜ /,()–-]+:$/u.test(trimmed)) {
    if (!section) throw new Error(`Disciplina sem seção na linha ${lineNumber}.`);
    const canonicalText = trimmed.slice(0, -1);
    subject = addNode({
      kind: 'SUBJECT',
      reference: null,
      rawSourceText,
      canonicalText,
      parent: section,
      lineNumber,
      stableKey: `${section.stableKey}/subject:${slug(canonicalText)}`,
    });
    numberedNodes.clear();
    continue;
  }

  const itemMatch = trimmed.match(/^(\d+(?:\.\d+)*)\s+(.+)$/);
  if (!itemMatch || !subject) throw new Error(`Linha não reconhecida: ${lineNumber}: ${rawSourceText}`);
  const [, reference, canonicalText] = itemMatch;
  const referenceParts = reference.split('.');
  const parentReference = referenceParts.slice(0, -1).join('.');
  const parent = parentReference ? numberedNodes.get(parentReference) : subject;
  if (!parent) throw new Error(`Pai ${parentReference} ausente para o item ${reference}, linha ${lineNumber}.`);
  const node = addNode({
    kind: referenceParts.length === 1 ? 'TOPIC' : 'SUBTOPIC',
    reference,
    rawSourceText,
    canonicalText,
    parent,
    lineNumber,
    stableKey: `${subject.stableKey}/item:${reference}`,
  });
  numberedNodes.set(reference, node);
}

const stableKeys = new Set(nodes.map(({ stableKey }) => stableKey));
if (stableKeys.size !== nodes.length) throw new Error('A importação produziu stableKeys duplicadas.');
for (const node of nodes) {
  if (node.parentId && !nodes.some(({ id }) => id === node.parentId)) {
    throw new Error(`Pai ausente para ${node.stableKey}.`);
  }
}

const officialNotice = {
  id: noticeId,
  stableKey: noticeStableKey,
  authority: 'TCDF',
  exam: 'TCDF',
  role: 'Analista',
  versionLabel: 'v2',
  sourceFileName: 'TCDF_Analista_conteudo_programatico_v2.txt',
  sourceChecksumSha256,
  supersedesNoticeId: null,
  createdAt: importedAt,
};

const noticeImport = {
  id: importId,
  officialNoticeId: noticeId,
  sourceChecksumSha256,
  parserVersion,
  stableKeyAlgorithmVersion: 3,
  executionStatus: 'SUCCEEDED',
  reviewStatus: 'PENDING_REVIEW',
  startedAt: importedAt,
  finishedAt: importedAt,
  reviewedAt: null,
  reviewedBy: null,
  reviewNote: null,
  insertedCount: nodes.length,
  updatedCount: 0,
  unchangedCount: 0,
  rejectedCount: 0,
  technicalErrorSummary: null,
};

const counts = {
  sections: nodes.filter(({ kind }) => kind === 'SECTION').length,
  subjects: nodes.filter(({ kind }) => kind === 'SUBJECT').length,
  topics: nodes.filter(({ kind }) => kind === 'TOPIC').length,
  subtopics: nodes.filter(({ kind }) => kind === 'SUBTOPIC').length,
  totalNodes: nodes.length,
};

const output = `// Gerado por scripts/import-tcdf-edital.js. Não edite manualmente.\n` +
  `import type { NoticeImport, OfficialNotice, SyllabusNode } from '@/domain/models';\n\n` +
  `export const tcdfAnalystNoticeV2 = ${JSON.stringify(officialNotice, null, 2)} as const satisfies OfficialNotice;\n\n` +
  `export const tcdfAnalystNoticeV2Import = ${JSON.stringify(noticeImport, null, 2)} as const satisfies NoticeImport;\n\n` +
  `export const tcdfAnalystSyllabusNodes = ${JSON.stringify(nodes, null, 2)} as const satisfies readonly SyllabusNode[];\n\n` +
  `export const tcdfAnalystSyllabusCounts = ${JSON.stringify(counts, null, 2)} as const;\n`;

mkdirSync(resolve(outputPath, '..'), { recursive: true });
writeFileSync(outputPath, output);
console.log(JSON.stringify({ sourceChecksumSha256, ...counts }, null, 2));
