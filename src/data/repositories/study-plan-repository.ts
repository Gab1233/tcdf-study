import type {
  OfficialNotice,
  StudyCycle,
  StudyPlan,
  StudyPlanItem,
  StudyState,
  SyllabusNode,
  TopicPriority,
  UUID,
} from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type StudyPlanItemValues = Pick<
  StudyPlanItem,
  'currentStudyState' | 'difficulty' | 'includedInPlan' | 'studyCycle' | 'topicPriority' | 'volume'
>;

export type StudyPlanSnapshot = { plan: StudyPlan | null; items: StudyPlanItem[] };

const planStableKey = (notice: OfficialNotice) => `study-plan:${notice.stableKey}`;

export async function getStudyPlanSnapshot(userId: UUID, notice: OfficialNotice): Promise<StudyPlanSnapshot> {
  const client = requireClient();
  const { data: planRow, error: planError } = await client
    .from('study_plans')
    .select('*')
    .eq('user_id', userId)
    .eq('stable_key', planStableKey(notice))
    .maybeSingle();
  if (planError) throw new RepositoryError('Não foi possível carregar seu plano de estudos.');
  if (!planRow) return { plan: null, items: [] };

  const { data: itemRows, error: itemsError } = await client
    .from('study_plan_items')
    .select('*')
    .eq('study_plan_id', planRow.id);
  if (itemsError) throw new RepositoryError('Não foi possível carregar os estados do seu plano.');
  return { plan: mapPlan(planRow), items: itemRows.map(mapPlanItem) };
}

export async function saveStudyPlanItem(
  userId: UUID,
  notice: OfficialNotice,
  node: SyllabusNode,
  values: StudyPlanItemValues,
): Promise<StudyPlanItem> {
  const client = requireClient();
  const plan = await getOrCreatePlan(userId, notice);
  const recordedAt = new Date().toISOString();
  const { data, error } = await client
    .from('study_plan_items')
    .upsert({
      study_plan_id: plan.id,
      official_notice_id: notice.id,
      syllabus_node_id: node.id,
      difficulty: values.difficulty,
      volume: values.volume,
      topic_priority: values.topicPriority,
      study_cycle: values.studyCycle,
      current_study_state: values.currentStudyState,
      included_in_plan: values.includedInPlan,
      provenance_kind: 'USER_DECLARED',
      provenance_source_entity_id: null,
      provenance_source_field: 'study_plan_item_form',
      provenance_methodology_version: null,
      provenance_recorded_at: recordedAt,
    }, { onConflict: 'study_plan_id,syllabus_node_id' })
    .select('*')
    .single();
  if (error) throw new RepositoryError('Não foi possível salvar o item do plano. Tente novamente.');
  return mapPlanItem(data);
}

async function getOrCreatePlan(userId: UUID, notice: OfficialNotice): Promise<StudyPlan> {
  const current = await getStudyPlanSnapshot(userId, notice);
  if (current.plan) return current.plan;
  const client = requireClient();
  const stableKey = planStableKey(notice);
  const { data, error } = await client
    .from('study_plans')
    .insert({
      user_id: userId,
      stable_key: stableKey,
      official_notice_id: notice.id,
      name: `${notice.authority} ${notice.role} ${notice.versionLabel}`,
      status: 'DRAFT',
      starts_on: null,
      target_date: null,
    })
    .select('*')
    .single();

  if (!error) return mapPlan(data);
  if (error.code === '23505') {
    const retry = await getStudyPlanSnapshot(userId, notice);
    if (retry.plan) return retry.plan;
  }
  throw new RepositoryError('Não foi possível criar seu plano de estudos.');
}

function requireClient() {
  if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.');
  return supabase;
}

function mapPlan(row: Record<string, unknown>): StudyPlan {
  return {
    id: row.id as UUID,
    userId: row.user_id as UUID,
    stableKey: row.stable_key as string,
    officialNoticeId: row.official_notice_id as UUID,
    name: row.name as string,
    status: row.status as StudyPlan['status'],
    startsOn: row.starts_on as string | null,
    targetDate: row.target_date as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapPlanItem(row: Record<string, unknown>): StudyPlanItem {
  return {
    id: row.id as UUID,
    studyPlanId: row.study_plan_id as UUID,
    officialNoticeId: row.official_notice_id as UUID,
    syllabusNodeId: row.syllabus_node_id as UUID,
    difficulty: row.difficulty as StudyPlanItem['difficulty'],
    volume: row.volume as StudyPlanItem['volume'],
    topicPriority: row.topic_priority as TopicPriority | null,
    studyCycle: row.study_cycle as StudyCycle | null,
    currentStudyState: row.current_study_state as StudyState,
    includedInPlan: row.included_in_plan as boolean,
    provenance: {
      kind: row.provenance_kind as StudyPlanItem['provenance']['kind'],
      sourceEntityId: row.provenance_source_entity_id as UUID | null,
      sourceField: row.provenance_source_field as string | null,
      methodologyVersion: row.provenance_methodology_version as string | null,
      recordedAt: row.provenance_recorded_at as string,
    },
  };
}
