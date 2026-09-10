import type { Goal, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type WeeklyGoalSnapshot = { goals: Goal[]; actualDurationSeconds: number };

export async function getWeeklyGoalSnapshot(studyPlanId: UUID, startsOn: string, endsOn: string): Promise<WeeklyGoalSnapshot> {
  const client = requireClient();
  const [{ data: goals, error: goalsError }, { data: allocations, error: allocationsError }] = await Promise.all([
    client.from('goals').select('*').eq('study_plan_id', studyPlanId).eq('kind', 'TIME').eq('starts_on', startsOn).eq('ends_on', endsOn).order('created_at', { ascending: false }),
    client.from('study_session_day_allocations').select('actual_duration_seconds, study_sessions!inner(study_plan_id)').gte('study_date', startsOn).lte('study_date', endsOn).eq('study_sessions.study_plan_id', studyPlanId),
  ]);
  if (goalsError || allocationsError) throw new RepositoryError('Não foi possível carregar a meta semanal.');
  return { goals: (goals as Record<string, unknown>[]).map(mapGoal), actualDurationSeconds: (allocations as { actual_duration_seconds: number }[]).reduce((sum, row) => sum + row.actual_duration_seconds, 0) };
}

export async function createTimeGoalVersion(input: { id: UUID; operationId: UUID; planId: UUID; targetSeconds: number; startsOn: string; endsOn: string }) {
  const client = requireClient();
  const { data, error } = await client.rpc('create_time_goal_version', { p_goal_id: input.id, p_operation_id: input.operationId, p_study_plan_id: input.planId, p_target_seconds: input.targetSeconds, p_starts_on: input.startsOn, p_ends_on: input.endsOn });
  if (error) throw new RepositoryError('Não foi possível salvar a meta. O valor continua no formulário.');
  return mapGoal(Array.isArray(data) ? data[0] : data);
}

export async function cancelTimeGoal(goal: Goal) {
  const client = requireClient();
  const { error } = await client.rpc('cancel_time_goal', { p_goal_id: goal.id, p_created_at: goal.createdAt });
  if (error) {
    if (error.code === '40001') throw new RepositoryError('A meta foi alterada em outro dispositivo. Atualize e tente novamente.');
    throw new RepositoryError('Não foi possível cancelar a meta.');
  }
}

function mapGoal(row: Record<string, unknown>): Goal { return { id: row.id as UUID, studyPlanId: row.study_plan_id as UUID, studyPlanItemId: row.study_plan_item_id as UUID | null, kind: row.kind as Goal['kind'], targetValue: Number(row.target_value), targetUnit: row.target_unit as Goal['targetUnit'], startsOn: row.starts_on as string, endsOn: row.ends_on as string, status: row.status as Goal['status'], supersedesGoalId: row.supersedes_goal_id as UUID | null, creationOperationId: row.creation_operation_id as UUID, createdAt: row.created_at as string, cancelledAt: row.cancelled_at as string | null, timeZone: 'America/Fortaleza', provenance: { kind: row.provenance_kind as Goal['provenance']['kind'], sourceEntityId: row.provenance_source_entity_id as UUID | null, sourceField: row.provenance_source_field as string | null, methodologyVersion: row.provenance_methodology_version as string | null, recordedAt: row.provenance_recorded_at as string } }; }
function requireClient() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
