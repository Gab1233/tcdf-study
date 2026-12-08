// Additive 01300 generation. No remote access and no historical migration writes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const localRequire = (name) => {
    if (name.startsWith('@/') || name.startsWith('.')) {
      const resolved = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : path.resolve(path.dirname(file), name);
      return load(resolved.endsWith('.ts') ? resolved : `${resolved}.ts`);
    }
    return require(name);
  };
  new Function('require', 'module', 'exports', source)(localRequire, module, module.exports);
  return module.exports;
}
const { tcegoA01Notice: notice, tcegoA01SyllabusNodes: originalNodes } = load('src/data/tcego-a01-2026.ts');
const v12 = load('src/data/tcego-study-catalog-v12.ts');
const { buildNoticeReadingOutline } = load('src/domain/notice-reading-outline.ts');
const subject = originalNodes.find((node) => node.kind === 'SUBJECT' && node.stableKey.endsWith('/subject:legislacao-institucional'));
const parents = originalNodes.filter((node) => node.parentId === subject.id).sort((a,b) => a.position - b.position);
const entries = buildNoticeReadingOutline(originalNodes).get(subject.id);
const fullText = (entry) => [entry.text, entry.description || '', ...entry.children.map(fullText)].filter(Boolean).join(' ');
const normalized = (value) => value.replace(/\s+/g, ' ').trim();
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const uuid = (key) => { const h = hash(key); return `${h.slice(0,8)}-${h.slice(8,12)}-8${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`; };
const method = 'tcego-a01-institutional-legislation-units-v1';
const timestamp = '2026-09-22T01:00:00.000Z';
const importId = uuid(`${notice.stableKey}:import:${method}`);
const subjectLabel = v12.tcegoStudyDisplayByNodeId[subject.id].label;
assert.equal(v12.tcegoStudyCatalogNodes.length, 251, 'The frozen 01200 catalog changed.');
assert.equal(parents.length, 8);
assert.equal(entries.length, 8);
assert.deepEqual(entries.map((entry) => entry.children.length), [3,0,0,0,0,0,0,7], 'Only the agreed two institutional groups may be split.');
const newNodes = [];
const readingIds = {};
const sourceIds = {};
const display = {};
for (const [index, entry] of entries.entries()) {
  const parent = parents[index];
  const position = index + 1;
  assert.equal(normalized(fullText(entry)), normalized(parent.rawSourceText), `Parent content scope changed: ${parent.id}`);
  assert.deepEqual(entry.sourceNodeIds, [parent.id]);
  readingIds[entry.key] = parent.id;
  sourceIds[parent.id] = [parent.id];
  display[parent.id] = { label: `${subjectLabel}.${position}`, text: entry.displayText || entry.text, ...(entry.description ? { description: entry.description } : {}), position, orderPath: parent.orderPath };
  for (const [childIndex, child] of entry.children.entries()) {
    assert.equal(child.children.length, 0, 'This migration introduces only one subtopic level.');
    assert.deepEqual(child.sourceNodeIds, [parent.id]);
    const childPosition = childIndex + 1;
    const stableKey = `${subject.stableKey}/reading-unit:${position}.${childPosition}`;
    const rawSourceText = fullText(child);
    const node = {
      id: uuid(stableKey), officialNoticeId: notice.id, parentId: parent.id, stableKey, kind: 'SUBTOPIC',
      originalReference: null, rawSourceText,
      canonicalText: [child.displayText || child.text, child.description || ''].filter(Boolean).join(' '),
      position: childPosition, depth: parent.depth + 1, orderPath: `${parent.orderPath}.${String(5000 + childPosition).padStart(4,'0')}`,
      sourceStartLine: parent.sourceStartLine, sourceEndLine: parent.sourceEndLine, rawSourceTextHash: hash(rawSourceText),
      createdByImportId: importId, lastSeenImportId: importId,
      provenance: { kind: 'OFFICIAL_SOURCE', sourceEntityId: importId, sourceField: `docs/${notice.sourceFileName}; editorial-span:${position}.${childPosition}; source-nodes:${parent.id}`, methodologyVersion: method, recordedAt: timestamp },
      activeForStudy: true,
    };
    newNodes.push(node);
    readingIds[child.key] = node.id;
    sourceIds[node.id] = [parent.id];
    display[node.id] = { label: `${subjectLabel}.${position}.${childPosition}`, text: child.displayText || child.text, ...(child.description ? {description: child.description} : {}), position: childPosition, orderPath: `${parent.orderPath}.${String(childPosition).padStart(4,'0')}` };
  }
}
assert.equal(newNodes.length, 10);
const allNodes = [...v12.tcegoStudyCatalogNodes, ...newNodes];
assert.equal(allNodes.length, 261);
assert.equal(allNodes.filter((node) => node.activeForStudy !== false).length, 255);
assert.equal(new Set(allNodes.map((node) => node.id)).size, allNodes.length);
assert.equal(new Set(allNodes.map((node) => node.stableKey)).size, allNodes.length);
assert.equal(new Set(allNodes.map((node) => node.orderPath)).size, allNodes.length);
const replacedKeys = parents.map((parent) => `reading:node:${parent.id}`);
const combinedReadingIds = { ...Object.fromEntries(Object.entries(v12.tcegoStudyReadingNodeIds).filter(([key]) => !replacedKeys.includes(key))), ...readingIds };
assert.equal(Object.keys(combinedReadingIds).length, 239);
assert.equal(new Set(Object.values(combinedReadingIds)).size, 239, 'Every visible entry must retain a unique independent ID.');
const noticeImport = { ...v12.tcegoStudyCatalogImport, id: importId, parserVersion: method, startedAt: timestamp, finishedAt: timestamp, reviewedAt: timestamp, reviewNote: 'Divisão editorial de Legislação Institucional aprovada: três subtópicos constitucionais e sete políticas institucionais. Oito tópicos originais e histórico preservados; nenhum estado pessoal propagado.', insertedCount: 10, updatedCount: 0, unchangedCount: 251 };
const json = (value) => JSON.stringify(value, null, 2);
const generated = `// Generated by scripts/generate-tcego-legislation-items.js. Do not edit manually.
// 01300 adds ten real subtopics; 01200 data remains frozen and reusable.
import type { NoticeImport, SyllabusNode, UUID } from '@/domain/models';
import { tcegoStudyCatalogNodes as v12Nodes, tcegoStudyNewNodes as v12NewNodes, tcegoStudyReadingNodeIds as v12ReadingIds, tcegoStudySourceNodeIds as v12SourceIds, tcegoStudyDisplayByNodeId as v12Display } from './tcego-study-catalog-v12';
export { tcegoStudyRetiredNodeIds } from './tcego-study-catalog-v12';

export const tcegoStudyCatalogV12Nodes: readonly SyllabusNode[] = v12Nodes;
export const tcegoStudyCatalogImport = ${json(noticeImport)} as const satisfies NoticeImport;
export const tcegoLegislationNewNodes = ${json(newNodes)} as const satisfies readonly SyllabusNode[];
export const tcegoStudyCatalogV13Nodes: readonly SyllabusNode[] = [...v12Nodes, ...tcegoLegislationNewNodes];
export const tcegoStudyCatalogNodes = tcegoStudyCatalogV13Nodes;
export const tcegoStudyNewNodes: readonly SyllabusNode[] = [...v12NewNodes, ...tcegoLegislationNewNodes];
const replacedReadingKeys: ReadonlySet<string> = new Set(${json(replacedKeys)});
export const tcegoStudyReadingNodeIds: Readonly<Record<string, UUID>> = { ...Object.fromEntries(Object.entries(v12ReadingIds).filter(([key]) => !replacedReadingKeys.has(key))), ...${json(readingIds)} };
export const tcegoStudySourceNodeIds: Readonly<Record<string, readonly UUID[]>> = { ...v12SourceIds, ...${json(sourceIds)} };
export const tcegoStudyDisplayByNodeId: Readonly<Record<string, { label: string; text: string; description?: string; position: number; orderPath: string }>> = { ...v12Display, ...${json(display)} };
export const tcegoStudyActiveNodes: readonly SyllabusNode[] = tcegoStudyCatalogNodes.filter((node) => node.activeForStudy !== false).sort((a,b) => (tcegoStudyDisplayByNodeId[a.id]?.orderPath ?? a.orderPath).localeCompare(tcegoStudyDisplayByNodeId[b.id]?.orderPath ?? b.orderPath));
`;
const q = (value) => value == null ? 'null' : `'${String(value).replace(/'/g,"''")}'`;
const importFields = ['id','officialNoticeId','sourceChecksumSha256','parserVersion','stableKeyAlgorithmVersion','executionStatus','reviewStatus','startedAt','finishedAt','reviewedAt','reviewedBy','reviewNote','insertedCount','updatedCount','unchangedCount','rejectedCount','technicalErrorSummary'];
const snake = (value) => value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const columns = 'id,official_notice_id,parent_id,stable_key,kind,original_reference,raw_source_text,canonical_text,position,depth,order_path,source_start_line,source_end_line,raw_source_text_hash,created_by_import_id,last_seen_import_id,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at,active_for_study';
const sqlValues = (node) => [node.id,node.officialNoticeId,node.parentId,node.stableKey,node.kind,node.originalReference,node.rawSourceText,node.canonicalText,node.position,node.depth,node.orderPath,node.sourceStartLine,node.sourceEndLine,node.rawSourceTextHash,node.createdByImportId,node.lastSeenImportId,node.provenance.kind,node.provenance.sourceEntityId,node.provenance.sourceField,node.provenance.methodologyVersion,node.provenance.recordedAt,true].map(q).join(',');
const sql = `-- Additive 01300: ten independently configurable institutional subtopics.
-- Does not modify 01200, parent catalogue rows, personal settings or study history.
begin;
do $$ begin
 if not exists(select 1 from public.notice_imports where id=${q(v12.tcegoStudyCatalogImport.id)} and execution_status='SUCCEEDED' and review_status='APPROVED') then raise exception 'Apply and validate 01200 before 01300'; end if;
 if not exists(select 1 from public.official_notices where id=${q(notice.id)} and source_checksum_sha256=${q(notice.sourceChecksumSha256)}) then raise exception 'TCE-GO source checksum differs from the reviewed source'; end if;
 if exists(select 1 from (values ${v12.tcegoStudyCatalogNodes.map((node) => `(${q(node.id)}::uuid,${q(node.stableKey)},${q(node.parentId)}::uuid,${q(node.kind)},${q(node.rawSourceTextHash)},${node.activeForStudy !== false})`).join(',\n')}) expected(id,stable_key,parent_id,kind,raw_hash,active) left join public.syllabus_nodes actual on actual.id=expected.id where actual.id is null or actual.official_notice_id<>${q(notice.id)} or actual.stable_key<>expected.stable_key or actual.parent_id is distinct from expected.parent_id or actual.kind<>expected.kind or actual.raw_source_text_hash<>expected.raw_hash or actual.active_for_study<>expected.active) then raise exception 'The 01200 catalogue differs from the validated version'; end if;
end $$;

insert into public.notice_imports(${importFields.map(snake).join(',')}) values(${importFields.map((field) => q(noticeImport[field])).join(',')}) on conflict(id) do nothing;
${newNodes.map((node) => `insert into public.syllabus_nodes(${columns}) values(${sqlValues(node)}) on conflict(id) do nothing;`).join('\n')}

do $$ begin
 if not exists(select 1 from public.notice_imports where id=${q(importId)} and official_notice_id=${q(notice.id)} and parser_version=${q(method)} and source_checksum_sha256=${q(notice.sourceChecksumSha256)} and execution_status='SUCCEEDED' and review_status='APPROVED') then raise exception 'The 01300 import differs from the expected version'; end if;
${newNodes.map((node) => ` if not exists(select 1 from public.syllabus_nodes where id=${q(node.id)} and official_notice_id=${q(notice.id)} and parent_id=${q(node.parentId)} and stable_key=${q(node.stableKey)} and kind='SUBTOPIC' and original_reference is null and raw_source_text=${q(node.rawSourceText)} and canonical_text=${q(node.canonicalText)} and raw_source_text_hash=${q(node.rawSourceTextHash)} and position=${node.position} and depth=${node.depth} and order_path=${q(node.orderPath)} and created_by_import_id=${q(importId)} and last_seen_import_id=${q(importId)} and provenance_kind='OFFICIAL_SOURCE' and provenance_source_entity_id=${q(importId)} and provenance_methodology_version=${q(method)} and active_for_study) then raise exception 'Institutional subtopic mismatch: ${node.id}'; end if;`).join('\n')}
 if (select count(*) from public.syllabus_nodes where official_notice_id=${q(notice.id)})<>261 then raise exception 'Unexpected total after 01300'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id=${q(notice.id)} and active_for_study)<>255 then raise exception 'Unexpected active total after 01300'; end if;
 if (select count(*) from public.syllabus_nodes where parent_id=${q(subject.id)} and kind='TOPIC' and active_for_study)<>8 then raise exception 'Institutional parent topics changed'; end if;
end $$;
commit;
`;
for (const [file, contents] of [['src/data/tcego-study-catalog.ts',generated],['supabase/migrations/20260922001300_tcego_legislation_items.sql',sql]]) {
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n'),contents,`Regenerate ${file}`);
  else fs.writeFileSync(path.join(root,file),contents);
}
console.log('01300: 10 independent institutional subtopics; 8 parent topics and all 251 previous identities unchanged. 261 total / 255 active.');
