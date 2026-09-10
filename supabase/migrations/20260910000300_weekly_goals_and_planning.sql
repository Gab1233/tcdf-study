-- TCDF Study — Prompt 6, Lote B: planejamento diário e metas semanais.
-- A migration 20260910000200 permanece imutável.

alter table public.planned_study_blocks
  add column creation_operation_id uuid,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(),
  add column rescheduled_from_block_id uuid references public.planned_study_blocks(id) on delete restrict;

update public.planned_study_blocks set creation_operation_id = gen_random_uuid() where creation_operation_id is null;
alter table public.planned_study_blocks alter column creation_operation_id set not null;
alter table public.planned_study_blocks add constraint planned_study_blocks_plan_operation_unique unique (study_plan_id, creation_operation_id);
alter table public.planned_study_blocks drop constraint planned_study_blocks_status_check;
alter table public.planned_study_blocks add constraint planned_study_blocks_status_check
  check (status in ('PLANNED', 'CANCELLED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'RESCHEDULED'));
create index planned_study_blocks_rescheduled_from_idx on public.planned_study_blocks (rescheduled_from_block_id);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  study_plan_item_id uuid references public.study_plan_items(id) on delete restrict,
  kind text not null check (kind in ('TIME', 'QUESTIONS', 'REVIEWS', 'MASTERY')),
  target_value bigint not null check (target_value > 0),
  target_unit text not null check (target_unit in ('SECONDS', 'COUNT', 'PERCENTAGE')),
  starts_on date not null,
  ends_on date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  status text not null check (status in ('ACTIVE', 'SUPERSEDED', 'CANCELLED')),
  supersedes_goal_id uuid references public.goals(id) on delete restrict,
  creation_operation_id uuid not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint goals_period_valid check (ends_on >= starts_on),
  constraint goals_week_period check (extract(isodow from starts_on) = 1 and ends_on = starts_on + 6),
  constraint goals_kind_unit_valid check (
    (kind = 'TIME' and target_unit = 'SECONDS') or
    (kind in ('QUESTIONS', 'REVIEWS') and target_unit = 'COUNT') or
    (kind = 'MASTERY' and target_unit = 'PERCENTAGE' and target_value <= 100)
  ),
  constraint goals_cancelled_at_valid check ((status = 'CANCELLED') = (cancelled_at is not null)),
  constraint goals_not_self_superseding check (supersedes_goal_id is null or supersedes_goal_id <> id)
);
alter table public.study_plan_items add constraint study_plan_items_id_plan_unique unique (id, study_plan_id);
alter table public.goals add constraint goals_item_same_plan_fk
  foreign key (study_plan_item_id, study_plan_id) references public.study_plan_items(id, study_plan_id) on delete restrict;
create unique index goals_one_active_kind_period_idx on public.goals (study_plan_id, kind, starts_on, ends_on) where status = 'ACTIVE';
create index goals_plan_period_idx on public.goals (study_plan_id, starts_on desc, created_at desc);

alter table public.goals enable row level security;
create policy goals_select on public.goals for select to authenticated
  using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy goals_insert on public.goals for insert to authenticated
  with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy goals_update on public.goals for update to authenticated
  using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy goals_delete on public.goals for delete to authenticated
  using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
grant select, insert, update on public.goals to authenticated;

create or replace function public.protect_goal_history() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.study_plan_id <> old.study_plan_id
    or new.study_plan_item_id is distinct from old.study_plan_item_id or new.kind <> old.kind
    or new.target_value <> old.target_value or new.target_unit <> old.target_unit
    or new.starts_on <> old.starts_on or new.ends_on <> old.ends_on
    or new.time_zone <> old.time_zone or new.supersedes_goal_id is distinct from old.supersedes_goal_id
    or new.creation_operation_id <> old.creation_operation_id or new.created_at <> old.created_at
    or new.provenance_kind <> old.provenance_kind
    or new.provenance_source_entity_id is distinct from old.provenance_source_entity_id
    or new.provenance_source_field is distinct from old.provenance_source_field
    or new.provenance_methodology_version is distinct from old.provenance_methodology_version
    or new.provenance_recorded_at <> old.provenance_recorded_at
  then raise exception 'Dados históricos da meta são imutáveis.' using errcode = '23514'; end if;
  if old.status <> 'ACTIVE' or new.status not in ('SUPERSEDED', 'CANCELLED') then
    raise exception 'Transição de status da meta inválida.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger protect_goal_history before update on public.goals for each row execute function public.protect_goal_history();

create or replace function public.create_time_goal_version(
  p_goal_id uuid, p_operation_id uuid, p_study_plan_id uuid,
  p_target_seconds bigint, p_starts_on date, p_ends_on date
) returns public.goals language plpgsql security invoker set search_path = '' as $$
declare previous_goal public.goals; result public.goals;
begin
  select * into result from public.goals where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id;
  if found then return result; end if;
  if p_target_seconds <= 0 or p_target_seconds > 604800 then raise exception 'Meta semanal inválida.' using errcode = '22023'; end if;
  if extract(isodow from p_starts_on) <> 1 or p_ends_on <> p_starts_on + 6 then raise exception 'Período semanal inválido.' using errcode = '22023'; end if;
  select * into previous_goal from public.goals
    where study_plan_id = p_study_plan_id and kind = 'TIME' and starts_on = p_starts_on and ends_on = p_ends_on and status = 'ACTIVE'
    for update;
  if found then
    update public.goals set status = 'SUPERSEDED' where id = previous_goal.id;
  end if;
  insert into public.goals (id, study_plan_id, kind, target_value, target_unit, starts_on, ends_on, status, supersedes_goal_id, creation_operation_id, provenance_source_field)
  values (p_goal_id, p_study_plan_id, 'TIME', p_target_seconds, 'SECONDS', p_starts_on, p_ends_on, 'ACTIVE', previous_goal.id, p_operation_id, 'weekly_time_goal_form')
  returning * into result;
  return result;
end $$;
revoke all on function public.create_time_goal_version(uuid, uuid, uuid, bigint, date, date) from public;
grant execute on function public.create_time_goal_version(uuid, uuid, uuid, bigint, date, date) to authenticated;

create or replace function public.cancel_time_goal(p_goal_id uuid, p_created_at timestamptz)
returns public.goals language plpgsql security invoker set search_path = '' as $$
declare result public.goals;
begin
  update public.goals set status = 'CANCELLED', cancelled_at = now()
  where id = p_goal_id and status = 'ACTIVE' and created_at = p_created_at returning * into result;
  if not found then raise exception 'A meta foi alterada em outro cliente.' using errcode = '40001'; end if;
  return result;
end $$;
revoke all on function public.cancel_time_goal(uuid, timestamptz) from public;
grant execute on function public.cancel_time_goal(uuid, timestamptz) to authenticated;

create or replace function public.create_planned_study_block(
  p_block_id uuid, p_operation_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid,
  p_study_date date, p_duration_seconds integer, p_local_start_time time default null
) returns public.planned_study_blocks language plpgsql security invoker set search_path = '' as $$
declare result public.planned_study_blocks;
begin
  select * into result from public.planned_study_blocks where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id;
  if found then return result; end if;
  if p_duration_seconds not between 60 and 86400 then raise exception 'Duração planejada inválida.' using errcode = '22023'; end if;
  if not exists (select 1 from public.study_plan_items i where i.id = p_study_plan_item_id and i.study_plan_id = p_study_plan_id and i.included_in_plan) then raise exception 'Item não pertence ao plano ativo.' using errcode = '23514'; end if;
  insert into public.planned_study_blocks (id, study_plan_id, planned_study_date, planned_local_start_time, planned_duration_seconds, status, creation_operation_id, provenance_source_field)
  values (p_block_id, p_study_plan_id, p_study_date, p_local_start_time, p_duration_seconds, 'PLANNED', p_operation_id, 'today_planning_form') returning * into result;
  insert into public.planned_study_block_items (planned_study_block_id, study_plan_item_id, planned_duration_seconds, allocation_weight)
  values (result.id, p_study_plan_item_id, p_duration_seconds, 1);
  return result;
end $$;
revoke all on function public.create_planned_study_block(uuid, uuid, uuid, uuid, date, integer, time) from public;
grant execute on function public.create_planned_study_block(uuid, uuid, uuid, uuid, date, integer, time) to authenticated;

create or replace function public.cancel_planned_study_block(p_block_id uuid, p_updated_at timestamptz)
returns public.planned_study_blocks language plpgsql security invoker set search_path = '' as $$
declare result public.planned_study_blocks;
begin
  update public.planned_study_blocks set status = 'CANCELLED', updated_at = now()
  where id = p_block_id and status in ('PLANNED', 'PARTIALLY_COMPLETED') and updated_at = p_updated_at returning * into result;
  if not found then raise exception 'O bloco foi alterado ou concluído em outro cliente.' using errcode = '40001'; end if;
  return result;
end $$;
revoke all on function public.cancel_planned_study_block(uuid, timestamptz) from public;
grant execute on function public.cancel_planned_study_block(uuid, timestamptz) to authenticated;

create or replace function public.reschedule_planned_study_block(
  p_new_block_id uuid, p_operation_id uuid, p_block_id uuid, p_updated_at timestamptz,
  p_new_date date, p_new_local_start_time time default null
) returns public.planned_study_blocks language plpgsql security invoker set search_path = '' as $$
declare
  original public.planned_study_blocks;
  result public.planned_study_blocks;
  item_id uuid;
  actual_seconds bigint;
  remaining_seconds bigint;
begin
  select * into result from public.planned_study_blocks
    where creation_operation_id = p_operation_id and rescheduled_from_block_id = p_block_id;
  if found then return result; end if;
  select * into original from public.planned_study_blocks where id = p_block_id for update;
  if not found or original.status not in ('PLANNED', 'PARTIALLY_COMPLETED') or original.updated_at <> p_updated_at then
    raise exception 'O bloco foi alterado ou concluído em outro cliente.' using errcode = '40001';
  end if;
  select study_plan_item_id into item_id from public.planned_study_block_items where planned_study_block_id = original.id order by study_plan_item_id limit 1;
  if item_id is null then raise exception 'Bloco sem item de plano.' using errcode = '23514'; end if;
  select coalesce(sum(actual_duration_seconds), 0) into actual_seconds
  from public.study_sessions where planned_study_block_id = original.id;
  remaining_seconds := original.planned_duration_seconds - actual_seconds;
  if remaining_seconds <= 0 then
    raise exception 'O bloco não possui tempo pendente para reagendar.' using errcode = '23514';
  end if;
  update public.planned_study_blocks set status = 'RESCHEDULED', updated_at = now() where id = original.id;
  insert into public.planned_study_blocks (id, study_plan_id, planned_study_date, planned_local_start_time, planned_duration_seconds, status, creation_operation_id, rescheduled_from_block_id, provenance_source_field)
  values (p_new_block_id, original.study_plan_id, p_new_date, p_new_local_start_time, remaining_seconds::integer, 'PLANNED', p_operation_id, original.id, 'today_planning_form') returning * into result;
  insert into public.planned_study_block_items (planned_study_block_id, study_plan_item_id, planned_duration_seconds, allocation_weight)
  values (result.id, item_id, remaining_seconds::integer, 1);
  return result;
end $$;
revoke all on function public.reschedule_planned_study_block(uuid, uuid, uuid, timestamptz, date, time) from public;
grant execute on function public.reschedule_planned_study_block(uuid, uuid, uuid, timestamptz, date, time) to authenticated;

create or replace function public.recalculate_planned_block_status() returns trigger language plpgsql set search_path = '' as $$
declare
  block_id uuid;
  block_ids uuid[];
  planned_seconds integer;
  actual_seconds bigint;
  current_status text;
begin
  if tg_op = 'INSERT' then
    block_ids := array[new.planned_study_block_id];
  elsif tg_op = 'DELETE' then
    block_ids := array[old.planned_study_block_id];
  else
    block_ids := array[new.planned_study_block_id];
    if old.planned_study_block_id is distinct from new.planned_study_block_id then
      block_ids := array_append(block_ids, old.planned_study_block_id);
    end if;
  end if;

  foreach block_id in array block_ids loop
    if block_id is null then continue; end if;
    select planned_duration_seconds, status into planned_seconds, current_status
    from public.planned_study_blocks where id = block_id;
    if not found or current_status in ('CANCELLED', 'RESCHEDULED') then continue; end if;
    select coalesce(sum(actual_duration_seconds), 0) into actual_seconds
    from public.study_sessions where planned_study_block_id = block_id;
    update public.planned_study_blocks
    set status = case
      when actual_seconds = 0 then 'PLANNED'
      when actual_seconds < planned_seconds then 'PARTIALLY_COMPLETED'
      else 'COMPLETED'
    end,
    updated_at = now()
    where id = block_id;
  end loop;
  return null;
end $$;
create trigger recalculate_block_after_session after insert or update or delete on public.study_sessions
for each row execute function public.recalculate_planned_block_status();

create or replace function public.save_manual_study_session_v2(
  p_session_id uuid, p_operation_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid,
  p_activity_kind text, p_study_date date, p_actual_duration_seconds integer,
  p_planned_duration_seconds integer, p_note text, p_planned_study_block_id uuid default null,
  p_expected_updated_at timestamptz default null
) returns public.study_sessions language plpgsql security invoker set search_path = '' as $$
declare result public.study_sessions; block_record public.planned_study_blocks;
begin
  if p_planned_study_block_id is null or exists (
    select 1 from public.planned_study_blocks where id = p_planned_study_block_id and provenance_source_field = 'manual_session_form'
  ) then
    return public.save_manual_study_session(p_session_id, p_operation_id, p_study_plan_id, p_study_plan_item_id, p_activity_kind, p_study_date, p_actual_duration_seconds, p_planned_duration_seconds, p_note, p_expected_updated_at);
  end if;
  select * into block_record from public.planned_study_blocks where id = p_planned_study_block_id and study_plan_id = p_study_plan_id;
  if not found or (p_expected_updated_at is null and block_record.status in ('CANCELLED', 'RESCHEDULED')) then
    raise exception 'Bloco planejado indisponível.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.planned_study_block_items where planned_study_block_id = block_record.id and study_plan_item_id = p_study_plan_item_id) then raise exception 'Item não pertence ao bloco.' using errcode = '23514'; end if;
  if p_actual_duration_seconds not between 60 and 86400 then raise exception 'Duração realizada inválida.' using errcode = '22023'; end if;
  if p_expected_updated_at is null then
    insert into public.study_sessions (id, study_plan_id, planned_study_block_id, creation_operation_id, activity_kind, study_date, actual_duration_seconds, note, provenance_source_field)
    values (p_session_id, p_study_plan_id, block_record.id, p_operation_id, p_activity_kind, p_study_date, p_actual_duration_seconds, nullif(btrim(p_note), ''), 'manual_session_form')
    on conflict (study_plan_id, creation_operation_id) do nothing returning * into result;
    if not found then select * into result from public.study_sessions where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id; return result; end if;
  else
    update public.study_sessions set activity_kind = p_activity_kind, study_date = p_study_date,
      actual_duration_seconds = p_actual_duration_seconds, note = nullif(btrim(p_note), ''), updated_at = now()
    where id = p_session_id and study_plan_id = p_study_plan_id and planned_study_block_id = block_record.id and updated_at = p_expected_updated_at returning * into result;
    if not found then raise exception 'A sessão foi alterada em outro cliente.' using errcode = '40001'; end if;
    delete from public.study_session_items where study_session_id = result.id;
    delete from public.study_session_day_allocations where study_session_id = result.id;
  end if;
  insert into public.study_session_items values (result.id, p_study_plan_item_id, p_actual_duration_seconds, 1, null);
  insert into public.study_session_day_allocations values (result.id, p_study_date, 'America/Fortaleza', p_actual_duration_seconds);
  return result;
end $$;
revoke all on function public.save_manual_study_session_v2(uuid, uuid, uuid, uuid, text, date, integer, integer, text, uuid, timestamptz) from public;
grant execute on function public.save_manual_study_session_v2(uuid, uuid, uuid, uuid, text, date, integer, integer, text, uuid, timestamptz) to authenticated;
