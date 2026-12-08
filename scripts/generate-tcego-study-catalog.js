// Reproducible, additive materialization of the approved reading hierarchy.
// This script writes local files only. It never connects to a database.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert/strict');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const loadTs = (file) => {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', output)(require, module, module.exports);
  return module.exports;
};
const { tcegoA01Notice: notice, tcegoA01NoticeImport: originalImport, tcegoA01SyllabusNodes: originalNodes } = loadTs('src/data/tcego-a01-2026.ts');
const { buildNoticeReadingOutline } = loadTs('src/domain/notice-reading-outline.ts');
// Work from the immutable imported source spans. Every span is checked against
// its stored hash; editorial splitting never replaces the original import checksum.
for (const node of originalNodes) assert.equal(crypto.createHash('sha256').update(node.rawSourceText).digest('hex'), node.rawSourceTextHash, `Original source span changed: ${node.id}`);
const before = JSON.stringify(originalNodes);
const timestamp = '2026-09-22T00:00:00.000Z';
const method = 'tcego-a01-editorial-study-units-v1';
const uuid = (key) => {
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
};
const importId = uuid(`${notice.stableKey}:import:${method}`);
const normalized = (value) => value.replace(/\s+/g, ' ').trim();
const fullText = (entry) => [entry.text, entry.description || '', ...entry.children.map(fullText)].filter(Boolean).join(' ');
const originalById = new Map(originalNodes.map((node) => [node.id, node]));
const outlines = buildNoticeReadingOutline(originalNodes);
// Freeze the already released 01200 hierarchy. Later editorial refinements are
// separate additive versions and must never rewrite its data or migration.
const legislation = originalNodes.find((node) => node.kind === 'SUBJECT' && node.stableKey.endsWith('/subject:legislacao-institucional'));
outlines.set(legislation.id, originalNodes.filter((node) => node.parentId === legislation.id).map((node) => ({ key: `reading:node:${node.id}`, text: node.canonicalText, children: [], sourceNodeIds: [node.id] })));
const activeIds = new Set(originalNodes.filter((node) => ['SECTION', 'SUBJECT'].includes(node.kind)).map((node) => node.id));
const newNodes = [];
const readingIds = {};
const sourceIds = {};
const display = {};
const subjects = originalNodes.filter((node) => node.kind === 'SUBJECT').sort((a, b) => a.orderPath.localeCompare(b.orderPath));

function walk(entries, parent, subject, labelPrefix, relative = []) {
  entries.forEach((entry, index) => {
    const position = index + 1;
    const indices = [...relative, position];
    const label = `${labelPrefix}.${position}`;
    const raw = fullText(entry);
    const kind = relative.length ? 'SUBTOPIC' : 'TOPIC';
    const candidates = entry.sourceNodeIds.map((id) => originalById.get(id));
    // Reuse only the exact same content scope with the exact same parent and kind.
    // A large historical aggregate can never be reused for just one new child.
    const reusable = candidates.length === 1 && candidates[0].parentId === parent.id && candidates[0].kind === kind && normalized(candidates[0].rawSourceText) === normalized(raw) ? candidates[0] : null;
    let node = reusable;
    if (!node) {
      const stableKey = `${subject.stableKey}/reading-unit:${indices.join('.')}`;
      const id = uuid(stableKey);
      // Reserved physical slots avoid the immutable original unique order paths.
      const orderPath = `${parent.orderPath}.${String(5000 + position).padStart(4, '0')}`;
      const lines = candidates.flatMap((candidate) => [candidate.sourceStartLine, candidate.sourceEndLine]);
      node = {
        id, officialNoticeId: notice.id, parentId: parent.id, stableKey, kind,
        originalReference: null, rawSourceText: raw,
        canonicalText: [entry.displayText || entry.text, entry.description || ''].filter(Boolean).join(' '),
        position, depth: parent.depth + 1, orderPath,
        sourceStartLine: Math.min(...lines), sourceEndLine: Math.max(...lines),
        rawSourceTextHash: crypto.createHash('sha256').update(raw).digest('hex'),
        createdByImportId: importId, lastSeenImportId: importId,
        provenance: { kind: 'OFFICIAL_SOURCE', sourceEntityId: importId, sourceField: `docs/${notice.sourceFileName}; editorial-span:${indices.join('.')}; source-nodes:${entry.sourceNodeIds.join(',')}`, methodologyVersion: method, recordedAt: timestamp },
      };
      newNodes.push(node);
    }
    assert(!activeIds.has(node.id), `Two reading items cannot configure the same real node: ${entry.key}`);
    activeIds.add(node.id);
    readingIds[entry.key] = node.id;
    sourceIds[node.id] = entry.sourceNodeIds;
    display[node.id] = { label, text: entry.displayText || entry.text, ...(entry.description ? { description: entry.description } : {}), position, orderPath: `${subject.orderPath}.${indices.map((n) => String(n).padStart(4, '0')).join('.')}` };
    walk(entry.children, node, subject, label, indices);
  });
}

subjects.forEach((subject, index) => {
  display[subject.id] = { label: String(index + 1), text: subject.canonicalText, position: subject.position, orderPath: subject.orderPath };
  assert.equal(normalized(outlines.get(subject.id).map(fullText).join(' ')), normalized(subject.rawSourceText), `Content loss in ${subject.canonicalText}`);
  walk(outlines.get(subject.id), subject, subject, String(index + 1));
});

const allNodes = [...originalNodes, ...newNodes].map((node) => ({ ...node, activeForStudy: activeIds.has(node.id) }));
const activeNodes = allNodes.filter((node) => node.activeForStudy).sort((a, b) => (display[a.id]?.orderPath || a.orderPath).localeCompare(display[b.id]?.orderPath || b.orderPath));
const legacyNodes = allNodes.filter((node) => !node.activeForStudy);
const allById = new Map(allNodes.map((node) => [node.id, node]));
assert.equal(JSON.stringify(originalNodes), before, 'The original catalog must remain immutable.');
assert.deepEqual(['SECTION', 'SUBJECT', 'TOPIC', 'SUBTOPIC'].map((kind) => activeNodes.filter((node) => node.kind === kind).length), [2, 14, 195, 34]);
assert.equal(new Set(allNodes.map((node) => node.id)).size, allNodes.length);
assert.equal(new Set(allNodes.map((node) => node.stableKey)).size, allNodes.length);
assert.equal(new Set(allNodes.map((node) => node.orderPath)).size, allNodes.length);
for (const node of activeNodes) if (node.parentId) assert(activeIds.has(node.parentId), `Inactive parent for ${node.stableKey}`);
for (const node of newNodes) {
  assert.equal(node.depth, allById.get(node.parentId).depth + 1);
  assert.equal(node.originalReference, null, 'Editorial numbering must never become an official reference.');
  assert(sourceIds[node.id].every((id) => originalById.has(id)), 'The source relation must point at unchanged original nodes.');
}

const noticeImport = { ...originalImport, id: importId, parserVersion: method, startedAt: timestamp, finishedAt: timestamp, reviewedAt: timestamp, reviewedBy: null, reviewNote: 'Divisão editorial aprovada para configuração individual. Texto oficial preservado; numeração editorial, sem declaração de novos itens pela banca. Identidades anteriores preservadas para histórico; nenhum estado pessoal foi distribuído.', insertedCount: newNodes.length, updatedCount: legacyNodes.length, unchangedCount: originalNodes.length - legacyNodes.length };
const json = (value) => JSON.stringify(value, null, 2);
const generated = `// Generated by scripts/generate-tcego-study-catalog.js. Do not edit manually.\n// Includes immutable historical aggregates plus independently persisted study items.\nimport type { NoticeImport, SyllabusNode, UUID } from '@/domain/models';\nimport { tcegoA01SyllabusNodes } from './tcego-a01-2026';\n\nexport const tcegoStudyCatalogImport = ${json(noticeImport)} as const satisfies NoticeImport;\n\nexport const tcegoStudyRetiredNodeIds = ${json(legacyNodes.map((node) => node.id))} as const;\nconst retiredIds: ReadonlySet<string> = new Set(tcegoStudyRetiredNodeIds);\n\nexport const tcegoStudyNewNodes = ${json(newNodes.map((node) => ({ ...node, activeForStudy: true })))} as const satisfies readonly SyllabusNode[];\n\nexport const tcegoStudyCatalogNodes: readonly SyllabusNode[] = [...tcegoA01SyllabusNodes.map((node) => ({ ...node, activeForStudy: !retiredIds.has(node.id) })), ...tcegoStudyNewNodes];\n\nexport const tcegoStudyReadingNodeIds: Readonly<Record<string, UUID>> = ${json(readingIds)};\n\nexport const tcegoStudySourceNodeIds: Readonly<Record<string, readonly UUID[]>> = ${json(sourceIds)};\n\nexport const tcegoStudyDisplayByNodeId: Readonly<Record<string, { label: string; text: string; description?: string; position: number; orderPath: string }>> = ${json(display)};\n\nexport const tcegoStudyActiveNodes: readonly SyllabusNode[] = tcegoStudyCatalogNodes.filter((node) => node.activeForStudy).sort((a,b) => (tcegoStudyDisplayByNodeId[a.id]?.orderPath ?? a.orderPath).localeCompare(tcegoStudyDisplayByNodeId[b.id]?.orderPath ?? b.orderPath));\n`;
const q = (value) => value == null ? 'null' : `'${String(value).replace(/'/g, "''")}'`;
const values = (node) => [node.id, node.officialNoticeId, node.parentId, node.stableKey, node.kind, node.originalReference, node.rawSourceText, node.canonicalText, node.position, node.depth, node.orderPath, node.sourceStartLine, node.sourceEndLine, node.rawSourceTextHash, node.createdByImportId, node.lastSeenImportId, node.provenance.kind, node.provenance.sourceEntityId, node.provenance.sourceField, node.provenance.methodologyVersion, node.provenance.recordedAt].map(q).join(',');
const columns = 'id,official_notice_id,parent_id,stable_key,kind,original_reference,raw_source_text,canonical_text,position,depth,order_path,source_start_line,source_end_line,raw_source_text_hash,created_by_import_id,last_seen_import_id,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at';
const importColumns = 'id,official_notice_id,source_checksum_sha256,parser_version,stable_key_algorithm_version,execution_status,review_status,started_at,finished_at,reviewed_at,reviewed_by,review_note,inserted_count,updated_count,unchanged_count,rejected_count,technical_error_summary';
const importValues = [noticeImport.id, noticeImport.officialNoticeId, noticeImport.sourceChecksumSha256, noticeImport.parserVersion, noticeImport.stableKeyAlgorithmVersion, noticeImport.executionStatus, noticeImport.reviewStatus, noticeImport.startedAt, noticeImport.finishedAt, noticeImport.reviewedAt, noticeImport.reviewedBy, noticeImport.reviewNote, noticeImport.insertedCount, noticeImport.updatedCount, noticeImport.unchangedCount, noticeImport.rejectedCount, noticeImport.technicalErrorSummary].map(q).join(',');
const sql = `-- Prepared additive migration; never executed remotely by the generator.
-- The catalog keeps the original rows and all existing user references intact.
-- Only new editorial nodes and active_for_study metadata are introduced.
begin;
alter table public.syllabus_nodes add column if not exists active_for_study boolean not null default true;
comment on column public.syllabus_nodes.active_for_study is 'Current operational content. False retains a replaced aggregate for historical references; it never rewrites personal progress.';

do $$ begin
 if not exists(select 1 from public.official_notices where id=${q(notice.id)} and source_checksum_sha256=${q(notice.sourceChecksumSha256)}) then raise exception 'The TCE-GO source catalog differs from the reviewed source'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id=${q(notice.id)} and id in (${originalNodes.map((node) => q(node.id)).join(',')}))<>${originalNodes.length} then raise exception 'The original TCE-GO catalog is incomplete'; end if;
 if exists(select 1 from (values ${originalNodes.map((node) => `(${q(node.id)}::uuid,${q(node.stableKey)},${q(node.parentId)}::uuid,${q(node.kind)},${q(node.rawSourceTextHash)})`).join(',\n')}) expected(id,stable_key,parent_id,kind,raw_hash) left join public.syllabus_nodes actual on actual.id=expected.id where actual.id is null or actual.stable_key<>expected.stable_key or actual.parent_id is distinct from expected.parent_id or actual.kind<>expected.kind or actual.raw_source_text_hash<>expected.raw_hash) then raise exception 'The original source identities differ from the reviewed catalog'; end if;
end $$;

-- A separate import records the editorial method; no official item numbers are invented.
insert into public.notice_imports(${importColumns}) values(${importValues}) on conflict(id) do nothing;

-- Parent nodes precede their children. Existing IDs are validated below, not overwritten.
${newNodes.map((node) => `insert into public.syllabus_nodes(${columns},active_for_study) values(${values(node)},true) on conflict(id) do nothing;`).join('\n')}

-- Historical aggregate settings and records remain untouched and recoverable.
update public.syllabus_nodes set active_for_study=false where id in (${legacyNodes.map((node) => q(node.id)).join(',')}) and official_notice_id=${q(notice.id)};

do $$ begin
 if not exists(select 1 from public.notice_imports where id=${q(importId)} and official_notice_id=${q(notice.id)} and parser_version=${q(method)} and source_checksum_sha256=${q(notice.sourceChecksumSha256)} and execution_status='SUCCEEDED' and review_status='APPROVED') then raise exception 'The editorial import differs from the expected version'; end if;
${newNodes.map((node) => ` if not exists(select 1 from public.syllabus_nodes where id=${q(node.id)} and stable_key=${q(node.stableKey)} and parent_id=${q(node.parentId)} and kind=${q(node.kind)} and raw_source_text=${q(node.rawSourceText)} and canonical_text=${q(node.canonicalText)} and raw_source_text_hash=${q(node.rawSourceTextHash)} and official_notice_id=${q(notice.id)} and order_path=${q(node.orderPath)} and position=${node.position} and depth=${node.depth} and created_by_import_id=${q(importId)} and last_seen_import_id=${q(importId)} and provenance_kind='OFFICIAL_SOURCE' and provenance_source_entity_id=${q(importId)} and provenance_methodology_version=${q(method)} and original_reference is null and active_for_study) then raise exception 'Editorial node mismatch: ${node.id}'; end if;`).join('\n')}
 if (select count(*) from public.syllabus_nodes where official_notice_id=${q(notice.id)} and active_for_study)<>${activeNodes.length} then raise exception 'Unexpected active TCE-GO catalog'; end if;
 if exists(select 1 from public.syllabus_nodes child join public.syllabus_nodes parent on parent.id=child.parent_id where child.official_notice_id=${q(notice.id)} and child.active_for_study and not parent.active_for_study) then raise exception 'An active study item has a historical parent'; end if;
end $$;
commit;
`;

const outputs = [
  ['src/data/tcego-study-catalog-v12.ts', generated],
  ['supabase/migrations/20260922001200_tcego_individual_study_items.sql', sql],
];
for (const [file, contents] of outputs) {
  if (process.argv.includes('--check') || file.startsWith('supabase/migrations/')) assert.equal(fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n'), contents, `Historical artifact differs: ${file}`);
  else fs.writeFileSync(path.join(root, file), contents);
}
console.log(`Individual TCE-GO catalog: ${activeNodes.length} active nodes (195 topics, 34 subtopics), ${newNodes.length} additions, ${legacyNodes.length} preserved historical aggregates. Original files untouched.`);
