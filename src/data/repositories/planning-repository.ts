import type { PlannedStudyBlock, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type PlannedBlockRecord = PlannedStudyBlock & {
  createdAt: string;
  creationOperationId: UUID;
  rescheduledFromBlockId: UUID | null;
  studyPlanItemId: UUID | null;
  transverseCategory: 'TEST'|'CORRECTION'|'CLOSING'|'REPORT'|null;
  actualDurationSeconds: number;
  updatedAt: string;
};

export type DailyPlanningSnapshot = {
  actualDurationSeconds: number;
  blocks: PlannedBlockRecord[];
  plannedDurationSeconds: number;
};

export async function getDailyPlanning(studyPlanId: UUID, studyDate: string): Promise<DailyPlanningSnapshot> {
  const client = requireClient();
  const [{ data: blocks, error: blocksError }, { data: allocations, error: allocationsError }] = await Promise.all([
    client.from('planned_study_blocks').select('*, planned_study_block_items(study_plan_item_id)').eq('study_plan_id', studyPlanId).eq('planned_study_date', studyDate).order('planned_local_start_time', { ascending: true, nullsFirst: false }).order('created_at'),
    client.from('study_session_day_allocations').select('actual_duration_seconds, study_sessions!inner(study_plan_id)').eq('study_date', studyDate).eq('study_sessions.study_plan_id', studyPlanId),
  ]);
  if (blocksError || allocationsError) throw new RepositoryError('Não foi possível carregar a visão do dia.');
  const mapped = (blocks as Record<string, unknown>[]).map((row) => {
    const item = firstRelation(row.planned_study_block_items);
    return mapBlock(row, item?.study_plan_item_id as UUID | undefined);
  });
  return {
    blocks: mapped,
    plannedDurationSeconds: mapped.filter((block) => !['CANCELLED', 'RESCHEDULED'].includes(block.status)).reduce((sum, block) => sum + block.plannedDurationSeconds, 0),
    actualDurationSeconds: (allocations as { actual_duration_seconds: number }[]).reduce((sum, allocation) => sum + allocation.actual_duration_seconds, 0),
  };
}

export async function getPlannedBlock(id: UUID): Promise<PlannedBlockRecord> {
  const client = requireClient();
  const { data, error } = await client.from('planned_study_blocks').select('*, planned_study_block_items(study_plan_item_id), study_sessions(actual_duration_seconds)').eq('id', id).single();
  const item = data ? firstRelation(data.planned_study_block_items) : null;
  if (error || !data || (!item && !data.transverse_category)) throw new RepositoryError('O bloco planejado não está mais disponível.');
  return mapBlock(data, item?.study_plan_item_id as UUID | undefined);
}

export async function createPlannedTransverseBlock(input:{id:UUID;operationId:UUID;planId:UUID;date:string;durationSeconds:number;category:'TEST'|'CORRECTION'|'CLOSING'|'REPORT'}){
 return blockRpc('create_planned_transverse_block',{p_block_id:input.id,p_operation_id:input.operationId,p_study_plan_id:input.planId,p_study_date:input.date,p_duration_seconds:input.durationSeconds,p_category:input.category});
}

export async function createPlannedBlock(input: { id: UUID; operationId: UUID; planId: UUID; planItemId: UUID; date: string; durationSeconds: number; localStartTime: string | null }) {
  return blockRpc('create_planned_study_block', {
    p_block_id: input.id, p_operation_id: input.operationId, p_study_plan_id: input.planId,
    p_study_plan_item_id: input.planItemId, p_study_date: input.date,
    p_duration_seconds: input.durationSeconds, p_local_start_time: input.localStartTime,
  });
}

export async function cancelPlannedBlock(block: PlannedBlockRecord) {
  return blockRpc('cancel_planned_study_block', { p_block_id: block.id, p_updated_at: block.updatedAt });
}

export async function reschedulePlannedBlock(block: PlannedBlockRecord, input: { id: UUID; operationId: UUID; date: string; localStartTime: string | null }) {
  return blockRpc('reschedule_planned_study_block', {
    p_new_block_id: input.id, p_operation_id: input.operationId, p_block_id: block.id,
    p_updated_at: block.updatedAt, p_new_date: input.date, p_new_local_start_time: input.localStartTime,
  });
}

async function blockRpc(name: string, parameters: Record<string, unknown>) {
  const client = requireClient();
  const { data, error } = await client.rpc(name, parameters);
  if (error) {
    if (error.code === '40001') throw new RepositoryError('Este bloco foi alterado em outro dispositivo. Atualize e tente novamente.');
    throw new RepositoryError('Não foi possível salvar o planejamento. Os dados continuam no formulário.');
  }
  return data;
}

function mapBlock(row: Record<string, unknown>, studyPlanItemId?: UUID): PlannedBlockRecord {
  const time = row.planned_local_start_time as string | null;
  return {
    id: row.id as UUID, studyPlanId: row.study_plan_id as UUID,
    plannedStudyDate: row.planned_study_date as string, timeZone: 'America/Fortaleza',
    plannedLocalStartTime: time ? time.slice(0, 5) : null,
    plannedDurationSeconds: row.planned_duration_seconds as number,
    status: row.status as PlannedStudyBlock['status'],
    provenance: { kind: row.provenance_kind as PlannedStudyBlock['provenance']['kind'], sourceEntityId: row.provenance_source_entity_id as UUID | null, sourceField: row.provenance_source_field as string | null, methodologyVersion: row.provenance_methodology_version as string | null, recordedAt: row.provenance_recorded_at as string },
    creationOperationId: row.creation_operation_id as UUID, createdAt: row.created_at as string,
    updatedAt: row.updated_at as string, rescheduledFromBlockId: row.rescheduled_from_block_id as UUID | null,
    studyPlanItemId: studyPlanItemId ?? null,
    transverseCategory: (row.transverse_category as PlannedBlockRecord['transverseCategory']) ?? null,
    actualDurationSeconds: Array.isArray(row.study_sessions) ? row.study_sessions.reduce((sum:number,session:any)=>sum+Number(session.actual_duration_seconds??0),0) : 0,
  };
}
function firstRelation(value: unknown): Record<string, unknown> | null { if (Array.isArray(value)) return value[0] as Record<string, unknown> | undefined ?? null; return value && typeof value === 'object' ? value as Record<string, unknown> : null; }
function requireClient() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
