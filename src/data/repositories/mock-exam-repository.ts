import type { ExamSection, MockExam, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

export type MockExamInput = { id: UUID; planId: UUID; examDate: string; mode: MockExam['mode']; title: string; sourceLabel: string; durationSeconds: number | null; p1: ExamSection; p2: ExamSection; p3: ExamSection; note: string; operationId: UUID; expectedUpdatedAt?: string | null; scoringPolicyCode?: 'CEBRASPE_RIGHT_MINUS_WRONG'|'FCC_CORRECT_COUNT'; examStructureCode?: 'TCDF_P1_P2_P3'|'TCEGO_GERAIS_ESPECIFICOS' };

export async function getMockExams(planId: UUID): Promise<MockExam[]> {
  const { data, error } = await client().from('mock_exams').select('*').eq('study_plan_id', planId).order('exam_date', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new RepositoryError('Não foi possível carregar os simulados.');
  return (data ?? []).map(mapMockExam);
}
export async function saveMockExam(input: MockExamInput) {
  const args: Record<string, unknown> = { p_id: input.id, p_study_plan_id: input.planId, p_exam_date: input.examDate, p_mode: input.mode, p_title: input.title, p_source_label: input.sourceLabel, p_duration_seconds: input.durationSeconds, p_note: input.note, p_creation_operation_id: input.operationId, p_expected_updated_at: input.expectedUpdatedAt ?? null };
  for (const [key, section] of Object.entries({ p1: input.p1, p2: input.p2, p3: input.p3 })) for (const field of ['total', 'correct', 'wrong', 'blank'] as const) args[`p_${key}_${field}`] = section[field];
  const rpc=input.examStructureCode==='TCEGO_GERAIS_ESPECIFICOS'?'save_mock_exam_v2':'save_mock_exam';if(rpc==='save_mock_exam_v2'){args.p_scoring_policy_code='FCC_CORRECT_COUNT';args.p_exam_structure_code='TCEGO_GERAIS_ESPECIFICOS'}
  const { data, error } = await client().rpc(rpc, args);
  if (error) throw new RepositoryError(error.message); return mapMockExam(data);
}
export async function voidMockExam(record: MockExam) { const { data, error } = await client().rpc('void_mock_exam', { p_id: record.id, p_expected_updated_at: record.updatedAt }); if (error) throw new RepositoryError(error.message); return mapMockExam(data); }
export function mockExamTotals(record: Pick<MockExam, 'p1' | 'p2' | 'p3'>) { const sections=[record.p1,record.p2,record.p3]; const total=sections.reduce((n,s)=>n+s.total,0); const correct=sections.reduce((n,s)=>n+s.correct,0); const wrong=sections.reduce((n,s)=>n+s.wrong,0); const blank=sections.reduce((n,s)=>n+s.blank,0); return { total,correct,wrong,blank,net:correct-wrong,grossPercent:total?correct/total*100:0,netPercent:total?(correct-wrong)/total*100:0 }; }
function client(){if(!supabase)throw new RepositoryError('Supabase não está configurado neste ambiente.');return supabase;}
function mapMockExam(row:Record<string,unknown>):MockExam { const section=(key:string):ExamSection=>({total:Number(row[`${key}_total`]),correct:Number(row[`${key}_correct`]),wrong:Number(row[`${key}_wrong`]),blank:Number(row[`${key}_blank`])}); return {id:row.id as UUID,studyPlanId:row.study_plan_id as UUID,examDate:row.exam_date as string,timeZone:row.time_zone as 'America/Fortaleza',mode:row.mode as MockExam['mode'],title:row.title as string|null,sourceLabel:row.source_label as string|null,durationSeconds:row.duration_seconds as number|null,p1:section('p1'),p2:section('p2'),p3:section('p3'),scoringPolicyCode:(row.scoring_policy_code as MockExam['scoringPolicyCode'])??'CEBRASPE_RIGHT_MINUS_WRONG',examStructureCode:(row.exam_structure_code as MockExam['examStructureCode'])??'TCDF_P1_P2_P3',note:row.note as string|null,status:row.status as MockExam['status'],creationOperationId:row.creation_operation_id as UUID,createdAt:row.created_at as string,updatedAt:row.updated_at as string,provenance:{kind:'USER_DECLARED',sourceEntityId:row.provenance_source_entity_id as UUID|null,sourceField:row.provenance_source_field as string,methodologyVersion:row.provenance_methodology_version as string,recordedAt:row.provenance_recorded_at as string}}; }
