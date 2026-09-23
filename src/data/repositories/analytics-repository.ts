import type { StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import { plannedBlockContribution, rangesIntersect, sortByCivilDateAndId } from '@/domain/dashboard-metrics';
import { calculateDeclaredMastery, calculateSyllabusCoverage } from '@/domain/syllabus-coverage';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';
import { readAllPages } from './pagination';
import { scoringPolicyForNotice, type ScoringPolicyCode } from '@/domain/calculations';

export const DASHBOARD_TIME_ZONE = 'America/Fortaleza';

export type DateRange = { start: string; end: string };
export type QuestionMetrics = {
  total: number; correct: number; wrong: number; blank: number; net: number;
  grossPercent: number | null; netPercent: number | null;
  firstSeen: number; repeated: number; firstSeenPercent: number | null; repeatedPercent: number | null;
  scoringPolicyCode: ScoringPolicyCode;
};
export type SubjectTime = { id: string; name: string; seconds: number; percent: number };
export type SubjectQuestions = { id: string; name: string; historical: boolean; metrics: QuestionMetrics };
export type DashboardSnapshot = {
  range: DateRange;
  plannedSeconds: number;
  actualSeconds: number;
  planExecutionPercent: number | null;
  differenceSeconds: number;
  subjectTimes: SubjectTime[];
  rhythm: { date: string; actualSeconds: number; questions: number }[];
  questions: QuestionMetrics;
  questionsBySubject: SubjectQuestions[];
  coverage: ReturnType<typeof calculateSyllabusCoverage>;
  mastery: ReturnType<typeof calculateDeclaredMastery>;
  masteryAvailable: boolean;
  goals: { startsOn: string; endsOn: string; targetSeconds: number; actualSeconds: number; differenceSeconds: number; percent: number | null }[];
  reviews: { scheduled: number; completed: number; overdueNow: number; results: Record<'POOR' | 'PARTIAL' | 'GOOD' | 'STRONG', number> };
  mockExams: { count: number; lastDate: string | null; metrics: QuestionMetrics; results: { date: string; title: string | null; mode: string; scopeCode: string | null; correct: number; total: number; percent: number | null }[] };
  essays: { count: number; corrected: number; lastDate: string | null; lastScorePercent: number | null; averagePercent: number | null };
};

type Row = Record<string, any>;

export async function getDashboardSnapshot(userId: UUID, range: DateRange, resolvedPlan?: {id:string;official_notice_id:string;notice_stable_key?:string}): Promise<DashboardSnapshot | null> {
  const client = requireClient();
  const planResult = resolvedPlan ? {data:resolvedPlan,error:null} : await client.from('study_plans').select('id, official_notice_id').eq('user_id', userId).in('status', ['ACTIVE', 'DRAFT']).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  const { data: plan, error: planError }=planResult;
  if (planError) throw new RepositoryError('Não foi possível localizar o plano atual.');
  if (!plan) return null;
  const planId = plan.id as string;
  const scoringPolicy = scoringPolicyForNotice(resolvedPlan?.notice_stable_key ?? 'official-notice:tcego:a01:edital-01-2026');

  let items:Row[],nodes:Row[],blocks:Row[],batches:Row[],reviewRows:Row[],exams:Row[],essays:Row[],goalData:Row[],essayActivities:Row[];
  try {[items,nodes,blocks,batches,reviewRows,exams,essays,goalData]=await Promise.all([
    pages((f,t)=>client.from('study_plan_items').select('*').eq('study_plan_id',planId).order('id').range(f,t)),
    pages((f,t)=>client.from('syllabus_nodes').select('*').eq('official_notice_id',plan.official_notice_id).order('id').range(f,t)),
    pages((f,t)=>client.from('planned_study_blocks').select('id,planned_duration_seconds,status,study_sessions(actual_duration_seconds)').eq('study_plan_id',planId).gte('planned_study_date',range.start).lte('planned_study_date',range.end).neq('status','CANCELLED').order('id').range(f,t)),
    pages((f,t)=>client.from('question_batches').select('id,study_date,study_plan_item_id,total_count,correct_count,wrong_count,blank_count,first_seen_count,repeated_count').eq('study_plan_id',planId).eq('status','ACTIVE').eq('origin_kind','PRACTICE').gte('study_date',range.start).lte('study_date',range.end).order('id').range(f,t)),
    pages((f,t)=>client.from('reviews').select('id,scheduled_date,status,result_kind,completed_at_utc').eq('study_plan_id',planId).order('id').range(f,t)),
    pages((f,t)=>client.from('mock_exams').select('id,exam_date,title,mode,scope_code,p1_total,p1_correct,p1_wrong,p1_blank,p2_total,p2_correct,p2_wrong,p2_blank,p3_total,p3_correct,p3_wrong,p3_blank').eq('study_plan_id',planId).eq('status','ACTIVE').gte('exam_date',range.start).lte('exam_date',range.end).order('id').range(f,t)),
    pages((f,t)=>client.from('essay_practices').select('id,creation_operation_id,practice_date,duration_seconds,score_value,score_max').eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',range.start).lte('practice_date',range.end).order('id').range(f,t)),
    pages((f,t)=>client.from('goals').select('id,starts_on,ends_on,target_value,created_at,status').eq('study_plan_id',planId).eq('kind','TIME').eq('target_unit','SECONDS').eq('status','ACTIVE').lte('starts_on',range.end).gte('ends_on',range.start).order('id').range(f,t)),
  ]);} catch {throw new RepositoryError('Não foi possível atualizar o Dashboard. Tente novamente.');}
  let essayPlanningUnavailable=false;try{essayActivities=await pages((f,t)=>client.from('planned_essay_activities').select('id,planned_date,planned_duration_seconds,status,practice_id').eq('study_plan_id',planId).gte('planned_date',range.start).lte('planned_date',range.end).order('id').range(f,t));}catch(error){essayPlanningUnavailable=isMissingOptionalSchema(error as any);if(!essayPlanningUnavailable)throw new RepositoryError('Não foi possível carregar os tempos discursivos do Dashboard.');essayActivities=[];}
  sortByCivilDateAndId(exams,row=>String(row.exam_date));
  sortByCivilDateAndId(essays,row=>String(row.practice_date));
  const goalRows = dedupeGoals(goalData).filter((goal) =>
    rangesIntersect(goal.starts_on, goal.ends_on, range.start, range.end));
  const allocationStart = goalRows.reduce((earliest, goal) => goal.starts_on < earliest ? goal.starts_on : earliest, range.start);
  const allocationEnd = goalRows.reduce((latest, goal) => goal.ends_on > latest ? goal.ends_on : latest, range.end);
  let allAllocations:Row[],manualEssayRows:Row[],essayAllocations:Row[],linkedRows:Row[];try{[allAllocations,manualEssayRows,essayAllocations,linkedRows]=await Promise.all([
    studyAllocations(client, planId, allocationStart, allocationEnd),
    pages((f,t)=>client.from('essay_practices').select('id,creation_operation_id,practice_date,duration_seconds').eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',allocationStart).lte('practice_date',allocationEnd).order('id').range(f,t)),
    essayPlanningUnavailable?Promise.resolve([]):pages((f,t)=>client.from('planned_essay_day_allocations').select('activity_id,study_date,actual_duration_seconds,planned_essay_activities!inner(study_plan_id)').eq('planned_essay_activities.study_plan_id',planId).gte('study_date',allocationStart).lte('study_date',allocationEnd).order('study_date').order('activity_id').range(f,t)),
    essayPlanningUnavailable?Promise.resolve([]):pages((f,t)=>client.from('planned_essay_activities').select('id,practice_id').eq('study_plan_id',planId).order('id').range(f,t)),
  ]);}catch{throw new RepositoryError('Não foi possível integrar os tempos discursivos do Dashboard.');}
  const linkedPracticeIds = new Set(linkedRows.map((row)=>row.practice_id));
  const executionOperationIds = new Set(linkedRows.map((row)=>row.id));
  const manualEssayDurations = manualEssayRows.filter((row)=>!linkedPracticeIds.has(row.id) && !executionOperationIds.has(row.creation_operation_id) && row.duration_seconds != null);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const subjectForItem = (itemId: string) => {
    const item = itemById.get(itemId);
    let node = item ? nodeById.get(item.syllabus_node_id) : undefined;
    const visited = new Set<string>();
    while (node && node.kind !== 'SUBJECT' && node.parent_id && !visited.has(node.id)) {
      visited.add(node.id); node = nodeById.get(node.parent_id);
    }
    return node?.kind === 'SUBJECT' ? { id: node.id as string, name: node.canonical_text as string, historical: item?.included_in_plan === false } : { id: 'unattributed', name: 'Conteúdo não atribuído', historical: item?.included_in_plan === false };
  };

  const commonPlannedSeconds = blocks.reduce((sum, row) => sum + plannedBlockContribution({
    plannedDurationSeconds: Number(row.planned_duration_seconds),
    status: row.status,
    linkedSessionDurationSeconds: (row.study_sessions as Row[] ?? []).map((session) => Number(session.actual_duration_seconds)),
  }), 0);
  const essayPlannedSeconds = essayActivities.filter((row) => row.status !== 'CANCELLED' && row.planned_date >= range.start && row.planned_date <= range.end).reduce((sum, row) => sum + Number(row.planned_duration_seconds ?? 0), 0);
  const plannedSeconds = commonPlannedSeconds + essayPlannedSeconds;
  const allocations = allAllocations.filter((row) => row.study_date >= range.start && row.study_date <= range.end);
  const essayActualInRange = essayAllocations.filter((row)=>row.study_date>=range.start&&row.study_date<=range.end).reduce((sum,row)=>sum+Number(row.actual_duration_seconds),0) + manualEssayDurations.filter((row)=>row.practice_date>=range.start&&row.practice_date<=range.end).reduce((sum,row)=>sum+Number(row.duration_seconds),0);
  const actualSeconds = allocations.reduce((sum, row) => sum + Number(row.actual_duration_seconds), 0) + essayActualInRange;
  const subjectSeconds = new Map<string, { name: string; seconds: number }>();
  for (const allocation of allocations) {
    const session = relationOne(allocation.study_sessions);
    const sessionItems = (session?.study_session_items ?? []) as Row[];
    if (sessionItems.length === 1) addTime(subjectSeconds, subjectForItem(sessionItems[0].study_plan_item_id), Number(allocation.actual_duration_seconds));
    else if (sessionItems.length > 1) {
      const sessionTotal = Number(session?.actual_duration_seconds ?? 0);
      let attributed = 0;
      for (const sessionItem of sessionItems) {
        const available = Math.max(0, Number(allocation.actual_duration_seconds) - attributed);
        const proportional = sessionTotal > 0 ? Number(allocation.actual_duration_seconds) * Number(sessionItem.actual_duration_seconds ?? 0) / sessionTotal : 0;
        const seconds = Math.min(available, Math.max(0, proportional));
        attributed += seconds; addTime(subjectSeconds, subjectForItem(sessionItem.study_plan_item_id), seconds);
      }
      if (attributed < Number(allocation.actual_duration_seconds)) addTime(subjectSeconds, transverseLabel(session?.transverse_category), Number(allocation.actual_duration_seconds) - attributed);
    } else addTime(subjectSeconds, transverseLabel(session?.transverse_category), Number(allocation.actual_duration_seconds));
  }
  if (essayActualInRange > 0) subjectSeconds.set('essay', { name: 'Discursiva', seconds: essayActualInRange });
  const subjectTimes = [...subjectSeconds].map(([id, value]) => ({ id, name: value.name, seconds: value.seconds, percent: actualSeconds > 0 ? value.seconds / actualSeconds * 100 : 0 })).sort((a, b) => b.seconds - a.seconds);

  const questions = questionMetrics(batches, scoringPolicy);
  const batchesBySubject = new Map<string, { name: string; historical: boolean; rows: Row[] }>();
  for (const batch of batches) {
    const subject = subjectForItem(batch.study_plan_item_id);
    const entry = batchesBySubject.get(subject.id) ?? { name: subject.name, historical: subject.historical, rows: [] };
    entry.rows.push(batch); entry.historical ||= subject.historical; batchesBySubject.set(subject.id, entry);
  }
  const questionsBySubject = [...batchesBySubject].map(([id, entry]) => ({ id, name: entry.name, historical: entry.historical, metrics: questionMetrics(entry.rows, scoringPolicy) })).sort((a, b) => b.metrics.total - a.metrics.total);

  const rhythmMap = new Map(eachDate(range).map((date) => [date, { date, actualSeconds: 0, questions: 0 }]));
  allocations.forEach((row) => { const day = rhythmMap.get(row.study_date); if (day) day.actualSeconds += Number(row.actual_duration_seconds); });
  essayAllocations.forEach((row)=>{const day=rhythmMap.get(row.study_date);if(day)day.actualSeconds+=Number(row.actual_duration_seconds);});
  manualEssayDurations.forEach((row)=>{const day=rhythmMap.get(row.practice_date);if(day)day.actualSeconds+=Number(row.duration_seconds);});
  batches.forEach((row) => { const day = rhythmMap.get(row.study_date); if (day) day.questions += Number(row.total_count); });

  const coverageNodes = nodes.map(mapCoverageNode);
  const coverageItems = items.map(mapCoverageItem);
  const coverage = calculateSyllabusCoverage(coverageNodes, coverageItems);
  const mastery = calculateDeclaredMastery(coverageNodes, coverageItems);
  const masteryAvailable = items.length > 0 && Object.prototype.hasOwnProperty.call(items[0], 'declared_mastery_level');
  const completed = reviewRows.filter((row) => row.status === 'COMPLETED' && instantDate(row.completed_at_utc) >= range.start && instantDate(row.completed_at_utc) <= range.end);
  const today = fortalezaToday();
  const resultCounts = { POOR: 0, PARTIAL: 0, GOOD: 0, STRONG: 0 };
  completed.forEach((row) => { if (row.result_kind in resultCounts) resultCounts[row.result_kind as keyof typeof resultCounts]++; });

  const examRows = exams.map((exam) => ({ total_count: exam.p1_total + exam.p2_total + exam.p3_total, correct_count: exam.p1_correct + exam.p2_correct + exam.p3_correct, wrong_count: exam.p1_wrong + exam.p2_wrong + exam.p3_wrong, blank_count: exam.p1_blank + exam.p2_blank + exam.p3_blank, first_seen_count: 0, repeated_count: 0 }));
  const corrected = essays.filter((row) => row.score_value != null && row.score_max != null && Number(row.score_max) > 0);
  const score = (row: Row) => Number(row.score_value) / Number(row.score_max) * 100;
  const latestCorrected = [...corrected].sort((a, b) => b.practice_date.localeCompare(a.practice_date))[0];
  const goals = goalRows.map((goal) => {
    const goalActual = allAllocations.filter((row) => row.study_date >= goal.starts_on && row.study_date <= goal.ends_on).reduce((sum, row) => sum + Number(row.actual_duration_seconds), 0) + essayAllocations.filter((row)=>row.study_date>=goal.starts_on&&row.study_date<=goal.ends_on).reduce((sum,row)=>sum+Number(row.actual_duration_seconds),0) + manualEssayDurations.filter((row)=>row.practice_date>=goal.starts_on&&row.practice_date<=goal.ends_on).reduce((sum,row)=>sum+Number(row.duration_seconds),0);
    const target = Number(goal.target_value);
    return { startsOn: goal.starts_on, endsOn: goal.ends_on, targetSeconds: target, actualSeconds: goalActual, differenceSeconds: goalActual - target, percent: target > 0 ? goalActual / target * 100 : null };
  });

  return {
    range, plannedSeconds, actualSeconds, differenceSeconds: actualSeconds - plannedSeconds,
    planExecutionPercent: plannedSeconds > 0 ? actualSeconds / plannedSeconds * 100 : null,
    subjectTimes, rhythm: [...rhythmMap.values()], questions, questionsBySubject,
    coverage, mastery, masteryAvailable, goals,
    reviews: { scheduled: reviewRows.filter((row) => row.status !== 'CANCELLED' && row.status !== 'RESCHEDULED' && row.scheduled_date >= range.start && row.scheduled_date <= range.end).length, completed: completed.length, overdueNow: reviewRows.filter((row) => row.status === 'SCHEDULED' && row.scheduled_date < today).length, results: resultCounts },
    mockExams: { count: exams.length, lastDate: exams.at(-1)?.exam_date ?? null, metrics: questionMetrics(examRows, scoringPolicy), results: exams.map((exam,index)=>({date:exam.exam_date,title:exam.title??null,mode:exam.mode,scopeCode:exam.scope_code??null,correct:examRows[index].correct_count,total:examRows[index].total_count,percent:examRows[index].total_count?examRows[index].correct_count/examRows[index].total_count*100:null})) },
    essays: { count: essays.length, corrected: corrected.length, lastDate: essays.at(-1)?.practice_date ?? null, lastScorePercent: latestCorrected ? score(latestCorrected) : null, averagePercent: corrected.length ? corrected.reduce((sum, row) => sum + score(row), 0) / corrected.length : null },
  };
}

function questionMetrics(rows: Row[], scoringPolicyCode: ScoringPolicyCode): QuestionMetrics {
  const sums = rows.reduce<Pick<QuestionMetrics, 'total' | 'correct' | 'wrong' | 'blank' | 'firstSeen' | 'repeated'>>((a, row) => ({ total: a.total + Number(row.total_count), correct: a.correct + Number(row.correct_count), wrong: a.wrong + Number(row.wrong_count), blank: a.blank + Number(row.blank_count), firstSeen: a.firstSeen + Number(row.first_seen_count ?? 0), repeated: a.repeated + Number(row.repeated_count ?? 0) }), { total: 0, correct: 0, wrong: 0, blank: 0, firstSeen: 0, repeated: 0 });
  const score = scoringPolicyCode === 'FCC_CORRECT_COUNT' ? sums.correct : sums.correct - sums.wrong;
  return { ...sums, scoringPolicyCode, net: score, grossPercent: sums.total ? sums.correct / sums.total * 100 : null, netPercent: sums.total ? score / sums.total * 100 : null, firstSeenPercent: sums.total ? sums.firstSeen / sums.total * 100 : null, repeatedPercent: sums.total ? sums.repeated / sums.total * 100 : null };
}
function relationOne(value: Row | Row[] | null): Row | null { return Array.isArray(value) ? value[0] ?? null : value; }
function addTime(map: Map<string, { name: string; seconds: number }>, subject: { id: string; name: string }, seconds: number) { const value = map.get(subject.id) ?? { name: subject.name, seconds: 0 }; value.seconds += seconds; map.set(subject.id, value); }
function transverseLabel(category: unknown) {
  const labels: Record<string, string> = { TEST: 'Atividade transversal · teste', CORRECTION: 'Atividade transversal · correção', CLOSING: 'Atividade transversal · fechamento', REPORT: 'Atividade transversal · relatório' };
  const code = typeof category === 'string' ? category : '';
  return code in labels ? { id: `transverse:${code}`, name: labels[code] } : { id: 'unattributed', name: 'Conteúdo não atribuído' };
}
function mapCoverageNode(row: Row): SyllabusNode { return { id: row.id, officialNoticeId: row.official_notice_id, parentId: row.parent_id, stableKey: row.stable_key, kind: row.kind, activeForStudy: row.active_for_study !== false, originalReference: row.original_reference, rawSourceText: row.raw_source_text, canonicalText: row.canonical_text, position: row.position, depth: row.depth, orderPath: row.order_path, sourceStartLine: row.source_start_line, sourceEndLine: row.source_end_line, rawSourceTextHash: row.raw_source_text_hash, createdByImportId: row.created_by_import_id, lastSeenImportId: row.last_seen_import_id, provenance: { kind: 'OFFICIAL_SOURCE', sourceEntityId: null, sourceField: null, methodologyVersion: null, recordedAt: '' } }; }
function mapCoverageItem(row: Row): StudyPlanItem { return { id: row.id, studyPlanId: '' as UUID, officialNoticeId: '' as UUID, syllabusNodeId: row.syllabus_node_id, difficulty: null, volume: null, topicPriority: null, studyCycle: null, currentStudyState: row.current_study_state, declaredMasteryLevel: row.declared_mastery_level ?? null, includedInPlan: row.included_in_plan, provenance: { kind: 'USER_DECLARED', sourceEntityId: null, sourceField: null, methodologyVersion: null, recordedAt: '' } }; }
function eachDate(range: DateRange) { const dates: string[] = []; const cursor = new Date(`${range.start}T12:00:00Z`); const end = new Date(`${range.end}T12:00:00Z`); while (cursor <= end) { dates.push(cursor.toISOString().slice(0, 10)); cursor.setUTCDate(cursor.getUTCDate() + 1); } return dates; }
function fortalezaToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: DASHBOARD_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function instantDate(value: string | null) { return value ? new Intl.DateTimeFormat('en-CA', { timeZone: DASHBOARD_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value)) : ''; }
function dedupeGoals(rows: Row[]) { const seen = new Set<string>(); return rows.filter((row) => { const key = `${row.starts_on}:${row.ends_on}`; if (seen.has(key)) return false; seen.add(key); return row.status === 'ACTIVE'; }); }
function pages(factory:(from:number,to:number)=>PromiseLike<{data:Row[]|null;error:any}>){return readAllPages<Row>(factory);}
async function studyAllocations(client:any,planId:string,start:string,end:string){
  const run=(fields:string)=>pages((f,t)=>client.from('study_session_day_allocations').select(fields).eq('study_sessions.study_plan_id',planId).gte('study_date',start).lte('study_date',end).order('study_date').order('study_session_id').range(f,t));
  try{return await run('study_session_id,study_date,actual_duration_seconds,study_sessions!inner(id,study_plan_id,actual_duration_seconds,transverse_category,study_session_items(study_plan_item_id,actual_duration_seconds))');}
  catch(error){const value=error as {code?:string;message?:string};if(value.code!=='42703'&&value.code!=='PGRST204'&&!value.message?.includes('transverse_category'))throw error;return run('study_session_id,study_date,actual_duration_seconds,study_sessions!inner(id,study_plan_id,actual_duration_seconds,study_session_items(study_plan_item_id,actual_duration_seconds))');}
}
function requireClient() { if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.'); return supabase; }
