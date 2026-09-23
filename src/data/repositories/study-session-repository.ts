import type { StudyActivityKind, StudySession, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type StudySessionRecord = StudySession & {
  createdAt: string;
  updatedAt: string;
  plannedDurationSeconds: number | null;
  studyPlanItemId: UUID | null;
  transverseCategory: 'TEST' | 'CORRECTION' | 'CLOSING' | 'REPORT' | null;
  isTimed: boolean;
};

export type SaveManualSessionInput = {
  activityKind: StudyActivityKind;
  actualDurationSeconds: number;
  expectedUpdatedAt: string | null;
  note: string;
  operationId: UUID;
  plannedDurationSeconds: number | null;
  plannedStudyBlockId: UUID | null;
  sessionId: UUID;
  studyDate: string;
  studyPlanId: UUID;
  studyPlanItemId: UUID;
};

export async function listRecentStudySessions(studyPlanId: UUID): Promise<StudySessionRecord[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('study_sessions')
    .select('*, planned_study_blocks(planned_duration_seconds), study_session_items(study_plan_item_id)')
    .eq('study_plan_id', studyPlanId)
    .order('study_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new RepositoryError('Não foi possível carregar as sessões recentes.');
  return (data as Record<string, unknown>[]).map((row) => {
    const item = firstRelation(row.study_session_items);
    return mapSession(row, item?.study_plan_item_id as UUID | undefined);
  });
}

export async function saveTransverseStudySession(input: { sessionId: UUID; operationId: UUID; studyPlanId: UUID; studyDate: string; actualDurationSeconds: number; category: 'TEST'|'CORRECTION'|'CLOSING'|'REPORT'; note: string; plannedStudyBlockId?: UUID|null }) {
  const client=requireClient();const{error}=await client.rpc('save_transverse_study_session',{p_session_id:input.sessionId,p_operation_id:input.operationId,p_study_plan_id:input.studyPlanId,p_study_date:input.studyDate,p_actual_duration_seconds:input.actualDurationSeconds,p_category:input.category,p_note:input.note,p_planned_study_block_id:input.plannedStudyBlockId??null});
  if(error)throw new RepositoryError(error.message||'Não foi possível salvar a atividade transversal.');
}

export async function saveManualStudySession(input: SaveManualSessionInput): Promise<StudySessionRecord> {
  const client = requireClient();
  const { data, error } = await client.rpc('save_manual_study_session_v2', {
    p_activity_kind: input.activityKind,
    p_actual_duration_seconds: input.actualDurationSeconds,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_note: input.note,
    p_operation_id: input.operationId,
    p_planned_duration_seconds: input.plannedDurationSeconds,
    p_planned_study_block_id: input.plannedStudyBlockId,
    p_session_id: input.sessionId,
    p_study_date: input.studyDate,
    p_study_plan_id: input.studyPlanId,
    p_study_plan_item_id: input.studyPlanItemId,
  });
  if (error) {
    if (error.code === '40001') throw new RepositoryError('Esta sessão foi alterada em outro dispositivo. Atualize a lista antes de tentar novamente.');
    throw new RepositoryError('Não foi possível salvar no Supabase. Seus dados continuam no formulário; verifique a conexão e tente novamente.');
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new RepositoryError('O Supabase não confirmou o salvamento. Tente novamente.');
  const recent = await listRecentStudySessions(input.studyPlanId);
  return recent.find((session) => session.id === row.id) ?? mapSession(row, input.studyPlanItemId);
}

export async function deleteStudySession(id: UUID) {
  const client = requireClient();
  const { data, error } = await client.rpc('delete_manual_study_session', { p_session_id: id });
  if (error || data !== true) throw new RepositoryError('Não foi possível excluir a sessão. Atualize e tente novamente.');
}

function mapSession(row: Record<string, unknown>, studyPlanItemId?: UUID): StudySessionRecord {
  const block = firstRelation(row.planned_study_blocks);
  return {
    id: row.id as UUID,
    studyPlanId: row.study_plan_id as UUID,
    plannedStudyBlockId: row.planned_study_block_id as UUID | null,
    activityKind: row.activity_kind as StudyActivityKind,
    startedAtUtc: row.started_at_utc as string | null,
    endedAtUtc: row.ended_at_utc as string | null,
    studyDate: row.study_date as string,
    timeZone: 'America/Fortaleza',
    actualDurationSeconds: row.actual_duration_seconds as number,
    note: row.note as string | null,
    provenance: {
      kind: row.provenance_kind as StudySession['provenance']['kind'],
      sourceEntityId: row.provenance_source_entity_id as UUID | null,
      sourceField: row.provenance_source_field as string | null,
      methodologyVersion: row.provenance_methodology_version as string | null,
      recordedAt: row.provenance_recorded_at as string,
    },
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    plannedDurationSeconds: block ? block.planned_duration_seconds as number : null,
    studyPlanItemId: studyPlanItemId ?? null,
    transverseCategory: (row.transverse_category as StudySessionRecord['transverseCategory']) ?? null,
    isTimed: row.provenance_source_field === 'study_timer',
  };
}

function firstRelation(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return (value[0] as Record<string, unknown> | undefined) ?? null;
  return value && typeof value === 'object' ? value as Record<string, unknown> : null;
}

function requireClient() {
  if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.');
  return supabase;
}
