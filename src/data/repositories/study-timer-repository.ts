import type { StudyActivityKind, StudyTimerRun, StudyTimerSegment, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type ActiveTimer = StudyTimerRun & { segments: StudyTimerSegment[] };

export async function getActiveStudyTimer(planId: UUID): Promise<ActiveTimer | null> {
  const client = requireClient();
  const { data, error } = await client.from('study_timer_runs').select('*, study_timer_segments(*)').eq('study_plan_id', planId).in('status', ['RUNNING', 'PAUSED']).maybeSingle();
  if (error) throw new RepositoryError('Não foi possível reconciliar o cronômetro com o Supabase.');
  return data ? mapTimer(data) : null;
}

export async function startStudyTimer(input: { timerId: UUID; operationId: UUID; planId: UUID; planItemId: UUID; plannedBlockId: UUID | null; activityKind: StudyActivityKind }) {
  return timerRpc('start_study_timer', { p_timer_id: input.timerId, p_operation_id: input.operationId, p_study_plan_id: input.planId, p_study_plan_item_id: input.planItemId, p_activity_kind: input.activityKind, p_planned_study_block_id: input.plannedBlockId });
}
export async function pauseStudyTimer(timerId: UUID, operationId: UUID) { return timerRpc('pause_study_timer', { p_timer_id: timerId, p_operation_id: operationId }); }
export async function resumeStudyTimer(timerId: UUID, operationId: UUID) { return timerRpc('resume_study_timer', { p_timer_id: timerId, p_operation_id: operationId }); }
export async function finalizeStudyTimer(timerId: UUID, operationId: UUID, sessionId: UUID) { return timerRpc('finalize_study_timer', { p_timer_id: timerId, p_operation_id: operationId, p_session_id: sessionId }); }
export async function cancelStudyTimer(timerId: UUID, operationId: UUID) { return timerRpc('cancel_study_timer', { p_timer_id: timerId, p_operation_id: operationId }); }

export function estimatedElapsedSeconds(timer: ActiveTimer, visualNow = Date.now()) {
  return Math.max(0, Math.floor(timer.segments.reduce((sum, segment) => {
    const end = segment.endedAtUtc ? new Date(segment.endedAtUtc).getTime() : visualNow;
    return sum + Math.max(0, end - new Date(segment.startedAtUtc).getTime());
  }, 0) / 1000));
}

async function timerRpc(name: string, parameters: Record<string, unknown>) {
  const client = requireClient();
  const { error } = await client.rpc(name, parameters);
  if (error) {
    if (error.code === '23505') throw new RepositoryError('Já existe um cronômetro ativo neste plano.');
    if (error.message.includes('pelo menos 60')) throw new RepositoryError('Estude por pelo menos 60 segundos ativos antes de finalizar.');
    if (error.message.includes('24 horas')) throw new RepositoryError('O cronômetro ultrapassou 24 horas. Cancele-o para iniciar outro.');
    throw new RepositoryError('A operação não foi confirmada pelo Supabase. O último estado confirmado foi mantido; tente novamente.');
  }
}

function mapTimer(row: Record<string, unknown>): ActiveTimer {
  return { id: row.id as UUID, studyPlanId: row.study_plan_id as UUID, studyPlanItemId: row.study_plan_item_id as UUID, plannedStudyBlockId: row.planned_study_block_id as UUID | null, activityKind: row.activity_kind as StudyActivityKind, status: row.status as StudyTimerRun['status'], creationOperationId: row.creation_operation_id as UUID, startedAtUtc: row.started_at_utc as string, finalizedAtUtc: row.finalized_at_utc as string | null, finalizedSessionId: row.finalized_session_id as UUID | null, timeZone: 'America/Fortaleza', createdAt: row.created_at as string, updatedAt: row.updated_at as string, provenance: { kind: 'OBSERVED_ACTIVITY', sourceEntityId: row.provenance_source_entity_id as UUID | null, sourceField: row.provenance_source_field as string, methodologyVersion: row.provenance_methodology_version as string, recordedAt: row.provenance_recorded_at as string }, segments: ((row.study_timer_segments as Record<string, unknown>[] | null) ?? []).map((segment) => ({ id: segment.id as UUID, timerRunId: segment.timer_run_id as UUID, startedAtUtc: segment.started_at_utc as string, endedAtUtc: segment.ended_at_utc as string | null, createdAt: segment.created_at as string })).sort((a, b) => a.startedAtUtc.localeCompare(b.startedAtUtc)) };
}
function requireClient() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
