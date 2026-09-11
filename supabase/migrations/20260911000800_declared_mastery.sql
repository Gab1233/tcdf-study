-- Additive user-declared mastery assessment. Existing records remain unassessed.
alter table public.study_plan_items
  add column declared_mastery_level smallint
  check (declared_mastery_level between 1 and 4);

comment on column public.study_plan_items.declared_mastery_level is
  'Explicit user assessment: 1=inicial, 2=em desenvolvimento, 3=seguro, 4=dominado; null=nao avaliado.';

create table public.planned_essay_activities (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  practice_kind text not null check (practice_kind in ('DISCURSIVE_QUESTION', 'TECHNICAL_INFORMATION')),
  planned_date date not null,
  planned_duration_seconds integer not null check (planned_duration_seconds > 0 and planned_duration_seconds <= 86400),
  status text not null default 'PLANNED' check (status in ('PLANNED', 'RUNNING', 'COMPLETED', 'CANCELLED')),
  started_at_utc timestamptz,
  ended_at_utc timestamptz,
  created_at timestamptz not null default now()
);
create index planned_essay_activities_plan_date_idx on public.planned_essay_activities(study_plan_id, planned_date);
alter table public.planned_essay_activities enable row level security;
create policy planned_essay_select on public.planned_essay_activities for select to authenticated using (exists(select 1 from public.study_plans p where p.id=study_plan_id and p.user_id=(select auth.uid())));
create policy planned_essay_insert on public.planned_essay_activities for insert to authenticated with check (exists(select 1 from public.study_plans p where p.id=study_plan_id and p.user_id=(select auth.uid())));
create policy planned_essay_update on public.planned_essay_activities for update to authenticated using (exists(select 1 from public.study_plans p where p.id=study_plan_id and p.user_id=(select auth.uid()))) with check (exists(select 1 from public.study_plans p where p.id=study_plan_id and p.user_id=(select auth.uid())));
grant select, insert, update on public.planned_essay_activities to authenticated;
