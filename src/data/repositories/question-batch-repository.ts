import type { DiagnosticErrorCode, QuestionBatch, QuestionBatchErrorCount, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type BatchWithErrors = QuestionBatch & { errorCounts: QuestionBatchErrorCount[] };
export type SaveQuestionBatchInput = {
  id: UUID; studyPlanId: UUID; studyPlanItemId: UUID; studyDate: string; sourceLabel: string;
  totalCount: number; correctCount: number; wrongCount: number; blankCount: number;
  firstSeenCount: number; repeatedCount: number; creationOperationId: UUID;
  expectedUpdatedAt: string | null; errorCounts: { code: DiagnosticErrorCode; count: number; note: string | null }[];
  sourceKind?: 'REFERENCE_MATERIAL'|'AI_GENERATED'|'UNKNOWN';
};

export async function getQuestionBatches(studyPlanId: UUID): Promise<BatchWithErrors[]> {
  const client = requireClient();
  const { data, error } = await client.from('question_batches').select('*, question_batch_error_counts(*)').eq('study_plan_id', studyPlanId).order('study_date', { ascending: false }).order('created_at', { ascending: false }).limit(30);
  if (error) throw new RepositoryError('Não foi possível carregar as baterias.');
  return (data ?? []).map(mapBatchWithErrors);
}

export async function getTodayQuestionCount(studyPlanId: UUID, studyDate: string): Promise<number> {
  const client = requireClient();
  const { data, error } = await client.from('question_batches').select('total_count').eq('study_plan_id', studyPlanId).eq('study_date', studyDate).eq('status', 'ACTIVE').eq('origin_kind', 'PRACTICE');
  if (error) throw new RepositoryError('Não foi possível carregar as questões de hoje.');
  return ((data ?? []) as { total_count: number }[]).reduce((sum: number, row: { total_count: number }) => sum + Number(row.total_count), 0);
}

export async function saveQuestionBatch(input: SaveQuestionBatchInput): Promise<QuestionBatch> {
  const client = requireClient();
  const args = {
    p_id: input.id, p_study_plan_id: input.studyPlanId, p_study_plan_item_id: input.studyPlanItemId,
    p_study_date: input.studyDate, p_source_label: input.sourceLabel, p_total_count: input.totalCount,
    p_correct_count: input.correctCount, p_wrong_count: input.wrongCount, p_blank_count: input.blankCount,
    p_first_seen_count: input.firstSeenCount, p_repeated_count: input.repeatedCount,
    p_creation_operation_id: input.creationOperationId, p_error_counts: input.errorCounts,
    p_expected_updated_at: input.expectedUpdatedAt,
  };
  let { data, error } = await client.rpc('save_question_batch_v2', { ...args, p_source_kind: input.sourceKind ?? 'UNKNOWN' });
  if (error && (error.code === 'PGRST202' || error.message?.includes('save_question_batch_v2')) && (!input.sourceKind || input.sourceKind === 'UNKNOWN')) ({ data, error } = await client.rpc('save_question_batch', args));
  if (error) throw new RepositoryError(error.message || 'Não foi possível salvar a bateria.');
  return mapBatch(Array.isArray(data) ? data[0] : data);
}

export async function voidQuestionBatch(batch: QuestionBatch): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('void_question_batch', { p_id: batch.id, p_expected_updated_at: batch.updatedAt });
  if (error) throw new RepositoryError(error.message || 'Não foi possível anular a bateria.');
}

function requireClient() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
function mapBatchWithErrors(row: Record<string, unknown>): BatchWithErrors { return { ...mapBatch(row), errorCounts: ((row.question_batch_error_counts as Record<string, unknown>[]) ?? []).map((error) => ({ questionBatchId: error.question_batch_id as UUID, errorCode: error.error_code as DiagnosticErrorCode, errorCount: Number(error.error_count), note: error.note as string | null, updatedAt: error.updated_at as string })) }; }
function mapBatch(row: Record<string, unknown>): QuestionBatch { return { id: row.id as UUID, studyPlanId: row.study_plan_id as UUID, studyPlanItemId: row.study_plan_item_id as UUID, studySessionId: row.study_session_id as UUID | null, studyDate: row.study_date as string, timeZone: row.time_zone as 'America/Fortaleza', sourceLabel: row.source_label as string, totalCount: Number(row.total_count), correctCount: Number(row.correct_count), wrongCount: Number(row.wrong_count), blankCount: Number(row.blank_count), firstSeenCount: Number(row.first_seen_count), repeatedCount: Number(row.repeated_count), originKind: row.origin_kind as QuestionBatch['originKind'], sourceKind: (row.source_kind as QuestionBatch['sourceKind']) ?? 'UNKNOWN', status: row.status as QuestionBatch['status'], scoringPolicyCode: row.scoring_policy_code as QuestionBatch['scoringPolicyCode'], scoringPolicyVersion: row.scoring_policy_version as string, creationOperationId: row.creation_operation_id as UUID, createdAt: row.created_at as string, updatedAt: row.updated_at as string, provenance: { kind: row.provenance_kind as QuestionBatch['provenance']['kind'], sourceEntityId: row.provenance_source_entity_id as UUID | null, sourceField: row.provenance_source_field as string, methodologyVersion: row.provenance_methodology_version as string, recordedAt: row.provenance_recorded_at as string } }; }
