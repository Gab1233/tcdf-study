const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const sourceName = 'TCEGO_A01_conteudo_programatico_consolidado_2026.txt';
const sourcePath = path.join(root, 'docs', sourceName);
const outputPath = path.join(root, 'src', 'data', 'tcego-a01-2026.ts');
const stablePrefix = 'official-notice:tcego:a01:edital-01-2026';
const timestamp = '2026-09-19T00:00:00.000Z';
const source = fs.readFileSync(sourcePath, 'utf8');
const checksum = crypto.createHash('sha256').update(source).digest('hex');
const deterministicUuid = (key) => {
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
};
const slug = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const noticeId = deterministicUuid(stablePrefix);
const parserVersion = 'tcego-a01-text-parser-v2';
const importId = deterministicUuid(`${stablePrefix}:import:consolidado-2026-09-15:${parserVersion}`);
const lines = source.split(/\r?\n/);
const nodes = [];
let section = null;
let subject = null;
for (let index = 0; index < lines.length; index += 1) {
  const line = lines[index].trim();
  if (line.startsWith('## ')) {
    const title = line.slice(3);
    const stableKey = `${stablePrefix}/section:${title.includes('GERAIS') ? 'gerais' : 'especificos-a01'}`;
    section = makeNode(stableKey, null, 'SECTION', title, title, nodes.filter((n) => n.kind === 'SECTION').length + 1, 0, index + 1);
    nodes.push(section);
  } else if (line.startsWith('### ')) {
    const title = line.slice(4);
    const stableKey = `${section.stableKey}/subject:${slug(title)}`;
    subject = makeNode(stableKey, section.id, 'SUBJECT', title, title, nodes.filter((n) => n.parentId === section.id).length + 1, 1, index + 1);
    nodes.push(subject);
  } else if (line && !line.startsWith('#') && subject) {
    subject.rawSourceText = line;
    subject.rawSourceTextHash = crypto.createHash('sha256').update(line).digest('hex');
    const topics = splitOfficialTopics(line);
    topics.forEach((text, topicIndex) => {
      const stableKey = `${subject.stableKey}/topic:${String(topicIndex + 1).padStart(3, '0')}`;
      nodes.push(makeNode(stableKey, subject.id, 'TOPIC', text, text, topicIndex + 1, 2, index + 1));
    });
  }
}
function splitOfficialTopics(text) {
  const fragments = [];
  let start = 0;
  let parentheses = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(') parentheses += 1;
    if (char === ')') parentheses = Math.max(0, parentheses - 1);
    if (char !== '.' || parentheses > 0) continue;
    const previous = text[index - 1] ?? '';
    const next = text[index + 1] ?? '';
    if (/\d/.test(previous) && /\d/.test(next)) continue;
    if (next && !/\s/.test(next)) continue;
    const candidate = text.slice(start, index + 1).trim();
    if (candidate) fragments.push(candidate);
    start = index + 1;
  }
  const tail = text.slice(start).trim();
  if (tail) fragments.push(tail);
  const result = [];
  let context = null;
  for (const fragment of fragments) {
    if (fragment === 'Conceito.' && result.length) { result[result.length - 1] += ` ${fragment}`; continue; }
    if (fragment === 'Ato administrativo.' || fragment === 'Receita Orçamentária.' || fragment === 'Despesa Orçamentária.') {
      result.push(fragment); context = fragment;
      continue;
    }
    if ((context === 'Ato administrativo.' && fragment.startsWith('Organização administrativa:')) ||
        (context === 'Receita Orçamentária.' && fragment === 'Ingressos extraorçamentários.') ||
        (context === 'Despesa Orçamentária.' && fragment === 'Dispêndios extraorçamentários.')) context = null;
    if (context) result[result.length - 1] += ` ${fragment}`;
    else result.push(fragment);
  }
  return result;
}
function makeNode(stableKey, parentId, kind, rawSourceText, canonicalText, position, depth, line) {
  const sectionPosition = nodes.filter((n) => n.kind === 'SECTION').length + (kind === 'SECTION' ? 1 : 0);
  const parent = nodes.find((n) => n.id === parentId);
  return {
    id: deterministicUuid(stableKey), officialNoticeId: noticeId, parentId, stableKey, kind,
    originalReference: null, rawSourceText, canonicalText,
    position, depth, orderPath: parent ? `${parent.orderPath}.${String(position).padStart(4, '0')}` : String(sectionPosition).padStart(4, '0'),
    sourceStartLine: line, sourceEndLine: line,
    rawSourceTextHash: crypto.createHash('sha256').update(rawSourceText).digest('hex'),
    createdByImportId: importId, lastSeenImportId: importId,
    provenance: { kind: 'OFFICIAL_SOURCE', sourceEntityId: importId, sourceField: `docs/${sourceName}:${line}`, methodologyVersion: parserVersion, recordedAt: timestamp },
  };
}
const notice = { id: noticeId, stableKey: stablePrefix, authority: 'TCE-GO', exam: 'FCC · Edital 01/2026', role: 'Técnico de Controle Externo — Técnico Administrativo (A01)', versionLabel: 'Consolidado 15/09/2026', sourceFileName: sourceName, sourceChecksumSha256: checksum, supersedesNoticeId: null, createdAt: timestamp };
const noticeImport = { id: importId, officialNoticeId: noticeId, sourceChecksumSha256: checksum, parserVersion, stableKeyAlgorithmVersion: 2, executionStatus: 'SUCCEEDED', reviewStatus: 'APPROVED', startedAt: timestamp, finishedAt: timestamp, reviewedAt: timestamp, reviewedBy: null, reviewNote: 'Fonte oficial consolidada conferida; Anexo II, páginas impressas 21–23; encerrado antes do cargo B02. Sem identidade de revisor registrada.', insertedCount: nodes.length, updatedCount: 0, unchangedCount: 0, rejectedCount: 0, technicalErrorSummary: null };
if (nodes.filter((n) => n.kind === 'SUBJECT').length !== 14 || nodes.filter((n) => n.kind === 'SECTION').length !== 2) throw new Error('Catálogo A01 incompleto.');
const generated = `// Gerado por scripts/import-tcego-edital.js. Não edite manualmente.\nimport type { NoticeImport, OfficialNotice, SyllabusNode } from '@/domain/models';\nexport const tcegoA01Notice = ${JSON.stringify(notice, null, 2)} as const satisfies OfficialNotice;\nexport const tcegoA01NoticeImport = ${JSON.stringify(noticeImport, null, 2)} as const satisfies NoticeImport;\nexport const tcegoA01SyllabusNodes = ${JSON.stringify(nodes, null, 2)} as const satisfies readonly SyllabusNode[];\n`;
fs.writeFileSync(outputPath, generated);
const q = (value) => value == null ? 'null' : `'${String(value).replace(/'/g, "''")}'`;
const migration = `-- Additive TCE-GO A01 catalog and per-contest metadata. Prepared only; never applied remotely by this script.
alter table public.study_plan_items drop constraint if exists study_plan_items_difficulty_check;
alter table public.study_plan_items drop constraint if exists study_plan_items_volume_check;
alter table public.study_plan_items alter column difficulty type numeric(2,1) using difficulty::numeric;
alter table public.study_plan_items alter column volume type numeric(2,1) using volume::numeric;
alter table public.study_plan_items add constraint study_plan_items_difficulty_check check (difficulty between 1 and 5 and difficulty * 2 = trunc(difficulty * 2));
alter table public.study_plan_items add constraint study_plan_items_volume_check check (volume between 1 and 5 and volume * 2 = trunc(volume * 2));
alter table public.question_batches drop constraint if exists question_batches_scoring_policy_code_check;
alter table public.question_batches add constraint question_batches_scoring_policy_code_check check (scoring_policy_code in ('CEBRASPE_RIGHT_MINUS_WRONG','FCC_CORRECT_COUNT'));
alter table public.question_batches drop constraint if exists question_batches_scoring_policy_version_check;
alter table public.question_batches add constraint question_batches_scoring_policy_version_check check (scoring_policy_version in ('cebraspe-v1','fcc-correct-count-v1'));
alter table public.question_batches drop constraint if exists question_batches_origin_kind_check;
alter table public.question_batches add constraint question_batches_origin_kind_check check (origin_kind in ('PRACTICE','AI_GENERATED'));
alter table public.question_batches add column if not exists source_kind text not null default 'UNKNOWN' check (source_kind in ('REFERENCE_MATERIAL','AI_GENERATED','UNKNOWN'));
alter table public.mock_exams add column if not exists scoring_policy_code text not null default 'CEBRASPE_RIGHT_MINUS_WRONG' check (scoring_policy_code in ('CEBRASPE_RIGHT_MINUS_WRONG','FCC_CORRECT_COUNT'));
alter table public.mock_exams add column if not exists exam_structure_code text not null default 'TCDF_P1_P2_P3' check (exam_structure_code in ('TCDF_P1_P2_P3','TCEGO_GERAIS_ESPECIFICOS'));
alter table public.mock_exams add column if not exists scope_code text check (scope_code in ('DIRECTED_UNTIL_2026_09_24','WIDE_WITH_GAPS','CUSTOM'));
alter table public.mock_exams drop constraint if exists mock_exam_official_limits;
alter table public.mock_exams add constraint mock_exam_official_limits check ((exam_structure_code='TCDF_P1_P2_P3' and ((mode='FULL' and p1_total=35 and p2_total=45 and p3_total=70) or (mode='PARTIAL' and p1_total between 0 and 35 and p2_total between 0 and 45 and p3_total between 0 and 70 and p1_total+p2_total+p3_total>0))) or (exam_structure_code='TCEGO_GERAIS_ESPECIFICOS' and p3_total=0 and ((mode='FULL' and p1_total=25 and p2_total=45) or (mode='PARTIAL' and p1_total between 0 and 25 and p2_total between 0 and 45 and p1_total+p2_total>0))));
alter table public.essay_practices drop constraint if exists essay_practices_practice_kind_check;
alter table public.essay_practices add constraint essay_practices_practice_kind_check check (practice_kind in ('DISCURSIVE_QUESTION','TECHNICAL_INFORMATION','ARGUMENTATIVE_ESSAY'));
alter table public.planned_essay_activities drop constraint if exists planned_essay_activities_practice_kind_check;
alter table public.planned_essay_activities add constraint planned_essay_activities_practice_kind_check check (practice_kind in ('DISCURSIVE_QUESTION','TECHNICAL_INFORMATION','ARGUMENTATIVE_ESSAY'));
alter table public.study_sessions add column if not exists transverse_category text check (transverse_category in ('TEST','CORRECTION','CLOSING','REPORT'));
alter table public.planned_study_blocks add column if not exists transverse_category text check (transverse_category in ('TEST','CORRECTION','CLOSING','REPORT'));
create or replace function public.assign_contest_scoring_policy() returns trigger language plpgsql set search_path='' as $$ declare notice_key text; begin select n.stable_key into notice_key from public.study_plans p join public.official_notices n on n.id=p.official_notice_id where p.id=new.study_plan_id; if notice_key like 'official-notice:tcego:%' then new.scoring_policy_code='FCC_CORRECT_COUNT'; new.scoring_policy_version='fcc-correct-count-v1'; else new.scoring_policy_code='CEBRASPE_RIGHT_MINUS_WRONG'; new.scoring_policy_version='cebraspe-v1'; end if; return new; end $$;
drop trigger if exists assign_contest_scoring_policy on public.question_batches;
create trigger assign_contest_scoring_policy before insert or update of study_plan_id on public.question_batches for each row execute function public.assign_contest_scoring_policy();
create or replace function public.assign_mock_exam_contest_metadata() returns trigger language plpgsql set search_path='' as $$ declare notice_key text; begin select n.stable_key into notice_key from public.study_plans p join public.official_notices n on n.id=p.official_notice_id where p.id=new.study_plan_id; if notice_key like 'official-notice:tcego:%' then new.scoring_policy_code='FCC_CORRECT_COUNT';new.exam_structure_code='TCEGO_GERAIS_ESPECIFICOS';else new.scoring_policy_code='CEBRASPE_RIGHT_MINUS_WRONG';new.exam_structure_code='TCDF_P1_P2_P3';end if;return new;end $$;
drop trigger if exists assign_mock_exam_contest_metadata on public.mock_exams;
create trigger assign_mock_exam_contest_metadata before insert or update of study_plan_id on public.mock_exams for each row execute function public.assign_mock_exam_contest_metadata();
insert into public.official_notices(id,stable_key,authority,exam,role,version_label,source_file_name,source_checksum_sha256,supersedes_notice_id,created_at) values (${q(notice.id)},${q(notice.stableKey)},${q(notice.authority)},${q(notice.exam)},${q(notice.role)},${q(notice.versionLabel)},${q(notice.sourceFileName)},${q(notice.sourceChecksumSha256)},null,${q(notice.createdAt)}) on conflict (stable_key) do update set source_checksum_sha256=excluded.source_checksum_sha256,version_label=excluded.version_label;
insert into public.notice_imports(id,official_notice_id,source_checksum_sha256,parser_version,stable_key_algorithm_version,execution_status,review_status,started_at,finished_at,reviewed_at,reviewed_by,review_note,inserted_count,updated_count,unchanged_count,rejected_count,technical_error_summary) values (${q(importId)},${q(noticeId)},${q(checksum)},${q(parserVersion)},2,'SUCCEEDED','APPROVED',${q(timestamp)},${q(timestamp)},${q(timestamp)},null,'Fonte oficial consolidada conferida; sem identidade de revisor registrada.',${nodes.length},0,0,0,null) on conflict (id) do nothing;
${nodes.map((n) => `insert into public.syllabus_nodes(id,official_notice_id,parent_id,stable_key,kind,original_reference,raw_source_text,canonical_text,position,depth,order_path,source_start_line,source_end_line,raw_source_text_hash,created_by_import_id,last_seen_import_id,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at) values (${q(n.id)},${q(n.officialNoticeId)},${q(n.parentId)},${q(n.stableKey)},${q(n.kind)},${q(n.originalReference)},${q(n.rawSourceText)},${q(n.canonicalText)},${n.position},${n.depth},${q(n.orderPath)},${n.sourceStartLine},${n.sourceEndLine},${q(n.rawSourceTextHash)},${q(importId)},${q(importId)},'OFFICIAL_SOURCE',${q(importId)},${q(n.provenance.sourceField)},${q(parserVersion)},${q(timestamp)}) on conflict (stable_key) do update set official_notice_id=excluded.official_notice_id,parent_id=excluded.parent_id,raw_source_text=excluded.raw_source_text,canonical_text=excluded.canonical_text,position=excluded.position,depth=excluded.depth,order_path=excluded.order_path,raw_source_text_hash=excluded.raw_source_text_hash,last_seen_import_id=excluded.last_seen_import_id;`).join('\n')}
`;
fs.writeFileSync(path.join(root, 'supabase', 'migrations', '20260919001000_tcego_a01_catalog.sql'), migration);
console.log(`TCE-GO A01: 2 grupos, 14 disciplinas, ${nodes.length} nós; SHA-256 ${checksum}`);
