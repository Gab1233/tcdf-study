begin;
do $$ begin
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and kind='SECTION')<>2 then raise exception 'grupos TCE-GO inválidos';end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and kind='SUBJECT')<>14 then raise exception 'disciplinas TCE-GO inválidas';end if;
 if exists(select 1 from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and raw_source_text ~* 'Engenharia de Software|cargo B02') then raise exception 'conteúdo B02 importado';end if;
end $$;
insert into auth.users(id,aud,role,email,created_at,updated_at) values('93000000-0000-4000-8000-000000000001','authenticated','authenticated','tcego-ci@example.invalid',now(),now());
insert into public.study_plans(id,user_id,stable_key,official_notice_id,name,status) values('93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000001','study-plan:official-notice:tcego:a01:edital-01-2026','8c1205da-226a-89f7-8fe2-a1028c849a64','TCE-GO CI','ACTIVE');
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,difficulty,volume,current_study_state,included_in_plan,provenance_kind,provenance_source_field)
select '93000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000002','8c1205da-226a-89f7-8fe2-a1028c849a64',id,3.5,4.5,'NOT_STARTED',true,'USER_STRATEGY','tcego-ci-fixture' from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:lingua-portuguesa';
set local role authenticated;set local request.jwt.claim.sub='93000000-0000-4000-8000-000000000001';
select public.save_question_batch_v2('93000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003','2026-09-19','Referência',20,15,4,1,20,0,'93000000-0000-4000-8000-000000000005','[]',null,'REFERENCE_MATERIAL');
update public.question_batches set source_kind='AI_GENERATED',origin_kind='AI_GENERATED' where id='93000000-0000-4000-8000-000000000004';
-- Repetição de uma criação cuja resposta se perdeu não pode desfazer edição posterior.
select public.save_question_batch_v2('93000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003','2026-09-19','Referência',20,15,4,1,20,0,'93000000-0000-4000-8000-000000000005','[]',null,'UNKNOWN');
select public.save_transverse_study_session('93000000-0000-4000-8000-000000000006','93000000-0000-4000-8000-000000000006','93000000-0000-4000-8000-000000000002','2026-09-25',9900,'TEST','T1',null);
select public.save_transverse_study_session('93000000-0000-4000-8000-000000000099','93000000-0000-4000-8000-000000000006','93000000-0000-4000-8000-000000000002','2026-09-25',9900,'TEST','retry após resposta perdida',null);
select public.save_mock_exam_v2('93000000-0000-4000-8000-000000000007','93000000-0000-4000-8000-000000000002','2026-09-25','FULL','T1','Referência',9900,25,21,3,1,45,35,8,2,0,0,0,0,'dirigido','93000000-0000-4000-8000-000000000008',null,'FCC_CORRECT_COUNT','TCEGO_GERAIS_ESPECIFICOS','DIRECTED_UNTIL_2026_09_24');
update public.mock_exams set scope_code='WIDE_WITH_GAPS' where id='93000000-0000-4000-8000-000000000007';
-- Retry da criação não pode desfazer a edição posterior do escopo.
select public.save_mock_exam_v2('93000000-0000-4000-8000-000000000007','93000000-0000-4000-8000-000000000002','2026-09-25','FULL','T1','Referência',9900,25,21,3,1,45,35,8,2,0,0,0,0,'dirigido','93000000-0000-4000-8000-000000000008',null,'FCC_CORRECT_COUNT','TCEGO_GERAIS_ESPECIFICOS','DIRECTED_UNTIL_2026_09_24');
select public.create_planned_transverse_block('93000000-0000-4000-8000-000000000010','93000000-0000-4000-8000-000000000010','93000000-0000-4000-8000-000000000002','2026-09-25',9900,'TEST');
select public.create_planned_study_block('93000000-0000-4000-8000-000000000020','93000000-0000-4000-8000-000000000020','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003','2026-09-25',9900,null);
do $$ begin
 begin
  perform public.save_transverse_study_session('93000000-0000-4000-8000-000000000021','93000000-0000-4000-8000-000000000021','93000000-0000-4000-8000-000000000002','2026-09-25',3600,'TEST','não deve salvar','93000000-0000-4000-8000-000000000020');
  raise exception 'bloco comum aceitou realização transversal';
 exception when check_violation then null; end;
 if exists(select 1 from public.study_sessions where id='93000000-0000-4000-8000-000000000021') then raise exception 'sessão inválida foi criada';end if;
 if exists(select 1 from public.study_session_day_allocations where study_session_id='93000000-0000-4000-8000-000000000021') then raise exception 'alocação inválida foi criada';end if;
end $$;
select public.save_transverse_study_session('93000000-0000-4000-8000-000000000011','93000000-0000-4000-8000-000000000011','93000000-0000-4000-8000-000000000002','2026-09-25',3600,'TEST','parcial','93000000-0000-4000-8000-000000000010');
do $$ begin if (select status from public.planned_study_blocks where id='93000000-0000-4000-8000-000000000010')<>'PARTIALLY_COMPLETED' then raise exception 'bloco transversal não ficou parcial';end if;end $$;
select public.save_transverse_study_session('93000000-0000-4000-8000-000000000012','93000000-0000-4000-8000-000000000012','93000000-0000-4000-8000-000000000002','2026-09-25',6300,'TEST','conclusão','93000000-0000-4000-8000-000000000010');
do $$ begin if (select status from public.planned_study_blocks where id='93000000-0000-4000-8000-000000000010')<>'COMPLETED' then raise exception 'bloco transversal não foi concluído';end if;end $$;
select public.delete_manual_study_session('93000000-0000-4000-8000-000000000012');
do $$ begin if (select status from public.planned_study_blocks where id='93000000-0000-4000-8000-000000000010')<>'PARTIALLY_COMPLETED' then raise exception 'exclusão não recalculou bloco transversal';end if;end $$;
do $$ begin
 if (select scoring_policy_code from public.question_batches where id='93000000-0000-4000-8000-000000000004')<>'FCC_CORRECT_COUNT' then raise exception 'política FCC ausente';end if;
 if (select source_kind from public.question_batches where id='93000000-0000-4000-8000-000000000004')<>'AI_GENERATED' then raise exception 'retry sobrescreveu origem editada';end if;
 if (select count(*) from public.study_sessions where creation_operation_id='93000000-0000-4000-8000-000000000006')<>1 then raise exception 'retry transversal duplicou sessão';end if;
 if (select count(*) from public.study_session_day_allocations where study_session_id='93000000-0000-4000-8000-000000000006')<>1 then raise exception 'retry transversal duplicou tempo';end if;
 if exists(select 1 from public.study_session_items where study_session_id='93000000-0000-4000-8000-000000000006') then raise exception 'atividade transversal recebeu item artificial';end if;
 if (select exam_structure_code from public.mock_exams where id='93000000-0000-4000-8000-000000000007')<>'TCEGO_GERAIS_ESPECIFICOS' then raise exception 'estrutura TCE-GO ausente';end if;
 if (select scope_code from public.mock_exams where id='93000000-0000-4000-8000-000000000007')<>'WIDE_WITH_GAPS' then raise exception 'retry sobrescreveu escopo editado';end if;
end $$;
rollback;
