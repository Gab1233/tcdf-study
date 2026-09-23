#!/usr/bin/env bash
set -euo pipefail
: "${LOCAL_DATABASE_URL:?Defina LOCAL_DATABASE_URL para o banco descartável}"
PSQL=(psql "$LOCAL_DATABASE_URL" -X -v ON_ERROR_STOP=1 -q)
USER=94000000-0000-4000-8000-000000000001
PLAN=94000000-0000-4000-8000-000000000002
ITEM=94000000-0000-4000-8000-000000000003
"${PSQL[@]}" <<SQL
insert into auth.users(id,aud,role,email,created_at,updated_at) values('$USER','authenticated','authenticated','tcego-concurrency@example.invalid',now(),now());
insert into public.study_plans(id,user_id,stable_key,official_notice_id,name,status) values('$PLAN','$USER','study-plan:official-notice:tcego:a01:edital-01-2026','8c1205da-226a-89f7-8fe2-a1028c849a64','Concorrência TCE-GO','ACTIVE');
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind,provenance_source_field)
select '$ITEM','$PLAN','8c1205da-226a-89f7-8fe2-a1028c849a64',id,'NOT_STARTED',true,'USER_STRATEGY','concurrency-fixture' from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:lingua-portuguesa';
select public.create_planned_transverse_block('94000000-0000-4000-8000-000000000030','94000000-0000-4000-8000-000000000030','$PLAN','2026-09-25',9900,'TEST');
select public.create_planned_transverse_block('94000000-0000-4000-8000-000000000050','94000000-0000-4000-8000-000000000050','$PLAN','2026-09-25',9900,'TEST');
select public.save_transverse_study_session('94000000-0000-4000-8000-000000000051','94000000-0000-4000-8000-000000000051','$PLAN','2026-09-25',1800,'TEST','prévia','94000000-0000-4000-8000-000000000050');
select public.create_planned_transverse_block('94000000-0000-4000-8000-000000000060','94000000-0000-4000-8000-000000000060','$PLAN','2026-09-25',9900,'TEST');
select public.save_transverse_study_session('94000000-0000-4000-8000-000000000061','94000000-0000-4000-8000-000000000061','$PLAN','2026-09-25',3600,'TEST','primeira','94000000-0000-4000-8000-000000000060');
select public.save_transverse_study_session('94000000-0000-4000-8000-000000000062','94000000-0000-4000-8000-000000000062','$PLAN','2026-09-25',6300,'TEST','segunda','94000000-0000-4000-8000-000000000060');
SQL
rpc="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_transverse_study_session('94000000-0000-4000-8000-000000000010','94000000-0000-4000-8000-000000000011','$PLAN','2026-09-25',3600,'TEST','concorrente',null);"
"${PSQL[@]}" -c "$rpc" & a=$!; "${PSQL[@]}" -c "$rpc" & b=$!; wait "$a"; wait "$b"
partial_a="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_transverse_study_session('94000000-0000-4000-8000-000000000031','94000000-0000-4000-8000-000000000031','$PLAN','2026-09-25',3600,'TEST','60 min','94000000-0000-4000-8000-000000000030');"
partial_b="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_transverse_study_session('94000000-0000-4000-8000-000000000032','94000000-0000-4000-8000-000000000032','$PLAN','2026-09-25',6300,'TEST','105 min','94000000-0000-4000-8000-000000000030');"
"${PSQL[@]}" -c "$partial_a" & a=$!; "${PSQL[@]}" -c "$partial_b" & b=$!; wait "$a"; wait "$b"
insert_during_delete="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_transverse_study_session('94000000-0000-4000-8000-000000000052','94000000-0000-4000-8000-000000000052','$PLAN','2026-09-25',4500,'TEST','concorrente à exclusão','94000000-0000-4000-8000-000000000050');"
delete_during_insert="set role authenticated;set request.jwt.claim.sub='$USER';select public.delete_manual_study_session('94000000-0000-4000-8000-000000000051');"
"${PSQL[@]}" -c "$insert_during_delete" & a=$!; "${PSQL[@]}" -c "$delete_during_insert" & b=$!; wait "$a"; wait "$b"
delete_a="set role authenticated;set request.jwt.claim.sub='$USER';select public.delete_manual_study_session('94000000-0000-4000-8000-000000000061');"
delete_b="set role authenticated;set request.jwt.claim.sub='$USER';select public.delete_manual_study_session('94000000-0000-4000-8000-000000000062');"
"${PSQL[@]}" -c "$delete_a" & a=$!; "${PSQL[@]}" -c "$delete_b" & b=$!; wait "$a"; wait "$b"
q="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_question_batch_v2('94000000-0000-4000-8000-000000000020','$PLAN','$ITEM','2026-09-20','concorrente',20,15,4,1,20,0,'94000000-0000-4000-8000-000000000021','[]',null,'UNKNOWN');"
"${PSQL[@]}" -c "$q" & a=$!; "${PSQL[@]}" -c "$q" & b=$!; wait "$a"; wait "$b"
mock="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_mock_exam_v2('94000000-0000-4000-8000-000000000040','$PLAN','2026-09-25','FULL','Título livre','Referência',9900,25,21,3,1,45,35,8,2,0,0,0,0,'nota','94000000-0000-4000-8000-000000000041',null,'FCC_CORRECT_COUNT','TCEGO_GERAIS_ESPECIFICOS','DIRECTED_UNTIL_2026_09_24');"
"${PSQL[@]}" -c "$mock" & a=$!; "${PSQL[@]}" -c "$mock" & b=$!; wait "$a"; wait "$b"
"${PSQL[@]}" <<SQL
set role authenticated;set request.jwt.claim.sub='$USER';
do \$\$ begin
 if (select count(*) from public.study_sessions where creation_operation_id='94000000-0000-4000-8000-000000000011')<>1 then raise exception 'sessão transversal concorrente duplicada'; end if;
 if (select count(*) from public.study_session_day_allocations where study_session_id='94000000-0000-4000-8000-000000000010')<>1 then raise exception 'alocação concorrente duplicada'; end if;
 if (select count(*) from public.question_batches where creation_operation_id='94000000-0000-4000-8000-000000000021')<>1 then raise exception 'bateria concorrente duplicada'; end if;
 if (select count(*) from public.mock_exams where creation_operation_id='94000000-0000-4000-8000-000000000041')<>1 then raise exception 'simulado concorrente duplicado'; end if;
 if (select count(*) from public.study_sessions where planned_study_block_id='94000000-0000-4000-8000-000000000030')<>2 then raise exception 'operações distintas no bloco não foram preservadas'; end if;
 if (select coalesce(sum(actual_duration_seconds),0) from public.study_sessions where planned_study_block_id='94000000-0000-4000-8000-000000000030')<>9900 then raise exception 'total concorrente do bloco incorreto'; end if;
 if (select status from public.planned_study_blocks where id='94000000-0000-4000-8000-000000000030')<>'COMPLETED' then raise exception 'status concorrente não concluído'; end if;
 if (select coalesce(sum(actual_duration_seconds),0) from public.study_sessions where planned_study_block_id='94000000-0000-4000-8000-000000000050')<>4500 or (select status from public.planned_study_blocks where id='94000000-0000-4000-8000-000000000050')<>'PARTIALLY_COMPLETED' then raise exception 'inserção/exclusão concorrente deixou estado incoerente';end if;
 if exists(select 1 from public.study_sessions where planned_study_block_id='94000000-0000-4000-8000-000000000060') or (select status from public.planned_study_blocks where id='94000000-0000-4000-8000-000000000060')<>'PLANNED' then raise exception 'duas exclusões concorrentes deixaram estado incoerente';end if;
end \$\$;
select public.delete_manual_study_session('94000000-0000-4000-8000-000000000032');
do \$\$ begin if (select status from public.planned_study_blocks where id='94000000-0000-4000-8000-000000000030')<>'PARTIALLY_COMPLETED' then raise exception 'exclusão concorrente não recalculou';end if;end \$\$;
update public.planned_study_blocks set status='CANCELLED' where id='94000000-0000-4000-8000-000000000030';
do \$\$ begin begin perform public.save_transverse_study_session('94000000-0000-4000-8000-000000000033','94000000-0000-4000-8000-000000000033','$PLAN','2026-09-25',60,'TEST','inválido','94000000-0000-4000-8000-000000000030');raise exception 'bloco cancelado aceitou nova realização';exception when check_violation then null;end;end \$\$;
update public.mock_exams set scope_code='WIDE_WITH_GAPS' where creation_operation_id='94000000-0000-4000-8000-000000000041';
select public.save_mock_exam_v2('94000000-0000-4000-8000-000000000040','$PLAN','2026-09-25','FULL','Título livre','Referência',9900,25,21,3,1,45,35,8,2,0,0,0,0,'nota','94000000-0000-4000-8000-000000000041',null,'FCC_CORRECT_COUNT','TCEGO_GERAIS_ESPECIFICOS','DIRECTED_UNTIL_2026_09_24');
do \$\$ begin if (select scope_code from public.mock_exams where creation_operation_id='94000000-0000-4000-8000-000000000041')<>'WIDE_WITH_GAPS' then raise exception 'retry reverteu escopo do simulado';end if;end \$\$;
update public.question_batches set source_kind='AI_GENERATED',origin_kind='AI_GENERATED' where creation_operation_id='94000000-0000-4000-8000-000000000021';
select public.save_question_batch_v2('94000000-0000-4000-8000-000000000020','$PLAN','$ITEM','2026-09-20','concorrente',20,15,4,1,20,0,'94000000-0000-4000-8000-000000000021','[]',null,'UNKNOWN');
do \$\$ begin if (select source_kind from public.question_batches where creation_operation_id='94000000-0000-4000-8000-000000000021')<>'AI_GENERATED' then raise exception 'retry reverteu origem';end if;end \$\$;
reset role;
delete from auth.users where id='$USER';
SQL
