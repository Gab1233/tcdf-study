import type { DashboardSnapshot, DateRange } from './analytics-repository';
import { DASHBOARD_TIME_ZONE, getDashboardSnapshot } from './analytics-repository';
import { aggregateQuestionMetrics, chooseSuggestion } from '@/domain/diagnostic';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { resolveEffectiveStudyCycle } from '@/domain/study-cycle';
import type { OfficialNotice, StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';
import { isValidCivilDate } from '@/domain/dashboard-metrics';
import { getActualDurationSeconds } from './actual-time-repository';
import { getDailyJournalEntries } from './daily-journal-repository';
import type { DailyJournalNote } from '@/domain/daily-journal';

type Row = Record<string, any>;
export type DiagnosticNote = { id: UUID; difficulties: string; adjustments: string; updatedAt: string };
export type DiagnosticSnapshot = {
  plan: { id: UUID; name: string }; range: DateRange; collectedAt: string; dashboard: DashboardSnapshot;
  questionDetails: Array<{ id: string; label: string; path: string; subjectId: string; subjectName: string; directToSubject: boolean; included: boolean; metrics: ReturnType<typeof aggregateQuestionMetrics> }>;
  errors: { counts: Record<string, number>; classified: number; unclassified: number };
  reviews: Row[]; mockExams: Row[]; essayPractices: Row[]; pendingEssays: Row[];
  planContext: Array<{ id: string; name: string; included: boolean; cycle: string; cycleSource: string; priority: string; difficulty: string; volume: string }>;
  suggestion: { text: string; rule: string }; note: DiagnosticNote | null; notesAvailable: boolean;
  goalComparisons: Array<{id:string;startsOn:string;endsOn:string;targetSeconds:number;actualSeconds:number;differenceSeconds:number;percent:number|null;status:string;supersedesGoalId:string|null;createdAt:string;usedForComparison:boolean;historyLimitation:boolean}>;
  questionPracticeTransparency: { aiGenerated: Row[]; unknownOriginCount: number };
  dailyJournal?: DailyJournalNote[];
  dailyJournalError?: string | null;
  limitations: string[];
};

export async function getDiagnosticSnapshot(userId: UUID, range: DateRange, notice?: OfficialNotice): Promise<DiagnosticSnapshot | null> {
  if(!isValidCivilDate(range.start)||!isValidCivilDate(range.end)||range.start>range.end)throw new RepositoryError('Intervalo civil inválido para o diagnóstico.');
  const client = required();
  let planQuery = client.from('study_plans').select('id,name,official_notice_id').eq('user_id', userId).in('status',['ACTIVE','DRAFT']);
  if (notice) planQuery = planQuery.eq('official_notice_id', notice.id);
  const { data: plan, error: planError } = await planQuery.order('updated_at',{ascending:false}).limit(1).maybeSingle();
  if (planError) throw new RepositoryError('Não foi possível localizar o plano do diagnóstico.');
  if(!plan)return null;
  const dashboard = await getDashboardSnapshot(userId, range, { ...plan, notice_stable_key: notice?.stableKey });
  if (!dashboard) return null;
  const planId = plan.id as UUID;
  const results = await Promise.all([
    allRows('study_plan_items', (q) => q.eq('study_plan_id', planId)),
    allRows('syllabus_nodes', (q) => q.eq('official_notice_id', plan.official_notice_id)),
    allRows('question_batches', (q) => q.select('*,question_batch_error_counts(*)').eq('study_plan_id',planId).eq('status','ACTIVE').gte('study_date',range.start).lte('study_date',range.end)),
    allRows('reviews', (q) => q.eq('study_plan_id',planId)),
    allRows('mock_exams', (q) => q.eq('study_plan_id',planId).eq('status','ACTIVE').gte('exam_date',range.start).lte('exam_date',range.end)),
    allRows('essay_practices', (q) => q.eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',range.start).lte('practice_date',range.end)),
    allRows('planned_essay_activities', (q) => q.eq('study_plan_id',planId).eq('status','REGISTRATION_PENDING')),
    allRows('goals',(q)=>q.eq('study_plan_id',planId).eq('kind','TIME').eq('target_unit','SECONDS').lte('starts_on',range.end).gte('ends_on',range.start)),
  ]);
  const [items,nodes,allBatches,reviews,mockExams,essayPractices,pendingEssays,goals] = results;
  const batches=allBatches.filter((batch)=>batch.origin_kind==='PRACTICE');
  const aiGenerated=allBatches.filter((batch)=>batch.origin_kind==='AI_GENERATED'||batch.source_kind==='AI_GENERATED');
  const unknownOriginCount=batches.filter((batch)=>!batch.source_kind||batch.source_kind==='UNKNOWN').length;
  const nodeById=new Map(nodes.map(n=>[n.id,n])); const itemById=new Map(items.map(i=>[i.id,i]));
  const subjectNode=(itemId:string)=>{let n=nodeById.get(itemById.get(itemId)?.syllabus_node_id);const seen=new Set();while(n&&n.kind!=='SUBJECT'&&n.parent_id&&!seen.has(n.id)){seen.add(n.id);n=nodeById.get(n.parent_id);}return n;};
  const grouped=new Map<string,Row[]>(); batches.forEach(b=>{const a=grouped.get(b.study_plan_item_id)??[];a.push(b);grouped.set(b.study_plan_item_id,a);});
  const questionDetails = [...grouped].map(([itemId, rows]) => {
    const item = itemById.get(itemId);
    const node = nodeById.get(item?.syllabus_node_id);
    const subject = subjectNode(itemId);
    const legacyGrouped = node?.active_for_study === false;
    const label = `${node?.canonical_text ?? 'Conteúdo não atribuído'}${legacyGrouped ? ' [registro anterior agrupado]' : ''}`;
    const path: string[] = [];
    const visited = new Set<string>();
    let cursor = node;
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      path.unshift(cursor === node ? label : cursor.canonical_text);
      cursor = cursor.parent_id ? nodeById.get(cursor.parent_id) : undefined;
    }
    return {
      id: itemId, label, path: path.join(' › '), subjectId: subject?.id ?? 'unattributed',
      subjectName: subject?.canonical_text ?? 'Conteúdo não atribuído', directToSubject: node?.kind === 'SUBJECT',
      included: !legacyGrouped && item?.included_in_plan === true,
      metrics: aggregateQuestionMetrics(rows as any, dashboard.questions.scoringPolicyCode),
    };
  });
  const counts:Record<string,number>={C:0,CC:0,L:0,I:0,A:0,CAL:0,EX:0,T:0}; batches.flatMap(b=>b.question_batch_error_counts??[]).forEach(e=>{if(e.error_code in counts)counts[e.error_code]+=Number(e.error_count);});
  const classified=Object.values(counts).reduce((a,b)=>a+b,0); const unclassified=Math.max(0,dashboard.questions.wrong-classified);
  const typedItems=items.map(mapItem); const typedNodes=nodes.map(mapNode);
  const planContext=typedItems.filter(i=>nodeById.get(i.syllabusNodeId)?.active_for_study!==false).filter(i=>i.includedInPlan||grouped.has(i.id)||dashboard.subjectTimes.some(s=>s.id===subjectNode(i.id)?.id)).map(i=>{const n=nodeById.get(i.syllabusNodeId);const cycle=resolveEffectiveStudyCycle(i,typedItems,typedNodes);return{id:i.id,name:n?.canonical_text??'Conteúdo sem nome',included:i.includedInPlan,cycle:cycle.cycle??'Não informado',cycleSource:cycle.source,priority:String(i.topicPriority??'Não informado'),difficulty:String(i.difficulty??'Não informado'),volume:String(i.volume??'Não informado')};});
  let note:DiagnosticNote|null=null,notesAvailable=true;
  const noteResult=await client.from('diagnostic_notes').select('*').eq('study_plan_id',planId).eq('period_start',range.start).eq('period_end',range.end).eq('time_zone',DASHBOARD_TIME_ZONE).maybeSingle();
  if(noteResult.error&&isMissingOptionalSchema(noteResult.error)) notesAvailable=false; else if(noteResult.error) throw new RepositoryError('Não foi possível consultar as anotações. Verifique a conexão e tente novamente.'); else if(noteResult.data) note={id:noteResult.data.id,difficulties:noteResult.data.difficulties,adjustments:noteResult.data.adjustments,updatedAt:noteResult.data.updated_at};
  const subjectIncluded=new Map<string,boolean>();typedItems.forEach(i=>{const subject=subjectNode(i.id);if(subject&&i.syllabusNodeId===subject.id)subjectIncluded.set(subject.id,i.includedInPlan);});
  const subjects=dashboard.questionsBySubject.map(s=>({id:s.id,name:s.name,included:subjectIncluded.get(s.id)??questionDetails.some(d=>d.subjectId===s.id&&d.included),studiedSeconds:dashboard.subjectTimes.find(t=>t.id===s.id)?.seconds??0,metrics:s.metrics}));
  dashboard.subjectTimes.filter(t=>t.id!=='essay'&&!subjects.some(s=>s.id===t.id)).forEach(t=>subjects.push({id:t.id,name:t.name,included:planContext.some(c=>c.included&&subjectNode(c.id)?.id===t.id),studiedSeconds:t.seconds,metrics:aggregateQuestionMetrics([],dashboard.questions.scoringPolicyCode)}));
  const limitations:string[]=[]; if(questionDetails.some(d=>d.directToSubject))limitations.push('Há baterias atribuídas somente à disciplina; elas não foram distribuídas artificialmente entre tópicos.');if(unclassified)limitations.push(`${unclassified} erro(s) não possuem classificação.`);if(essayPractices.some(e=>e.duration_seconds==null))limitations.push('Há práticas discursivas com duração desconhecida.');if(essayPractices.some(e=>e.score_value==null))limitations.push('Há práticas discursivas sem correção.');if(!notesAvailable)limitations.push('Anotações indisponíveis até a migration 00900 ser aplicada; rascunhos existem somente nesta sessão.');
  if (items.some(item => nodeById.get(item.syllabus_node_id)?.active_for_study === false)) limitations.push('Há registros anteriores agrupados: seus dados permanecem associados ao conteúdo original, sem distribuir tempo, questões, estado ou domínio entre os novos subtópicos. Esses agregados não integram a cobertura nem o domínio atuais.');
  const goalIntervals=[...new Set(goals.map(g=>`${g.starts_on}:${g.ends_on}`))];const actualByInterval=new Map<string,number>();await Promise.all(goalIntervals.map(async key=>{const[start,end]=key.split(':');actualByInterval.set(key,await getActualDurationSeconds(planId,start,end));}));
  const goalComparisons=goals.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).map((g,index,array)=>{const key=`${g.starts_on}:${g.ends_on}`,actual=actualByInterval.get(key)??0,target=Number(g.target_value);const active=g.status==='ACTIVE';return{id:g.id,startsOn:g.starts_on,endsOn:g.ends_on,targetSeconds:target,actualSeconds:actual,differenceSeconds:actual-target,percent:target>0?actual/target*100:null,status:g.status,supersedesGoalId:g.supersedes_goal_id??null,createdAt:g.created_at,usedForComparison:active,historyLimitation:!active&&!g.supersedes_goal_id&&!array.some(x=>x.supersedes_goal_id===g.id)};});
  let dailyJournal: DailyJournalNote[] = [];
  let dailyJournalError: string | null = null;
  if (range.start !== range.end) {
    try { dailyJournal = await getDailyJournalEntries(planId, range.start, range.end); }
    catch (error) {
      dailyJournalError = error instanceof Error ? error.message : 'Não foi possível carregar o diário geral deste período.';
      limitations.push(dailyJournalError);
    }
  }
  return {plan:{id:planId,name:plan.name},range,collectedAt:new Date().toISOString(),dashboard,questionDetails,questionPracticeTransparency:{aiGenerated,unknownOriginCount},errors:{counts,classified,unclassified},reviews,mockExams,essayPractices,pendingEssays,planContext,suggestion:chooseSuggestion({overdueReviews:dashboard.reviews.overdueNow,subjects}),note,notesAvailable,limitations,goalComparisons,dailyJournal,dailyJournalError};
}

export async function saveDiagnosticNote(input:{id:UUID;operationId:UUID;planId:UUID;range:DateRange;difficulties:string;adjustments:string;expectedUpdatedAt:string|null}){
  if(!isValidCivilDate(input.range.start)||!isValidCivilDate(input.range.end)||input.range.start>input.range.end)throw new RepositoryError('Intervalo civil inválido para salvar anotações.');
  const {data,error}=await required().rpc('save_diagnostic_note',{p_id:input.id,p_operation_id:input.operationId,p_study_plan_id:input.planId,p_period_start:input.range.start,p_period_end:input.range.end,p_time_zone:DASHBOARD_TIME_ZONE,p_difficulties:input.difficulties,p_adjustments:input.adjustments,p_expected_updated_at:input.expectedUpdatedAt});
  if(error){if(isMissingOptionalSchema(error))throw new RepositoryError('Anotações indisponíveis até a migration 00900 ser aplicada. O rascunho foi mantido nesta sessão.');if(error.code==='40001')throw new RepositoryError('Conflito: as anotações mudaram em outro cliente. Seu rascunho foi preservado; atualize e tente novamente.');throw new RepositoryError('Não foi possível salvar as anotações. Seu rascunho foi preservado; tente novamente.');}
  return {id:data.id as UUID,difficulties:data.difficulties,adjustments:data.adjustments,updatedAt:data.updated_at} satisfies DiagnosticNote;
}
export async function getDiagnosticNote(planId:UUID,range:DateRange):Promise<DiagnosticNote|null>{
  if(!isValidCivilDate(range.start)||!isValidCivilDate(range.end)||range.start>range.end)throw new RepositoryError('Intervalo civil inválido para consultar anotações.');
  const {data,error}=await required().from('diagnostic_notes').select('id,difficulties,adjustments,updated_at').eq('study_plan_id',planId).eq('period_start',range.start).eq('period_end',range.end).eq('time_zone',DASHBOARD_TIME_ZONE).maybeSingle();
  if(error)throw new RepositoryError('Não foi possível consultar a versão persistida. Tente novamente.');
  return data?{id:data.id as UUID,difficulties:data.difficulties,adjustments:data.adjustments,updatedAt:data.updated_at}:null;
}
async function allRows(table:string,apply:(q:any)=>any){const page=500;let from=0,out:Row[]=[];for(;;){let q=required().from(table).select('*');q=apply(q).order('id');const {data,error}=await q.range(from,from+page-1);if(error){if(table==='planned_essay_activities'&&isMissingOptionalSchema(error))return [];throw new RepositoryError('Não foi possível carregar todos os fatos do diagnóstico.');}out=out.concat(data??[]);if((data??[]).length<page)return out;from+=page;}}
function mapItem(r:Row):StudyPlanItem{return{id:r.id,studyPlanId:r.study_plan_id,officialNoticeId:r.official_notice_id,syllabusNodeId:r.syllabus_node_id,difficulty:r.difficulty,volume:r.volume,topicPriority:r.topic_priority,studyCycle:r.study_cycle,currentStudyState:r.current_study_state,declaredMasteryLevel:r.declared_mastery_level??null,includedInPlan:r.included_in_plan,provenance:{kind:r.provenance_kind,sourceEntityId:null,sourceField:null,methodologyVersion:null,recordedAt:r.provenance_recorded_at}};}
function mapNode(r:Row):SyllabusNode{return{id:r.id,officialNoticeId:r.official_notice_id,parentId:r.parent_id,stableKey:r.stable_key,kind:r.kind,activeForStudy:r.active_for_study!==false,originalReference:r.original_reference,rawSourceText:r.raw_source_text,canonicalText:r.canonical_text,position:r.position,depth:r.depth,orderPath:r.order_path,sourceStartLine:r.source_start_line,sourceEndLine:r.source_end_line,rawSourceTextHash:r.raw_source_text_hash,createdByImportId:r.created_by_import_id,lastSeenImportId:r.last_seen_import_id,provenance:{kind:'OFFICIAL_SOURCE',sourceEntityId:null,sourceField:null,methodologyVersion:null,recordedAt:''}};}
function required(){if(!supabase)throw new RepositoryError('Supabase não está configurado neste ambiente.');return supabase;}
