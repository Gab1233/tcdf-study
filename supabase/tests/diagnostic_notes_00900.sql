begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values
 ('92000000-0000-4000-8000-000000000001','authenticated','authenticated','notes-owner@example.invalid',now(),now()),
 ('92000000-0000-4000-8000-000000000002','authenticated','authenticated','notes-other@example.invalid',now(),now());
insert into public.study_plans(id,user_id,stable_key,official_notice_id,name,status)
 select '92000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000001','diagnostic-notes-ci',id,'Notas CI','ACTIVE' from public.official_notices limit 1;
set local role authenticated; set local request.jwt.claim.sub='92000000-0000-4000-8000-000000000001';
-- Creation and lost-response retry use the same logical operation.
select public.save_diagnostic_note('92000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','dificuldade','ajuste','92000000-0000-4000-8000-000000000010',null);
select public.save_diagnostic_note('92000000-0000-4000-8000-000000000099','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','dificuldade','ajuste','92000000-0000-4000-8000-000000000010',null);
do $$ declare stamp timestamptz; begin
 select updated_at into stamp from public.diagnostic_notes where id='92000000-0000-4000-8000-000000000004';
 perform public.save_diagnostic_note('92000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','nova','novo','92000000-0000-4000-8000-000000000011',stamp);
 -- Replay of the update succeeds.
 perform public.save_diagnostic_note('92000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','nova','novo','92000000-0000-4000-8000-000000000011',stamp);
 -- A distinct operation based on the stale revision remains a real conflict.
 begin perform public.save_diagnostic_note('92000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','conflito','conflito','92000000-0000-4000-8000-000000000012',stamp); raise exception 'conflito não detectado'; exception when sqlstate '40001' then null; end;
 -- A late old replay must not restore old content.
 perform public.save_diagnostic_note('92000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003','2026-09-07','2026-09-13','America/Fortaleza','dificuldade','ajuste','92000000-0000-4000-8000-000000000010',null);
 if (select difficulties from public.diagnostic_notes where id='92000000-0000-4000-8000-000000000004') <> 'nova' then raise exception 'replay tardio sobrescreveu edição posterior'; end if;
end $$;
-- Exact intervals remain isolated.
select public.save_diagnostic_note('92000000-0000-4000-8000-000000000005','92000000-0000-4000-8000-000000000003','2026-09-14','2026-09-20','America/Fortaleza','outra semana','','92000000-0000-4000-8000-000000000013',null);
do $$ begin if (select count(*) from public.diagnostic_notes) <> 2 then raise exception 'intervalos não ficaram isolados'; end if; end $$;
set local request.jwt.claim.sub='92000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select 1 from public.diagnostic_notes) or exists(select 1 from public.diagnostic_note_operations) then raise exception 'RLS permitiu leitura de outra conta'; end if;
 begin perform public.save_diagnostic_note('92000000-0000-4000-8000-000000000006','92000000-0000-4000-8000-000000000003','2026-09-21','2026-09-27','America/Fortaleza','','','92000000-0000-4000-8000-000000000014',null); raise exception 'RLS permitiu escrita de outra conta'; exception when insufficient_privilege then null; end;
end $$;
rollback;
