-- Execute after all migrations against an isolated local database. Everything is rolled back.
begin;

create temporary table essay_timer_test_context(plan_id uuid not null) on commit drop;
insert into essay_timer_test_context values (:'plan_id'::uuid);
do $$ begin
  if not exists (
    select 1 from public.study_plans p
    join essay_timer_test_context context on context.plan_id=p.id
  ) then
    raise exception 'TEST_STUDY_PLAN_ID não identifica um plano no banco local.' using errcode='P0002';
  end if;
end $$;

-- Same-day 60 seconds and idempotent finalization.
select public.start_essay_timer('80000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000011', :'plan_id', 'DISCURSIVE_QUESTION', null, null);
select public.operate_essay_timer('80000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000012', 'PAUSE');
update public.planned_essay_timer_segments set started_at_utc='2026-09-12 12:00:00+00', ended_at_utc='2026-09-12 12:01:00+00' where activity_id='80000000-0000-4000-8000-000000000001';
select public.operate_essay_timer('80000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000013', 'FINALIZE');
select public.operate_essay_timer('80000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000013', 'FINALIZE');
do $$ begin
  if (select observed_duration_seconds from public.planned_essay_activities where id='80000000-0000-4000-8000-000000000001') <> 60
     or (select count(*) from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000001') <> 1 then raise exception 'finalização de 60s/idempotência falhou'; end if;
end $$;

-- Atomic creation/link and retry: the same activity must keep exactly one practice.
select public.save_linked_essay_practice('80000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001',:'plan_id',null,'2026-09-12','DISCURSIVE_QUESTION','Prática atômica A','','',60,null,null,null,'','');
select public.save_linked_essay_practice('80000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000099',:'plan_id',null,'2026-09-12','DISCURSIVE_QUESTION','Retry A','','',60,null,null,null,'','');
do $$ begin
  if (select practice_id from public.planned_essay_activities where id='80000000-0000-4000-8000-000000000001') <> '81000000-0000-4000-8000-000000000001'
     or (select count(*) from public.essay_practices where creation_operation_id='80000000-0000-4000-8000-000000000001') <> 1 then raise exception 'criação/vínculo/retry atômico falhou'; end if;
end $$;

-- Fortaleza midnight is 03:00 UTC: preserve and split all 60 seconds.
select public.start_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000021', :'plan_id', 'TECHNICAL_INFORMATION', null, null);
select public.operate_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000022', 'PAUSE');
update public.planned_essay_timer_segments set started_at_utc='2026-09-13 02:59:30+00', ended_at_utc='2026-09-13 03:00:30+00' where activity_id='80000000-0000-4000-8000-000000000002';
select public.operate_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000023', 'FINALIZE');
do $$ begin
  if (select coalesce(sum(actual_duration_seconds),0) from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002') <> 60
     or (select count(*) from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002') <> 2
     or (select actual_duration_seconds from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002' and study_date='2026-09-12') <> 30
     or (select actual_duration_seconds from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002' and study_date='2026-09-13') <> 30 then raise exception 'divisão civil falhou'; end if;
end $$;

-- Force a failure after save_essay_practice; statement atomicity must roll the insert back.
create function public.test_reject_essay_link_00800() returns trigger language plpgsql as $$ begin
  if new.id='80000000-0000-4000-8000-000000000002' and old.practice_id is null and new.practice_id is not null then raise exception 'falha de vínculo injetada' using errcode='40002'; end if;
  return new;
end $$;
create trigger test_reject_essay_link_00800 before update on public.planned_essay_activities for each row execute function public.test_reject_essay_link_00800();
do $$ begin
  begin perform public.save_linked_essay_practice('80000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002',(select plan_id from essay_timer_test_context),null,'2026-09-13','TECHNICAL_INFORMATION','Prática atômica B','','',60,null,null,null,'',''); raise exception 'falha injetada não ocorreu';
  exception when sqlstate '40002' then null; end;
end $$;
do $$ begin
  if exists(select 1 from public.essay_practices where creation_operation_id='80000000-0000-4000-8000-000000000002') then raise exception 'criação não foi revertida com vínculo'; end if;
end $$;
drop trigger test_reject_essay_link_00800 on public.planned_essay_activities;
drop function public.test_reject_essay_link_00800();
select public.save_linked_essay_practice('80000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002',:'plan_id',null,'2026-09-13','TECHNICAL_INFORMATION','Prática atômica B','','',60,null,null,null,'','');
do $$ begin
  if (select count(*) from public.essay_practices where creation_operation_id in ('80000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002')) <> 2 then raise exception 'nova prática independente não foi criada'; end if;
end $$;

-- More than 24h can always be cancelled and releases the plan for another timer.
select public.start_essay_timer('80000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000031', :'plan_id', 'DISCURSIVE_QUESTION', null, null);
select public.operate_essay_timer('80000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000032', 'PAUSE');
update public.planned_essay_timer_segments set started_at_utc='2026-09-12 00:00:00+00', ended_at_utc='2026-09-13 01:00:01+00' where activity_id='80000000-0000-4000-8000-000000000003';
select public.operate_essay_timer('80000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000033', 'CANCEL');
select public.start_essay_timer('80000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000041', :'plan_id', 'DISCURSIVE_QUESTION', null, null);
select public.operate_essay_timer('80000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000042', 'PAUSE');
update public.planned_essay_timer_segments set started_at_utc='2026-09-12 00:00:00+00', ended_at_utc='2026-09-12 00:00:00+00' where activity_id='80000000-0000-4000-8000-000000000004';
do $$ begin
  begin perform public.operate_essay_timer('80000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000043', 'FINALIZE'); raise exception 'zero foi aceito';
  exception when sqlstate '22023' then null; end;
  if (select status from public.planned_essay_activities where id='80000000-0000-4000-8000-000000000004') <> 'PAUSED' then raise exception 'zero deixou pendência'; end if;
end $$;
select public.operate_essay_timer('80000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000044', 'CANCEL');

rollback;
