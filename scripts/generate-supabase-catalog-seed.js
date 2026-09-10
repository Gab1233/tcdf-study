const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const datasetPath = resolve(root, 'src/data/tcdf-analista-v2.ts');
const outputPath = resolve(root, 'supabase/seed.sql');
const generated = readFileSync(datasetPath, 'utf8');

function readExport(name, suffixPattern) {
  const match = generated.match(new RegExp(`export const ${name} = ([\\s\\S]*?) ${suffixPattern};`));
  if (!match) throw new Error(`Não foi possível ler ${name} no dataset gerado.`);
  return JSON.parse(match[1]);
}

const notice = readExport('tcdfAnalystNoticeV2', 'as const satisfies OfficialNotice');
const noticeImport = readExport('tcdfAnalystNoticeV2Import', 'as const satisfies NoticeImport');
const nodes = readExport('tcdfAnalystSyllabusNodes', 'as const satisfies readonly SyllabusNode\\[\\]');
const counts = readExport('tcdfAnalystSyllabusCounts', 'as const');

if (nodes.length !== 317 || counts.sections !== 3 || counts.subjects !== 16) {
  throw new Error('O snapshot do edital não possui os totais aprovados (3 grupos, 16 disciplinas e 317 nós).');
}

const sqlValue = (value) => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
};

const tuple = (values) => `(${values.map(sqlValue).join(', ')})`;
const nodeColumns = [
  'id', 'official_notice_id', 'parent_id', 'stable_key', 'kind', 'original_reference',
  'raw_source_text', 'canonical_text', 'position', 'depth', 'order_path',
  'source_start_line', 'source_end_line', 'raw_source_text_hash', 'created_by_import_id',
  'last_seen_import_id', 'provenance_kind', 'provenance_source_entity_id',
  'provenance_source_field', 'provenance_methodology_version', 'provenance_recorded_at',
];

const nodeValues = nodes.map((node) => tuple([
  node.id, node.officialNoticeId, node.parentId, node.stableKey, node.kind,
  node.originalReference, node.rawSourceText, node.canonicalText, node.position,
  node.depth, node.orderPath, node.sourceStartLine, node.sourceEndLine,
  node.rawSourceTextHash, node.createdByImportId, node.lastSeenImportId,
  node.provenance.kind, node.provenance.sourceEntityId, node.provenance.sourceField,
  node.provenance.methodologyVersion, node.provenance.recordedAt,
])).join(',\n  ');

const reviewedAt = noticeImport.finishedAt ?? notice.createdAt;
const output = `-- Gerado por scripts/generate-supabase-catalog-seed.js. Não edite manualmente.
-- Fonte exclusiva: src/data/tcdf-analista-v2.ts, gerada e validada pelo pipeline oficial.
begin;

insert into public.official_notices (
  id, stable_key, authority, exam, role, version_label, source_file_name,
  source_checksum_sha256, supersedes_notice_id, created_at
) values ${tuple([
  notice.id, notice.stableKey, notice.authority, notice.exam, notice.role,
  notice.versionLabel, notice.sourceFileName, notice.sourceChecksumSha256,
  notice.supersedesNoticeId, notice.createdAt,
])}
on conflict (id) do update set
  stable_key = excluded.stable_key,
  authority = excluded.authority,
  exam = excluded.exam,
  role = excluded.role,
  version_label = excluded.version_label,
  source_file_name = excluded.source_file_name,
  source_checksum_sha256 = excluded.source_checksum_sha256,
  supersedes_notice_id = excluded.supersedes_notice_id;

insert into public.notice_imports (
  id, official_notice_id, source_checksum_sha256, parser_version,
  stable_key_algorithm_version, execution_status, review_status, started_at,
  finished_at, reviewed_at, reviewed_by, review_note, inserted_count,
  updated_count, unchanged_count, rejected_count, technical_error_summary
) values ${tuple([
  noticeImport.id, noticeImport.officialNoticeId, noticeImport.sourceChecksumSha256,
  noticeImport.parserVersion, noticeImport.stableKeyAlgorithmVersion, 'SUCCEEDED',
  'APPROVED', noticeImport.startedAt, noticeImport.finishedAt, reviewedAt, null,
  'Catálogo TCDF Analista v2 revisado e aprovado antes do Lote C.',
  noticeImport.insertedCount, noticeImport.updatedCount, noticeImport.unchangedCount,
  noticeImport.rejectedCount, null,
])}
on conflict (id) do update set
  official_notice_id = excluded.official_notice_id,
  source_checksum_sha256 = excluded.source_checksum_sha256,
  parser_version = excluded.parser_version,
  stable_key_algorithm_version = excluded.stable_key_algorithm_version,
  execution_status = excluded.execution_status,
  review_status = excluded.review_status,
  started_at = excluded.started_at,
  finished_at = excluded.finished_at,
  reviewed_at = excluded.reviewed_at,
  reviewed_by = excluded.reviewed_by,
  review_note = excluded.review_note,
  inserted_count = excluded.inserted_count,
  updated_count = excluded.updated_count,
  unchanged_count = excluded.unchanged_count,
  rejected_count = excluded.rejected_count,
  technical_error_summary = excluded.technical_error_summary;

insert into public.syllabus_nodes (${nodeColumns.join(', ')}) values
  ${nodeValues}
on conflict (id) do update set
  official_notice_id = excluded.official_notice_id,
  parent_id = excluded.parent_id,
  stable_key = excluded.stable_key,
  kind = excluded.kind,
  original_reference = excluded.original_reference,
  raw_source_text = excluded.raw_source_text,
  canonical_text = excluded.canonical_text,
  position = excluded.position,
  depth = excluded.depth,
  order_path = excluded.order_path,
  source_start_line = excluded.source_start_line,
  source_end_line = excluded.source_end_line,
  raw_source_text_hash = excluded.raw_source_text_hash,
  created_by_import_id = excluded.created_by_import_id,
  last_seen_import_id = excluded.last_seen_import_id,
  provenance_kind = excluded.provenance_kind,
  provenance_source_entity_id = excluded.provenance_source_entity_id,
  provenance_source_field = excluded.provenance_source_field,
  provenance_methodology_version = excluded.provenance_methodology_version,
  provenance_recorded_at = excluded.provenance_recorded_at;

do $validation$
declare
  node_count integer;
  section_count integer;
  subject_count integer;
begin
  select count(*), count(*) filter (where kind = 'SECTION'), count(*) filter (where kind = 'SUBJECT')
    into node_count, section_count, subject_count
  from public.syllabus_nodes
  where official_notice_id = ${sqlValue(notice.id)};

  if node_count <> 317 or section_count <> 3 or subject_count <> 16 then
    raise exception 'Catálogo TCDF v2 divergente: nós=%, grupos=%, disciplinas=%', node_count, section_count, subject_count;
  end if;
end
$validation$;

commit;
`;

writeFileSync(outputPath, output);
console.log(JSON.stringify({ output: 'supabase/seed.sql', nodes: nodes.length, sections: counts.sections, subjects: counts.subjects }, null, 2));
