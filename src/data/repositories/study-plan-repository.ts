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
import { buildCanonicalSubjectBootstrapItems, CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY } from '@/domain/study-cycle';
import { TCEGO_SUBJECT_STRATEGY } from '@/domain/tcego-plan';
import { RepositoryError } from './catalog-repository';

export type StudyPlanItemValues = Pick<
  StudyPlanItem,
  'currentStudyState' | 'difficulty' | 'includedInPlan' | 'studyCycle' | 'topicPriority' | 'volume'
  | 'declaredMasteryLevel'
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
  const plan = mapPlan(planRow);
  const items = itemRows.map(mapPlanItem);
  const inserted = await bootstrapCanonicalSubjects(plan, items, notice.stableKey);
  if (!inserted) return { plan, items };

  const { data: refreshedRows, error: refreshError } = await client
    .from('study_plan_items')
    .select('*')
    .eq('study_plan_id', plan.id);
  if (refreshError) throw new RepositoryError('Não foi possível recarregar as disciplinas canônicas do plano.');
  return { plan, items: refreshedRows.map(mapPlanItem) };
}

export async function getOrCreateStudyPlanSnapshot(userId: UUID, notice: OfficialNotice): Promise<StudyPlanSnapshot> {
  const current = await getStudyPlanSnapshot(userId, notice);
  if (current.plan) return current;
  await getOrCreatePlan(userId, notice);
  return getStudyPlanSnapshot(userId, notice);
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
  const row = {
      study_plan_id: plan.id,
      official_notice_id: notice.id,
      syllabus_node_id: node.id,
      difficulty: values.difficulty,
      volume: values.volume,
      topic_priority: values.topicPriority,
      study_cycle: values.studyCycle,
      current_study_state: values.currentStudyState,
      declared_mastery_level: values.declaredMasteryLevel,
      included_in_plan: values.includedInPlan,
      provenance_kind: 'USER_DECLARED',
      provenance_source_entity_id: null,
      provenance_source_field: 'study_plan_item_form',
      provenance_methodology_version: null,
      provenance_recorded_at: recordedAt,
    };
  let { data, error } = await client.from('study_plan_items').upsert(row, { onConflict: 'study_plan_id,syllabus_node_id' }).select('*').single();
  if (error && missingMasteryColumn(error) && values.declaredMasteryLevel === null) ({ data, error } = await client.from('study_plan_items').upsert(withoutMastery(row), { onConflict: 'study_plan_id,syllabus_node_id' }).select('*').single());
  if (error && missingMasteryColumn(error) && values.declaredMasteryLevel !== null) throw new RepositoryError('Domínio declarado indisponível até a migration 00800 ser aplicada; nenhuma alteração foi salva.');
  if (error?.code === '23503' && node.stableKey.includes('/reading-unit:')) throw new RepositoryError('Este conteúdo ainda não está disponível no banco. Aplique as atualizações de catálogo pendentes indicadas em Meu Plano e toque em Atualizar.');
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

  if (!error) {
    const plan = mapPlan(data);
    await bootstrapCanonicalSubjects(plan, [], notice.stableKey);
    return plan;
  }
  if (error.code === '23505') {
    const retry = await getStudyPlanSnapshot(userId, notice);
    if (retry.plan) return retry.plan;
  }
  throw new RepositoryError('Não foi possível criar seu plano de estudos.');
}

async function bootstrapCanonicalSubjects(plan: StudyPlan, existingItems: readonly StudyPlanItem[], noticeStableKey: string) {
  const client = requireClient();
  const canonicalKeys = Object.keys(CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY).filter((key) => key.startsWith(`${noticeStableKey}/`));
  const { data: subjectRows, error: subjectsError } = await client
    .from('syllabus_nodes')
    .select('*')
    .eq('official_notice_id', plan.officialNoticeId)
    .in('stable_key', canonicalKeys);
  if (subjectsError) throw new RepositoryError('Não foi possível localizar as disciplinas canônicas do edital.');
  if (subjectRows.length !== canonicalKeys.length) throw new RepositoryError('O catálogo oficial não contém todas as disciplinas canônicas esperadas.');

  const missing = buildCanonicalSubjectBootstrapItems(
    plan.id,
    plan.officialNoticeId,
    existingItems,
    subjectRows.map((row) => ({ id: row.id as UUID, kind: row.kind as SyllabusNode['kind'], stableKey: row.stable_key as string })),
    new Date().toISOString(),
    Object.fromEntries(TCEGO_SUBJECT_STRATEGY.map((subject) => [subject.stableKey, { difficulty: subject.difficulty, volume: subject.volume }])),
  );
  if (missing.length === 0) return false;
  const rows = missing.map((item) => ({
      study_plan_id: item.studyPlanId,
      official_notice_id: item.officialNoticeId,
      syllabus_node_id: item.syllabusNodeId,
      difficulty: item.difficulty,
      volume: item.volume,
      topic_priority: item.topicPriority,
      study_cycle: item.studyCycle,
      current_study_state: item.currentStudyState,
      declared_mastery_level: item.declaredMasteryLevel,
      included_in_plan: item.includedInPlan,
      provenance_kind: item.provenance.kind,
      provenance_source_entity_id: item.provenance.sourceEntityId,
      provenance_source_field: item.provenance.sourceField,
      provenance_methodology_version: item.provenance.methodologyVersion,
      provenance_recorded_at: item.provenance.recordedAt,
    }));
  let { error } = await client.from('study_plan_items').upsert(rows, { ignoreDuplicates: true, onConflict: 'study_plan_id,syllabus_node_id' });
  if (error && missingMasteryColumn(error)) ({ error } = await client.from('study_plan_items').upsert(rows.map(withoutMastery), { ignoreDuplicates: true, onConflict: 'study_plan_id,syllabus_node_id' }));
  if (error) throw new RepositoryError('Não foi possível preparar as disciplinas canônicas do plano.');
  return true;
}
function missingMasteryColumn(error: { code?: string; message?: string }) { return error.code === '42703' || Boolean(error.message?.includes('declared_mastery_level')); }
function withoutMastery<T extends Record<string, unknown>>(row: T) { const { declared_mastery_level: _, ...compatible } = row; return compatible; }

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
    declaredMasteryLevel: row.declared_mastery_level == null ? null : row.declared_mastery_level as StudyPlanItem['declaredMasteryLevel'],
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
