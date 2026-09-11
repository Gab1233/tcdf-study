-- Execute after all migrations against an isolated local database. Everything is rolled back.
begin;

select case when exists (select 1 from public.study_plans where id = :'plan_id'::uuid)
  then 1 else 1 / 0 end as valid_local_test_plan;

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

-- Fortaleza midnight is 03:00 UTC: preserve and split all 60 seconds.
select public.start_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000021', :'plan_id', 'TECHNICAL_INFORMATION', null, null);
select public.operate_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000022', 'PAUSE');
update public.planned_essay_timer_segments set started_at_utc='2026-09-13 02:59:30+00', ended_at_utc='2026-09-13 03:00:30+00' where activity_id='80000000-0000-4000-8000-000000000002';
select public.operate_essay_timer('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000023', 'FINALIZE');
do $$ begin
  if (select coalesce(sum(actual_duration_seconds),0) from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002') <> 60
     or (select count(*) from public.planned_essay_day_allocations where activity_id='80000000-0000-4000-8000-000000000002') <> 2 then raise exception 'divisão civil falhou'; end if;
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
