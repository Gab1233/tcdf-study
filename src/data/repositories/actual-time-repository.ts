import type { UUID } from '@/domain/models';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';
import { readAllPages } from './pagination';

type Row=Record<string,any>;
/** Common read contract used by Metas; mirrors Dashboard's civil allocation and essay deduplication rules. */
export async function getActualDurationSeconds(planId:UUID,start:string,end:string){
  const client=supabase;if(!client)throw new RepositoryError('Supabase não está configurado neste ambiente.');
  let common:Row[];
  try{common=await readAllPages<Row>((from,to)=>client.from('study_session_day_allocations').select('study_session_id,study_date,actual_duration_seconds,study_sessions!inner(study_plan_id)').eq('study_sessions.study_plan_id',planId).gte('study_date',start).lte('study_date',end).order('study_date').order('study_session_id').range(from,to));}catch{throw new RepositoryError('Não foi possível carregar o tempo realizado.');}
  let activities:Row[];
  try{activities=await readAllPages<Row>((from,to)=>client.from('planned_essay_activities').select('id,practice_id').eq('study_plan_id',planId).order('id').range(from,to));}catch(error){if(isMissingOptionalSchema(error as any))return sum(common,'actual_duration_seconds');throw new RepositoryError('Não foi possível carregar o tempo discursivo.');}
  try{
    const [allocations,practices]=await Promise.all([
      readAllPages<Row>((from,to)=>client.from('planned_essay_day_allocations').select('activity_id,actual_duration_seconds,study_date,planned_essay_activities!inner(study_plan_id)').eq('planned_essay_activities.study_plan_id',planId).gte('study_date',start).lte('study_date',end).order('study_date').order('activity_id').range(from,to)),
      readAllPages<Row>((from,to)=>client.from('essay_practices').select('id,creation_operation_id,duration_seconds,practice_date').eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',start).lte('practice_date',end).order('practice_date').order('id').range(from,to)),
    ]);
    const linked=new Set(activities.map(r=>r.practice_id));const operations=new Set(activities.map(r=>r.id));
    const manual=practices.filter(r=>r.duration_seconds!=null&&!linked.has(r.id)&&!operations.has(r.creation_operation_id));
    return sum(common,'actual_duration_seconds')+sum(allocations,'actual_duration_seconds')+sum(manual,'duration_seconds');
  }catch{throw new RepositoryError('Não foi possível integrar o tempo discursivo.');}
}
function sum(rows:Row[],key:string){return rows.reduce((total,row)=>total+Number(row[key]),0);}
