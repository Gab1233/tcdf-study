import type { UUID } from '@/domain/models';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';

type Row=Record<string,any>;
/** Common read contract used by Metas; mirrors Dashboard's civil allocation and essay deduplication rules. */
export async function getActualDurationSeconds(planId:UUID,start:string,end:string){
  if(!supabase)throw new RepositoryError('Supabase não está configurado neste ambiente.');
  const common=await supabase.from('study_session_day_allocations').select('actual_duration_seconds,study_sessions!inner(study_plan_id)').eq('study_sessions.study_plan_id',planId).gte('study_date',start).lte('study_date',end);
  if(common.error)throw new RepositoryError('Não foi possível carregar o tempo realizado.');
  const activities=await supabase.from('planned_essay_activities').select('id,practice_id').eq('study_plan_id',planId);
  if(activities.error&&isMissingOptionalSchema(activities.error))return sum(common.data as Row[],'actual_duration_seconds');
  if(activities.error)throw new RepositoryError('Não foi possível carregar o tempo discursivo.');
  const [allocations,practices]=await Promise.all([
    supabase.from('planned_essay_day_allocations').select('actual_duration_seconds,study_date,planned_essay_activities!inner(study_plan_id)').eq('planned_essay_activities.study_plan_id',planId).gte('study_date',start).lte('study_date',end),
    supabase.from('essay_practices').select('id,creation_operation_id,duration_seconds,practice_date').eq('study_plan_id',planId).eq('status','ACTIVE').gte('practice_date',start).lte('practice_date',end),
  ]);
  if(allocations.error||practices.error)throw new RepositoryError('Não foi possível integrar o tempo discursivo.');
  const linked=new Set((activities.data as Row[]).map(r=>r.practice_id));const operations=new Set((activities.data as Row[]).map(r=>r.id));
  const manual=(practices.data as Row[]).filter(r=>r.duration_seconds!=null&&!linked.has(r.id)&&!operations.has(r.creation_operation_id));
  return sum(common.data as Row[],'actual_duration_seconds')+sum(allocations.data as Row[],'actual_duration_seconds')+sum(manual,'duration_seconds');
}
function sum(rows:Row[],key:string){return rows.reduce((total,row)=>total+Number(row[key]),0);}
