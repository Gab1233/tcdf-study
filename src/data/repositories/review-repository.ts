import type { Review, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export async function getReviews(planId: UUID): Promise<Review[]> {
  const { data, error } = await client().from('reviews').select('*').eq('study_plan_id', planId).order('scheduled_date').order('created_at');
  if (error) throw new RepositoryError('Não foi possível carregar as revisões.');
  return (data ?? []).map(mapReview);
}
export async function saveReview(input: { id: UUID; planId: UUID; itemId: UUID; date: string; operationId: UUID; note: string; expectedUpdatedAt?: string | null }) {
  const { data, error } = await client().rpc('save_review', { p_id: input.id, p_study_plan_id: input.planId, p_study_plan_item_id: input.itemId, p_scheduled_date: input.date, p_creation_operation_id: input.operationId, p_source_study_session_id: null, p_source_question_batch_id: null, p_note: input.note, p_expected_updated_at: input.expectedUpdatedAt ?? null });
  if (error) throw new RepositoryError(error.message); return mapReview(data);
}
export async function completeReview(review: Review, method: string, result: Review['resultKind'], note: string) { return action('complete_review', { p_id: review.id, p_expected_updated_at: review.updatedAt, p_review_method: method, p_result_kind: result, p_note: note }); }
export async function cancelReview(review: Review) { return action('cancel_review', { p_id: review.id, p_expected_updated_at: review.updatedAt }); }
export async function rescheduleReview(review: Review, date: string, operationId: UUID) { return action('reschedule_review', { p_id: review.id, p_expected_updated_at: review.updatedAt, p_new_id: operationId, p_new_creation_operation_id: operationId, p_new_scheduled_date: date }); }
async function action(name: string, args: Record<string, unknown>) { const { data, error } = await client().rpc(name, args); if (error) throw new RepositoryError(error.message); return mapReview(data); }
function client() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
function mapReview(row: Record<string, unknown>): Review { return { id: row.id as UUID, studyPlanId: row.study_plan_id as UUID, studyPlanItemId: row.study_plan_item_id as UUID, sourceStudySessionId: row.source_study_session_id as UUID | null, sourceQuestionBatchId: row.source_question_batch_id as UUID | null, rescheduledFromReviewId: row.rescheduled_from_review_id as UUID | null, scheduledDate: row.scheduled_date as string, timeZone: row.time_zone as 'America/Fortaleza', status: row.status as Review['status'], completedAtUtc: row.completed_at_utc as string | null, reviewMethod: row.review_method as string | null, resultKind: row.result_kind as Review['resultKind'], note: row.note as string | null, creationOperationId: row.creation_operation_id as UUID, createdAt: row.created_at as string, updatedAt: row.updated_at as string, provenance: { kind: row.provenance_kind as 'USER_DECLARED', sourceEntityId: row.provenance_source_entity_id as UUID | null, sourceField: row.provenance_source_field as string, methodologyVersion: row.provenance_methodology_version as string, recordedAt: row.provenance_recorded_at as string } }; }
