-- Registro manual de atividades transversais sem disciplina artificial.
create or replace function public.save_transverse_study_session(
  p_session_id uuid, p_operation_id uuid, p_study_plan_id uuid, p_study_date date,
  p_actual_duration_seconds integer, p_category text, p_note text default null, p_planned_study_block_id uuid default null
) returns public.study_sessions language plpgsql security invoker set search_path='' as $$
declare result public.study_sessions; linked_block public.planned_study_blocks;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_study_plan_id::text||':'||p_operation_id::text,0));
  select * into result from public.study_sessions where study_plan_id=p_study_plan_id and creation_operation_id=p_operation_id;
  if found then return result; end if;
  if p_actual_duration_seconds not between 60 and 86400 then raise exception 'Duração transversal inválida.' using errcode='22023'; end if;
  if p_category not in ('TEST','CORRECTION','CLOSING','REPORT') then raise exception 'Categoria transversal inválida.' using errcode='22023'; end if;
  if p_planned_study_block_id is not null then
    select * into linked_block from public.planned_study_blocks where id=p_planned_study_block_id for update;
    if not found or linked_block.study_plan_id<>p_study_plan_id or linked_block.planned_study_date<>p_study_date or linked_block.transverse_category is null or linked_block.transverse_category is distinct from p_category or linked_block.status in ('CANCELLED','RESCHEDULED') then raise exception 'Bloco transversal indisponível ou incompatível.' using errcode='23514'; end if;
  end if;
  insert into public.study_sessions(id,study_plan_id,planned_study_block_id,creation_operation_id,activity_kind,study_date,actual_duration_seconds,note,transverse_category,provenance_kind,provenance_source_field,provenance_methodology_version)
  values(p_session_id,p_study_plan_id,p_planned_study_block_id,p_operation_id,'MIXED',p_study_date,p_actual_duration_seconds,nullif(btrim(p_note),''),p_category,'OBSERVED_ACTIVITY','manual_transverse_activity','tcego-transverse-v2') returning * into result;
  insert into public.study_session_day_allocations(study_session_id,study_date,actual_duration_seconds) values(result.id,p_study_date,p_actual_duration_seconds);
  return result;
exception when unique_violation then
  select * into result from public.study_sessions where study_plan_id=p_study_plan_id and creation_operation_id=p_operation_id;
  if found then return result; end if;
  raise;
end $$;
grant execute on function public.save_transverse_study_session(uuid,uuid,uuid,date,integer,text,text,uuid) to authenticated;

-- Substitui a função legada sem alterar migrations aplicadas: exclusões vinculadas
-- usam o mesmo lock de linha das inserções para manter o status do bloco coerente.
create or replace function public.delete_manual_study_session(p_session_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare block_id uuid; deleted_count integer; block_record public.planned_study_blocks;
begin
  select planned_study_block_id into block_id from public.study_sessions where id=p_session_id;
  if not found then return false; end if;
  if block_id is not null then
    select * into block_record from public.planned_study_blocks where id=block_id for update;
  end if;
  delete from public.study_sessions where id=p_session_id;
  get diagnostics deleted_count=row_count;
  if deleted_count<>1 then return false; end if;
  if block_id is not null and block_record.provenance_source_field='manual_session_form' and not exists(select 1 from public.study_sessions where planned_study_block_id=block_id) then
    delete from public.planned_study_blocks where id=block_id;
  end if;
  return true;
end $$;
revoke all on function public.delete_manual_study_session(uuid) from public;
grant execute on function public.delete_manual_study_session(uuid) to authenticated;

create or replace function public.create_planned_transverse_block(p_block_id uuid,p_operation_id uuid,p_study_plan_id uuid,p_study_date date,p_duration_seconds integer,p_category text)
returns public.planned_study_blocks language plpgsql security invoker set search_path='' as $$
declare result public.planned_study_blocks;
begin
 if p_category not in ('TEST','CORRECTION','CLOSING','REPORT') then raise exception 'Categoria transversal inválida.' using errcode='22023';end if;
 select * into result from public.planned_study_blocks where study_plan_id=p_study_plan_id and creation_operation_id=p_operation_id;
 if found then return result;end if;
 insert into public.planned_study_blocks(id,study_plan_id,planned_study_date,planned_duration_seconds,status,creation_operation_id,transverse_category,provenance_kind,provenance_source_field,provenance_methodology_version)
 values(p_block_id,p_study_plan_id,p_study_date,p_duration_seconds,'PLANNED',p_operation_id,p_category,'USER_STRATEGY','explicit_transverse_planning','tcego-phase-v1') returning * into result;
 return result;
exception when unique_violation then
 select * into result from public.planned_study_blocks where study_plan_id=p_study_plan_id and creation_operation_id=p_operation_id;if found then return result;end if;raise;
end $$;
grant execute on function public.create_planned_transverse_block(uuid,uuid,uuid,date,integer,text) to authenticated;

-- Nova assinatura; a RPC antiga permanece intacta para APKs instalados.
create or replace function public.save_question_batch_v2(
  p_id uuid,p_study_plan_id uuid,p_study_plan_item_id uuid,p_study_date date,p_source_label text,
  p_total_count integer,p_correct_count integer,p_wrong_count integer,p_blank_count integer,
  p_first_seen_count integer,p_repeated_count integer,p_creation_operation_id uuid,p_error_counts jsonb,
  p_expected_updated_at timestamptz,p_source_kind text
) returns public.question_batches language plpgsql security invoker set search_path='' as $$
declare result public.question_batches;
begin
  if p_source_kind not in ('REFERENCE_MATERIAL','AI_GENERATED','UNKNOWN') then raise exception 'Origem inválida.' using errcode='22023'; end if;
  if p_expected_updated_at is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_study_plan_id::text||':'||p_creation_operation_id::text,0));
    select * into result from public.question_batches where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id;
    if found then return result;end if;
  end if;
  select * into result from public.save_question_batch(p_id,p_study_plan_id,p_study_plan_item_id,p_study_date,p_source_label,p_total_count,p_correct_count,p_wrong_count,p_blank_count,p_first_seen_count,p_repeated_count,p_creation_operation_id,p_error_counts,p_expected_updated_at);
  update public.question_batches set source_kind=p_source_kind,origin_kind=case when p_source_kind='AI_GENERATED' then 'AI_GENERATED' else 'PRACTICE' end where id=result.id returning * into result;
  return result;
end $$;
grant execute on function public.save_question_batch_v2(uuid,uuid,uuid,date,text,integer,integer,integer,integer,integer,integer,uuid,jsonb,timestamptz,text) to authenticated;

create or replace function public.save_mock_exam_v2(p_id uuid,p_study_plan_id uuid,p_exam_date date,p_mode text,p_title text,p_source_label text,p_duration_seconds integer,p_p1_total integer,p_p1_correct integer,p_p1_wrong integer,p_p1_blank integer,p_p2_total integer,p_p2_correct integer,p_p2_wrong integer,p_p2_blank integer,p_p3_total integer,p_p3_correct integer,p_p3_wrong integer,p_p3_blank integer,p_note text,p_creation_operation_id uuid,p_expected_updated_at timestamptz,p_scoring_policy_code text,p_exam_structure_code text,p_scope_code text)
returns public.mock_exams language plpgsql security invoker set search_path='' as $$
declare result public.mock_exams;
begin
  if p_scoring_policy_code<>'FCC_CORRECT_COUNT' or p_exam_structure_code<>'TCEGO_GERAIS_ESPECIFICOS' then raise exception 'Estrutura TCE-GO inválida.' using errcode='22023';end if;
  if p_scope_code not in ('DIRECTED_UNTIL_2026_09_24','WIDE_WITH_GAPS','CUSTOM') then raise exception 'Escopo do simulado inválido.' using errcode='22023';end if;
  if p_expected_updated_at is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_study_plan_id::text||':'||p_creation_operation_id::text,0));
    select * into result from public.mock_exams where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id;
    if found then return result; end if;
  end if;
  select * into result from public.save_mock_exam(p_id,p_study_plan_id,p_exam_date,p_mode,p_title,p_source_label,p_duration_seconds,p_p1_total,p_p1_correct,p_p1_wrong,p_p1_blank,p_p2_total,p_p2_correct,p_p2_wrong,p_p2_blank,p_p3_total,p_p3_correct,p_p3_wrong,p_p3_blank,p_note,p_creation_operation_id,p_expected_updated_at);
  update public.mock_exams set scoring_policy_code=p_scoring_policy_code,exam_structure_code=p_exam_structure_code,scope_code=p_scope_code where id=result.id returning * into result;
  return result;
end $$;
grant execute on function public.save_mock_exam_v2(uuid,uuid,date,text,text,text,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,text,uuid,timestamptz,text,text,text) to authenticated;
