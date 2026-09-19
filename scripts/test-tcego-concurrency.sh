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
SQL
rpc="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_transverse_study_session('94000000-0000-4000-8000-000000000010','94000000-0000-4000-8000-000000000011','$PLAN','2026-09-25',3600,'TEST','concorrente',null);"
"${PSQL[@]}" -c "$rpc" & a=$!; "${PSQL[@]}" -c "$rpc" & b=$!; wait "$a"; wait "$b"
q="set role authenticated;set request.jwt.claim.sub='$USER';select public.save_question_batch_v2('94000000-0000-4000-8000-000000000020','$PLAN','$ITEM','2026-09-20','concorrente',20,15,4,1,20,0,'94000000-0000-4000-8000-000000000021','[]',null,'UNKNOWN');"
"${PSQL[@]}" -c "$q" & a=$!; "${PSQL[@]}" -c "$q" & b=$!; wait "$a"; wait "$b"
"${PSQL[@]}" <<SQL
set role authenticated;set request.jwt.claim.sub='$USER';
do \$\$ begin
 if (select count(*) from public.study_sessions where creation_operation_id='94000000-0000-4000-8000-000000000011')<>1 then raise exception 'sessão transversal concorrente duplicada'; end if;
 if (select count(*) from public.study_session_day_allocations where study_session_id='94000000-0000-4000-8000-000000000010')<>1 then raise exception 'alocação concorrente duplicada'; end if;
 if (select count(*) from public.question_batches where creation_operation_id='94000000-0000-4000-8000-000000000021')<>1 then raise exception 'bateria concorrente duplicada'; end if;
end \$\$;
update public.question_batches set source_kind='AI_GENERATED',origin_kind='AI_GENERATED' where creation_operation_id='94000000-0000-4000-8000-000000000021';
select public.save_question_batch_v2('94000000-0000-4000-8000-000000000020','$PLAN','$ITEM','2026-09-20','concorrente',20,15,4,1,20,0,'94000000-0000-4000-8000-000000000021','[]',null,'UNKNOWN');
do \$\$ begin if (select source_kind from public.question_batches where creation_operation_id='94000000-0000-4000-8000-000000000021')<>'AI_GENERATED' then raise exception 'retry reverteu origem';end if;end \$\$;
reset role;
delete from auth.users where id='$USER';
SQL
