import type { DashboardSnapshot, DateRange } from './analytics-repository';
import { DASHBOARD_TIME_ZONE, getDashboardSnapshot } from './analytics-repository';
import { aggregateQuestionMetrics, chooseSuggestion } from '@/domain/diagnostic';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { resolveEffectiveStudyCycle } from '@/domain/study-cycle';
import type { StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

type Row = Record<string, any>;
export type DiagnosticNote = { id: UUID; difficulties: string; adjustments: string; updatedAt: string };
export type DiagnosticSnapshot = {
  plan: { id: UUID; name: string }; range: DateRange; collectedAt: string; dashboard: DashboardSnapshot;
  questionDetails: Array<{ id: string; label: string; path: string; subjectId: string; subjectName: string; directToSubject: boolean; included: boolean; metrics: ReturnType<typeof aggregateQuestionMetrics> }>;
  errors: { counts: Record<string, number>; classified: number; unclassified: number };
  reviews: Row[]; mockExams: Row[]; essayPractices: Row[]; pendingEssays: Row[];
  planContext: Array<{ id: string; name: string; included: boolean; cycle: string; cycleSource: string; priority: string; difficulty: string; volume: string }>;
  suggestion: { text: string; rule: string }; note: DiagnosticNote | null; notesAvailable: boolean;
  limitations: string[];
};

export async function getDiagnosticSnapshot(userId: UUID, range: DateRange): Promise<DiagnosticSnapshot | null> {
  const client = required();
  const dashboard = await getDashboardSnapshot(userId, range);
  if (!dashboard) return null;
  const { data: plan, error: planError } = await client.from('study_plans').select('id,name,official_notice_id').eq('user_id', userId).in('status',['ACTIVE','DRAFT']).order('updated_at',{ascending:false}).limit(1).single();
  if (planError) throw new RepositoryError('Não foi possível localizar o plano do diagnóstico.');
  const planId = plan.id as UUID;
  const results = await Promise.all([
    allRows('study_plan_items', (q) => q.eq('study_plan_id', planId)),
    allRows('syllabus_nodes', (q) => q.eq('official_notice_id', plan.official_notice_id)),
    allRows('question_batches', (q) => q.select('*,question_batch_error_counts(*)').eq('study_plan_id',planId).eq('status','ACTIVE').eq('origin_kind','PRACTICE').gte('study_date',range.start).lte('study_date',range.end)),
    allRows('reviews', (q) => q.eq('study_plan_id',planId)),
    allRows('mock_exams', (q) => q.eq('study_plan_id',planId).eq('status','ACTIVE').gte('exam_date',range.start).lte('exam_date',range.end)),
    allRows('essay_practices', (q) => q.eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',range.start).lte('practice_date',range.end)),
    allRows('planned_essay_activities', (q) => q.eq('study_plan_id',planId).eq('status','REGISTRATION_PENDING')),
  ]);
  const [items,nodes,batches,reviews,mockExams,essayPractices,pendingEssays] = results;
  const nodeById=new Map(nodes.map(n=>[n.id,n])); const itemById=new Map(items.map(i=>[i.id,i]));
  const subjectNode=(itemId:string)=>{let n=nodeById.get(itemById.get(itemId)?.syllabus_node_id);const seen=new Set();while(n&&n.kind!=='SUBJECT'&&n.parent_id&&!seen.has(n.id)){seen.add(n.id);n=nodeById.get(n.parent_id);}return n;};
  const grouped=new Map<string,Row[]>(); batches.forEach(b=>{const a=grouped.get(b.study_plan_item_id)??[];a.push(b);grouped.set(b.study_plan_item_id,a);});
  const questionDetails=[...grouped].map(([itemId,rows])=>{const item=itemById.get(itemId);const node=nodeById.get(item?.syllabus_node_id);const subject=subjectNode(itemId);const path:string[]=[];let cursor=node;while(cursor){path.unshift(cursor.canonical_text);cursor=cursor.parent_id?nodeById.get(cursor.parent_id):undefined;}return{id:itemId,label:node?.canonical_text??'Conteúdo não atribuído',path:path.join(' › '),subjectId:subject?.id??'unattributed',subjectName:subject?.canonical_text??'Conteúdo não atribuído',directToSubject:node?.kind==='SUBJECT',included:item?.included_in_plan===true,metrics:aggregateQuestionMetrics(rows as any)};});
  const counts:Record<string,number>={C:0,CC:0,L:0,I:0,A:0,CAL:0,EX:0,T:0}; batches.flatMap(b=>b.question_batch_error_counts??[]).forEach(e=>{if(e.error_code in counts)counts[e.error_code]+=Number(e.error_count);});
  const classified=Object.values(counts).reduce((a,b)=>a+b,0); const unclassified=Math.max(0,dashboard.questions.wrong-classified);
  const typedItems=items.map(mapItem); const typedNodes=nodes.map(mapNode);
  const planContext=typedItems.filter(i=>i.includedInPlan||grouped.has(i.id)||dashboard.subjectTimes.some(s=>s.id===subjectNode(i.id)?.id)).map(i=>{const n=nodeById.get(i.syllabusNodeId);const cycle=resolveEffectiveStudyCycle(i,typedItems,typedNodes);return{id:i.id,name:n?.canonical_text??'Conteúdo sem nome',included:i.includedInPlan,cycle:cycle.cycle??'Não informado',cycleSource:cycle.source,priority:String(i.topicPriority??'Não informado'),difficulty:String(i.difficulty??'Não informado'),volume:String(i.volume??'Não informado')};});
  let note:DiagnosticNote|null=null,notesAvailable=true;
  const noteResult=await client.from('diagnostic_notes').select('*').eq('study_plan_id',planId).eq('period_start',range.start).eq('period_end',range.end).eq('time_zone',DASHBOARD_TIME_ZONE).maybeSingle();
  if(noteResult.error&&isMissingOptionalSchema(noteResult.error)) notesAvailable=false; else if(noteResult.error) throw new RepositoryError('Não foi possível consultar as anotações. Verifique a conexão e tente novamente.'); else if(noteResult.data) note={id:noteResult.data.id,difficulties:noteResult.data.difficulties,adjustments:noteResult.data.adjustments,updatedAt:noteResult.data.updated_at};
  const subjects=dashboard.questionsBySubject.map(s=>({id:s.id,name:s.name,included:questionDetails.some(d=>d.subjectId===s.id&&d.included),studiedSeconds:dashboard.subjectTimes.find(t=>t.id===s.id)?.seconds??0,metrics:s.metrics}));
  dashboard.subjectTimes.filter(t=>t.id!=='essay'&&!subjects.some(s=>s.id===t.id)).forEach(t=>subjects.push({id:t.id,name:t.name,included:planContext.some(c=>c.included&&subjectNode(c.id)?.id===t.id),studiedSeconds:t.seconds,metrics:aggregateQuestionMetrics([])}));
  const limitations:string[]=[]; if(questionDetails.some(d=>d.directToSubject))limitations.push('Há baterias atribuídas somente à disciplina; elas não foram distribuídas artificialmente entre tópicos.');if(unclassified)limitations.push(`${unclassified} erro(s) não possuem classificação.`);if(essayPractices.some(e=>e.duration_seconds==null))limitations.push('Há práticas discursivas com duração desconhecida.');if(essayPractices.some(e=>e.score_value==null))limitations.push('Há práticas discursivas sem correção.');if(!notesAvailable)limitations.push('Anotações indisponíveis até a migration 00900 ser aplicada; rascunhos existem somente nesta sessão.');
  return {plan:{id:planId,name:plan.name},range,collectedAt:new Date().toISOString(),dashboard,questionDetails,errors:{counts,classified,unclassified},reviews,mockExams,essayPractices,pendingEssays,planContext,suggestion:chooseSuggestion({overdueReviews:dashboard.reviews.overdueNow,subjects}),note,notesAvailable,limitations};
}

export async function saveDiagnosticNote(input:{id:UUID;planId:UUID;range:DateRange;difficulties:string;adjustments:string;expectedUpdatedAt:string|null}){
  const {data,error}=await required().rpc('save_diagnostic_note',{p_id:input.id,p_study_plan_id:input.planId,p_period_start:input.range.start,p_period_end:input.range.end,p_time_zone:DASHBOARD_TIME_ZONE,p_difficulties:input.difficulties,p_adjustments:input.adjustments,p_expected_updated_at:input.expectedUpdatedAt});
  if(error){if(isMissingOptionalSchema(error))throw new RepositoryError('Anotações indisponíveis até a migration 00900 ser aplicada. O rascunho foi mantido nesta sessão.');if(error.code==='40001')throw new RepositoryError('Conflito: as anotações mudaram em outro cliente. Seu rascunho foi preservado; atualize e tente novamente.');throw new RepositoryError('Não foi possível salvar as anotações. Seu rascunho foi preservado; tente novamente.');}
  return {id:data.id as UUID,difficulties:data.difficulties,adjustments:data.adjustments,updatedAt:data.updated_at} satisfies DiagnosticNote;
}
async function allRows(table:string,apply:(q:any)=>any){const page=500;let from=0,out:Row[]=[];for(;;){let q=required().from(table).select('*');q=apply(q);const {data,error}=await q.range(from,from+page-1);if(error){if(table==='planned_essay_activities'&&isMissingOptionalSchema(error))return [];throw new RepositoryError('Não foi possível carregar todos os fatos do diagnóstico.');}out=out.concat(data??[]);if((data??[]).length<page)return out;from+=page;}}
function mapItem(r:Row):StudyPlanItem{return{id:r.id,studyPlanId:r.study_plan_id,officialNoticeId:r.official_notice_id,syllabusNodeId:r.syllabus_node_id,difficulty:r.difficulty,volume:r.volume,topicPriority:r.topic_priority,studyCycle:r.study_cycle,currentStudyState:r.current_study_state,declaredMasteryLevel:r.declared_mastery_level??null,includedInPlan:r.included_in_plan,provenance:{kind:r.provenance_kind,sourceEntityId:null,sourceField:null,methodologyVersion:null,recordedAt:r.provenance_recorded_at}};}
function mapNode(r:Row):SyllabusNode{return{id:r.id,officialNoticeId:r.official_notice_id,parentId:r.parent_id,stableKey:r.stable_key,kind:r.kind,originalReference:r.original_reference,rawSourceText:r.raw_source_text,canonicalText:r.canonical_text,position:r.position,depth:r.depth,orderPath:r.order_path,sourceStartLine:r.source_start_line,sourceEndLine:r.source_end_line,rawSourceTextHash:r.raw_source_text_hash,createdByImportId:r.created_by_import_id,lastSeenImportId:r.last_seen_import_id,provenance:{kind:'OFFICIAL_SOURCE',sourceEntityId:null,sourceField:null,methodologyVersion:null,recordedAt:''}};}
function required(){if(!supabase)throw new RepositoryError('Supabase não está configurado neste ambiente.');return supabase;}
