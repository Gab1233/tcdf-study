import AsyncStorage from '@react-native-async-storage/async-storage';

import { durationGridStorageKey } from '@/domain/study-schedule';
import { todayStudyCyclePreferenceKey } from '@/domain/study-cycle';
import { TCEGO_PLAN_REFERENCES, TCEGO_SUBJECT_STRATEGY, tcegoDurationDefaultsStorageKey } from '@/domain/tcego-plan';
import { tcegoStudySourceNodeIds } from '@/data/tcego-study-catalog';
import { supabase } from '@/lib/supabase';

import { readAllPages } from './pagination';

export const EXPORT_FORMAT_VERSION = '1.2.0';
export const EXPORT_APP_IDENTIFIER = 'tcdf-study';
const ID_CHUNK_SIZE = 200;

type Row = Record<string, unknown>;
type Order = readonly string[];
export type ExportRecords = Record<string, Row[]>;
export type ExportPageReader = (request: { table: string; fields: string; filter?: [string, unknown[] | string]; order: Order; from: number; to: number }) => PromiseLike<{ data: Row[] | null; error: unknown }>;

type Specification = { fields: string; legacyFields?: string; compatibilityLabel?: string; order: Order; parent?: string; foreignKey?: string; sourceKey?: string };

/** Allow-list audited against migrations 00100–01200. No auth/session fields are selected. */
export const EXPORT_SPECIFICATIONS: Record<string, Specification> = {
  study_plans: { fields: 'id,user_id,stable_key,official_notice_id,name,status,starts_on,target_date,created_at,updated_at', order: ['id'] },
  study_plan_items: { fields: 'id,study_plan_id,official_notice_id,syllabus_node_id,difficulty,volume,topic_priority,study_cycle,current_study_state,declared_mastery_level,included_in_plan,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  structural_priority_calculations: { fields: 'id,study_plan_item_id,methodology_version,scale_min,scale_max,computed_ipe,calculated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  structural_priority_components: { fields: 'id,structural_priority_calculation_id,component_code,component_label,raw_value,raw_scale_min,raw_scale_max,normalized_value,weight,weighted_contribution,normalization_method,methodology_version,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'structural_priority_calculations', foreignKey: 'structural_priority_calculation_id' },
  essay_priority_adjustments: { fields: 'id,study_plan_item_id,adjustment_value,rationale,methodology_version,created_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  mastery_targets: { fields: 'id,study_plan_item_id,target_value,target_date,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  perceived_mastery_measurements: { fields: 'id,study_plan_item_id,value,measured_at_utc,study_date,time_zone,note,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  observed_performance_measurements: { fields: 'id,study_plan_item_id,value,metric_code,window_start_utc,window_end_utc,sample_size,sample_sufficient,methodology_version,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  study_state_transitions: { fields: 'id,study_plan_item_id,from_state,to_state,effective_at_utc,study_date,time_zone,trigger,reason,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  study_state_recommendations: { fields: 'id,study_plan_item_id,current_state_at_evaluation,recommended_state,status,rationale,methodology_version,generated_at_utc,decided_at_utc,resulting_transition_id,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  study_activity_progress: { fields: 'id,study_plan_item_id,activity_kind,started_at_utc,completed_at_utc,completion_ratio,last_activity_at_utc,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plan_items', foreignKey: 'study_plan_item_id' },
  planned_study_blocks: { fields: 'id,study_plan_id,planned_study_date,time_zone,planned_local_start_time,planned_duration_seconds,status,transverse_category,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at,creation_operation_id,created_at,updated_at,rescheduled_from_block_id', legacyFields: 'id,study_plan_id,planned_study_date,time_zone,planned_local_start_time,planned_duration_seconds,status,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at,creation_operation_id,created_at,updated_at,rescheduled_from_block_id', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  planned_study_block_items: { fields: 'planned_study_block_id,study_plan_item_id,planned_duration_seconds,allocation_weight,note', order: ['planned_study_block_id', 'study_plan_item_id'], parent: 'planned_study_blocks', foreignKey: 'planned_study_block_id' },
  study_sessions: { fields: 'id,study_plan_id,planned_study_block_id,creation_operation_id,activity_kind,transverse_category,started_at_utc,ended_at_utc,study_date,time_zone,actual_duration_seconds,note,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', legacyFields: 'id,study_plan_id,planned_study_block_id,creation_operation_id,activity_kind,started_at_utc,ended_at_utc,study_date,time_zone,actual_duration_seconds,note,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  study_session_items: { fields: 'study_session_id,study_plan_item_id,actual_duration_seconds,emphasis_weight,note', order: ['study_session_id', 'study_plan_item_id'], parent: 'study_sessions', foreignKey: 'study_session_id' },
  study_session_day_allocations: { fields: 'study_session_id,study_date,time_zone,actual_duration_seconds', order: ['study_session_id', 'study_date'], parent: 'study_sessions', foreignKey: 'study_session_id' },
  goals: { fields: 'id,study_plan_id,study_plan_item_id,kind,target_value,target_unit,starts_on,ends_on,time_zone,status,supersedes_goal_id,creation_operation_id,created_at,cancelled_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  study_timer_runs: { fields: 'id,study_plan_id,study_plan_item_id,planned_study_block_id,activity_kind,status,creation_operation_id,started_at_utc,finalized_at_utc,finalized_session_id,time_zone,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  study_timer_segments: { fields: 'id,timer_run_id,started_at_utc,ended_at_utc,created_at', order: ['id'], parent: 'study_timer_runs', foreignKey: 'timer_run_id' },
  study_timer_operations: { fields: 'timer_run_id,operation_id,operation_kind,created_at', order: ['timer_run_id', 'operation_id'], parent: 'study_timer_runs', foreignKey: 'timer_run_id' },
  question_batches: { fields: 'id,study_plan_id,study_plan_item_id,study_session_id,study_date,time_zone,source_label,source_kind,total_count,correct_count,wrong_count,blank_count,first_seen_count,repeated_count,origin_kind,status,scoring_policy_code,scoring_policy_version,creation_operation_id,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', legacyFields: 'id,study_plan_id,study_plan_item_id,study_session_id,study_date,time_zone,source_label,total_count,correct_count,wrong_count,blank_count,first_seen_count,repeated_count,origin_kind,status,scoring_policy_code,scoring_policy_version,creation_operation_id,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  question_batch_error_counts: { fields: 'question_batch_id,error_code,error_count,note,updated_at', order: ['question_batch_id', 'error_code'], parent: 'question_batches', foreignKey: 'question_batch_id' },
  reviews: { fields: 'id,study_plan_id,study_plan_item_id,source_study_session_id,source_question_batch_id,rescheduled_from_review_id,scheduled_date,time_zone,status,review_method,result_kind,note,creation_operation_id,created_at,updated_at,completed_at_utc,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  mock_exams: { fields: 'id,study_plan_id,exam_date,time_zone,mode,title,source_label,duration_seconds,p1_total,p1_correct,p1_wrong,p1_blank,p2_total,p2_correct,p2_wrong,p2_blank,p3_total,p3_correct,p3_wrong,p3_blank,scoring_policy_code,exam_structure_code,scope_code,note,status,creation_operation_id,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', legacyFields: 'id,study_plan_id,exam_date,time_zone,mode,title,source_label,duration_seconds,p1_total,p1_correct,p1_wrong,p1_blank,p2_total,p2_correct,p2_wrong,p2_blank,p3_total,p3_correct,p3_wrong,p3_blank,note,status,creation_operation_id,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  essay_practices: { fields: 'id,study_plan_id,study_plan_item_id,practice_date,time_zone,practice_kind,theme,prompt,source_label,duration_seconds,line_count,score_value,score_max,correction_source_label,note,status,creation_operation_id,created_at,updated_at,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  planned_essay_activities: { fields: 'id,study_plan_id,practice_kind,planned_date,planned_duration_seconds,status,creation_operation_id,observed_date,observed_duration_seconds,practice_id,started_at_utc,ended_at_utc,created_at,updated_at', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  planned_essay_timer_segments: { fields: 'id,activity_id,started_at_utc,ended_at_utc,created_at', order: ['id'], parent: 'planned_essay_activities', foreignKey: 'activity_id' },
  planned_essay_day_allocations: { fields: 'activity_id,study_date,actual_duration_seconds', order: ['activity_id', 'study_date'], parent: 'planned_essay_activities', foreignKey: 'activity_id' },
  planned_essay_operations: { fields: 'activity_id,operation_id,kind,created_at', order: ['activity_id', 'operation_id', 'kind'], parent: 'planned_essay_activities', foreignKey: 'activity_id' },
  diagnostic_notes: { fields: 'id,study_plan_id,period_start,period_end,time_zone,difficulties,adjustments,provenance_kind,created_at,updated_at,last_operation_id', order: ['id'], parent: 'study_plans', foreignKey: 'study_plan_id' },
  diagnostic_note_operations: { fields: 'operation_id,diagnostic_note_id,created_at', order: ['operation_id'], parent: 'diagnostic_notes', foreignKey: 'diagnostic_note_id' },
};

export type DataExport = {
  format_version: string; app_identifier: string; app_version: string;
  export_started_at: string; export_completed_at: string; time_zone: string;
  scope: { account_id: string; contest: 'TCEGO_A01_2026'; plans: 'TCEGO_OWNED_INCLUDING_ARCHIVED' };
  counts_by_type: Record<string, number>; records: ExportRecords;
  catalog_references: { official_notices: Row[]; syllabus_nodes: Row[] };
  limitations: string[];
  local_preferences: { origin: 'LOCAL_DEVICE'; note: string; entries: { key: string; value: unknown }[] };
  units: { persisted_duration_fields: 'SECONDS'; local_duration_grid_values: 'MINUTES' };
  planning_references: { notice_stable_key: string; provenance: 'USER_STRATEGY'; phase: typeof TCEGO_PLAN_REFERENCES; subjects: typeof TCEGO_SUBJECT_STRATEGY }[];
};

export async function exportPersonalData(userId: string, appVersion: string, now = () => new Date(), reader = createSupabaseReader()): Promise<DataExport> {
  const started = now().toISOString();
  const records: ExportRecords = {};
  for (const [table, spec] of Object.entries(EXPORT_SPECIFICATIONS)) {
    if (table === 'study_plans') records[table] = (await read(reader, table, spec, ['user_id', userId])).filter((plan)=>plan.stable_key==='study-plan:official-notice:tcego:a01:edital-01-2026');
    else {
      const parents = records[spec.parent!];
      const sourceKey = spec.sourceKey ?? 'id';
      const ids = [...new Set(parents.map((row) => row[sourceKey]).filter((id): id is string => typeof id === 'string'))];
      records[table] = ids.length ? await readInChunks(reader, table, spec, ids) : [];
    }
    assertUnique(table, records[table], spec.order);
  }
  if (records.study_plans.some((plan) => plan.user_id !== userId)) throw new Error('A exportação recebeu plano de outra conta. Tente novamente.');
  const catalog = await readCatalog(reader, records);
  validateRelationships(records);
  validateCatalogRelationships(records, catalog);
  const preferences = await readAllowedLocalPreferences(userId, records.study_plans);
  return {
    format_version: EXPORT_FORMAT_VERSION, app_identifier: EXPORT_APP_IDENTIFIER, app_version: appVersion,
    export_started_at: started, export_completed_at: now().toISOString(),
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    scope: { account_id: userId, contest: 'TCEGO_A01_2026', plans: 'TCEGO_OWNED_INCLUDING_ARCHIVED' },
    counts_by_type: Object.fromEntries(Object.entries(records).map(([key, rows]) => [key, rows.length])), records,
    catalog_references: catalog,
    limitations: [
      'A coleta usa consultas sucessivas protegidas por RLS e não é uma fotografia transacional atômica; evite editar registros durante a geração.',
      'Registros fisicamente excluídos não podem ser recuperados.',
      'Preferências locais podem ser diferentes em outro dispositivo.',
      'Este arquivo contém seus registros. A restauração automática ainda não está implementada.',
      ...(Object.values(records).some((rows)=>rows.some((row)=>row._schema_compatibility==='PRE_TCEGO_MIGRATION')) ? ['As migrations TCE-GO ainda não estavam disponíveis: campos novos foram marcados como indisponíveis; os registros TCE-GO foram exportados com a indisponibilidade desses campos explicitamente indicada.'] : []),
      ...(catalog.syllabus_nodes.some((node) => node._schema_compatibility === 'PRE_STUDY_UNITS_MIGRATION') ? ['A migration 01200 ainda não estava disponível: o campo active_for_study está ausente nas referências do catálogo; não foi inferido um estado de atividade.'] : []),
      ...(catalog.syllabus_nodes.some((node) => node.active_for_study === false) ? ['Referências com active_for_study=false preservam registros anteriores agrupados; seus dados não foram distribuídos entre os novos subtópicos.'] : []),
    ],
    local_preferences: { origin: 'LOCAL_DEVICE', note: 'Somente preferências de domínio explicitamente permitidas; podem diferir em outro dispositivo.', entries: preferences },
    units: { persisted_duration_fields: 'SECONDS', local_duration_grid_values: 'MINUTES' },
    planning_references: records.study_plans.some((plan)=>plan.stable_key==='study-plan:official-notice:tcego:a01:edital-01-2026') ? [{ notice_stable_key:'official-notice:tcego:a01:edital-01-2026',provenance:'USER_STRATEGY',phase:TCEGO_PLAN_REFERENCES,subjects:TCEGO_SUBJECT_STRATEGY }] : [],
  };
}

async function read(reader: ExportPageReader, table: string, spec: Specification, filter?: [string, unknown[] | string]) {
  try { return await readAllPages<Row>((from, to) => reader({ table, fields: spec.fields, filter, order: spec.order, from, to })); }
  catch (error) {
    if (!spec.legacyFields || !isMissingSchemaField(error, spec)) throw error;
    const rows = await readAllPages<Row>((from, to) => reader({ table, fields: spec.legacyFields!, filter, order: spec.order, from, to }));
    return rows.map((row)=>({...row,_schema_compatibility:spec.compatibilityLabel ?? 'PRE_TCEGO_MIGRATION'}));
  }
}
function isMissingSchemaField(error: unknown, spec: Specification) {
  const value = error as { code?: string; message?: string; details?: string };
  if (value?.code !== '42703' && value?.code !== 'PGRST204') return false;
  const legacyFields = new Set(spec.legacyFields?.split(',') ?? []);
  const optionalFields = spec.fields.split(',').filter((field) => !legacyFields.has(field));
  const message = `${value.message ?? ''} ${value.details ?? ''}`;
  return optionalFields.some((field) => new RegExp(`\\b${field}\\b`).test(message));
}
async function readInChunks(reader: ExportPageReader, table: string, spec: Specification, ids: string[]) {
  const rows: Row[] = [];
  for (let at = 0; at < ids.length; at += ID_CHUNK_SIZE) rows.push(...await read(reader, table, spec, [spec.foreignKey!, ids.slice(at, at + ID_CHUNK_SIZE)]));
  return rows.sort((a, b) => compositeKey(a, spec.order).localeCompare(compositeKey(b, spec.order)));
}
function compositeKey(row: Row, keys: Order) { return keys.map((key) => String(row[key] ?? '')).join('\u0000'); }
function assertUnique(table: string, rows: Row[], keys: Order) {
  const found = new Set<string>();
  for (const row of rows) { const key = compositeKey(row, keys); if (found.has(key)) throw new Error(`Chave duplicada em ${table}: ${key}`); found.add(key); }
}
function validateRelationships(records: ExportRecords) {
  for (const [table, spec] of Object.entries(EXPORT_SPECIFICATIONS)) {
    if (!spec.parent) continue;
    const parentIds = new Set(records[spec.parent].map((row) => row[spec.sourceKey ?? 'id']));
    if (records[table].some((row) => !parentIds.has(row[spec.foreignKey!]))) throw new Error(`Relação inconsistente em ${table}. Gere a exportação novamente sem editar dados durante a coleta.`);
  }
  for (const reference of CROSS_REFERENCES) validateReference(records, reference);
}

type CrossReference = { source: string; field: string; target: string; targetKey?: string; optional?: boolean };
const CROSS_REFERENCES: CrossReference[] = [
  { source: 'planned_study_block_items', field: 'study_plan_item_id', target: 'study_plan_items' },
  { source: 'study_sessions', field: 'planned_study_block_id', target: 'planned_study_blocks', optional: true },
  { source: 'study_session_items', field: 'study_plan_item_id', target: 'study_plan_items' },
  { source: 'goals', field: 'study_plan_item_id', target: 'study_plan_items', optional: true },
  { source: 'goals', field: 'supersedes_goal_id', target: 'goals', optional: true },
  { source: 'planned_study_blocks', field: 'rescheduled_from_block_id', target: 'planned_study_blocks', optional: true },
  { source: 'study_timer_runs', field: 'study_plan_item_id', target: 'study_plan_items' },
  { source: 'study_timer_runs', field: 'planned_study_block_id', target: 'planned_study_blocks', optional: true },
  { source: 'study_timer_runs', field: 'finalized_session_id', target: 'study_sessions', optional: true },
  { source: 'question_batches', field: 'study_plan_item_id', target: 'study_plan_items' },
  { source: 'question_batches', field: 'study_session_id', target: 'study_sessions', optional: true },
  { source: 'reviews', field: 'study_plan_item_id', target: 'study_plan_items' },
  { source: 'reviews', field: 'source_study_session_id', target: 'study_sessions', optional: true },
  { source: 'reviews', field: 'source_question_batch_id', target: 'question_batches', optional: true },
  { source: 'reviews', field: 'rescheduled_from_review_id', target: 'reviews', optional: true },
  { source: 'essay_practices', field: 'study_plan_item_id', target: 'study_plan_items', optional: true },
  { source: 'planned_essay_activities', field: 'practice_id', target: 'essay_practices', optional: true },
  { source: 'study_state_recommendations', field: 'resulting_transition_id', target: 'study_state_transitions', optional: true },
];

function validateReference(records: ExportRecords, reference: CrossReference) {
  const targets = new Set(records[reference.target].map((row) => row[reference.targetKey ?? 'id']));
  for (const row of records[reference.source]) {
    const value = row[reference.field];
    if (value === null && reference.optional) continue;
    if (value === null || value === undefined || !targets.has(value)) throw new Error(`Referência inconsistente: ${reference.source}.${reference.field}. Gere a exportação novamente sem editar dados durante a coleta.`);
  }
}

function validateCatalogRelationships(records: ExportRecords, catalog: { official_notices: Row[]; syllabus_nodes: Row[] }) {
  const notices = new Set(catalog.official_notices.map((row) => row.id));
  const nodes = new Map(catalog.syllabus_nodes.map((row) => [row.id, row]));
  for (const plan of records.study_plans) if (!notices.has(plan.official_notice_id)) throw new Error('Referência obrigatória ao edital ausente. Gere a exportação novamente.');
  for (const item of records.study_plan_items) {
    const node = nodes.get(item.syllabus_node_id);
    if (!node || node.official_notice_id !== item.official_notice_id || !notices.has(item.official_notice_id)) throw new Error('Referência obrigatória de item ao catálogo ausente ou incompatível. Gere a exportação novamente.');
  }
  for (const node of catalog.syllabus_nodes) if (node.parent_id !== null && !nodes.has(node.parent_id)) throw new Error('Ancestral obrigatório do catálogo ausente. Gere a exportação novamente.');
}

async function readCatalog(reader: ExportPageReader, records: ExportRecords) {
  const noticeIds = [...new Set(records.study_plans.map((row) => row.official_notice_id).filter((id): id is string => typeof id === 'string'))];
  if (!noticeIds.length) return { official_notices: [], syllabus_nodes: [] };
  const noticeSpec = { fields: 'id,stable_key,authority,exam,role,version_label,source_file_name,source_checksum_sha256,supersedes_notice_id,created_at', order: ['id'] };
  const legacyNodeFields = 'id,official_notice_id,parent_id,stable_key,kind,canonical_text,position,depth,order_path,provenance_kind,provenance_source_entity_id,provenance_source_field,provenance_methodology_version,provenance_recorded_at';
  const nodeSpec = { fields: `${legacyNodeFields},active_for_study`, legacyFields: legacyNodeFields, compatibilityLabel: 'PRE_STUDY_UNITS_MIGRATION', order: ['id'] };
  const official_notices = await readInChunks(reader, 'official_notices', { ...noticeSpec, foreignKey: 'id' }, noticeIds);
  const allNodes = await readInChunks(reader, 'syllabus_nodes', { ...nodeSpec, foreignKey: 'official_notice_id' }, noticeIds);
  const needed = new Set(records.study_plan_items.map((row) => row.syllabus_node_id));
  const byId = new Map(allNodes.map((row) => [row.id, row]));
  // A referenced subdivision retains its original source aggregate as evidence,
  // even when no personal StudyPlanItem was ever saved for that aggregate.
  for (const id of needed) {
    for (const sourceId of tcegoStudySourceNodeIds[String(id)] ?? []) needed.add(sourceId);
    let node = byId.get(id);
    const visited = new Set();
    while (node?.parent_id) {
      if (visited.has(node.id)) throw new Error('Ciclo inesperado na hierarquia do catálogo. Gere a exportação novamente.');
      visited.add(node.id);
      needed.add(node.parent_id);
      node = byId.get(node.parent_id);
    }
  }
  const syllabus_nodes = allNodes.filter((node) => needed.has(node.id));
  if (needed.size !== syllabus_nodes.length) throw new Error('Referência do edital indisponível ou inconsistente. Tente novamente.');
  return { official_notices, syllabus_nodes };
}

async function readAllowedLocalPreferences(userId: string, plans: Row[]) {
  const keys = plans.flatMap((plan) => [todayStudyCyclePreferenceKey(userId, String(plan.id)), durationGridStorageKey(userId, String(plan.id)), tcegoDurationDefaultsStorageKey(userId, String(plan.id))]);
  const entries: { key: string; value: unknown }[] = [];
  for (const key of keys) { const raw = await AsyncStorage.getItem(key); if (raw !== null) { try { entries.push({ key, value: JSON.parse(raw) }); } catch { entries.push({ key, value: raw }); } } }
  return entries;
}

function createSupabaseReader(): ExportPageReader {
  const client = supabase;
  if (!client) throw new Error('O serviço de dados não está configurado.');
  return async ({ table, fields, filter, order, from, to }) => {
    let query: any = client.from(table).select(fields);
    if (filter) query = Array.isArray(filter[1]) ? query.in(filter[0], filter[1]) : query.eq(filter[0], filter[1]);
    for (const column of order) query = query.order(column, { ascending: true });
    return query.range(from, to);
  };
}
