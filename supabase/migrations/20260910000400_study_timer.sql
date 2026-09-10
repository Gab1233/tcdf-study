-- TCDF Study — Prompt 6, Lote C: cronômetro persistente.
-- As migrations 00200 e 00300 permanecem imutáveis.

create table public.study_timer_runs (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete restrict,
  planned_study_block_id uuid references public.planned_study_blocks(id) on delete restrict,
  activity_kind text not null check (activity_kind in ('THEORY', 'QUESTIONS', 'REVIEW', 'MIXED')),
  status text not null check (status in ('RUNNING', 'PAUSED', 'FINALIZED', 'CANCELLED')),
  creation_operation_id uuid not null,
  started_at_utc timestamptz not null,
  finalized_at_utc timestamptz,
  finalized_session_id uuid unique references public.study_sessions(id) on delete set null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  provenance_kind text not null default 'OBSERVED_ACTIVITY' check (provenance_kind = 'OBSERVED_ACTIVITY'),
  provenance_source_entity_id uuid,
  provenance_source_field text not null default 'study_timer',
  provenance_methodology_version text not null default 'study-timer-v1',
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint timer_terminal_fields check (
    (status in ('RUNNING', 'PAUSED') and finalized_at_utc is null and finalized_session_id is null)
    or (status = 'FINALIZED' and finalized_at_utc is not null)
    or (status = 'CANCELLED' and finalized_at_utc is not null and finalized_session_id is null)
  )
);
create unique index study_timer_one_active_per_plan_idx on public.study_timer_runs (study_plan_id) where status in ('RUNNING', 'PAUSED');
create index study_timer_runs_plan_created_idx on public.study_timer_runs (study_plan_id, created_at desc);

create table public.study_timer_segments (
  id uuid primary key,
  timer_run_id uuid not null references public.study_timer_runs(id) on delete cascade,
  started_at_utc timestamptz not null,
  ended_at_utc timestamptz,
  created_at timestamptz not null default now(),
  constraint timer_segment_order check (ended_at_utc is null or ended_at_utc >= started_at_utc)
);
create unique index study_timer_one_open_segment_idx on public.study_timer_segments (timer_run_id) where ended_at_utc is null;
create index study_timer_segments_run_start_idx on public.study_timer_segments (timer_run_id, started_at_utc);

create table public.study_timer_operations (
  timer_run_id uuid not null references public.study_timer_runs(id) on delete cascade,
  operation_id uuid not null,
  operation_kind text not null check (operation_kind in ('PAUSE', 'RESUME', 'FINALIZE', 'CANCEL')),
  created_at timestamptz not null default now(),
  primary key (timer_run_id, operation_id),
  unique (timer_run_id, operation_kind, operation_id)
);

alter table public.study_timer_runs enable row level security;
alter table public.study_timer_segments enable row level security;
alter table public.study_timer_operations enable row level security;
create policy timer_runs_select on public.study_timer_runs for select to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy timer_runs_insert on public.study_timer_runs for insert to authenticated with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy timer_runs_update on public.study_timer_runs for update to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))) with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy timer_runs_delete on public.study_timer_runs for delete to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy timer_segments_select on public.study_timer_segments for select to authenticated using (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid())));
create policy timer_segments_insert on public.study_timer_segments for insert to authenticated with check (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid())));
create policy timer_segments_update on public.study_timer_segments for update to authenticated using (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid()))) with check (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid())));
create policy timer_operations_select on public.study_timer_operations for select to authenticated using (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid())));
create policy timer_operations_insert on public.study_timer_operations for insert to authenticated with check (exists (select 1 from public.study_timer_runs r join public.study_plans p on p.id = r.study_plan_id where r.id = timer_run_id and p.user_id = (select auth.uid())));
grant select, insert, update on public.study_timer_runs, public.study_timer_segments to authenticated;
grant select, insert on public.study_timer_operations to authenticated;

create or replace function public.validate_timer_relations() returns trigger language plpgsql set search_path = '' as $$
declare item_plan uuid; block_plan uuid; session_plan uuid;
begin
  select study_plan_id into item_plan from public.study_plan_items where id = new.study_plan_item_id;
  if item_plan is null or item_plan <> new.study_plan_id then raise exception 'Item não pertence ao plano.' using errcode = '23514'; end if;
  if new.planned_study_block_id is not null then
    select study_plan_id into block_plan from public.planned_study_blocks where id = new.planned_study_block_id;
    if block_plan is null or block_plan <> new.study_plan_id or not exists (select 1 from public.planned_study_block_items bi where bi.planned_study_block_id = new.planned_study_block_id and bi.study_plan_item_id = new.study_plan_item_id) then raise exception 'Bloco e item não pertencem ao plano.' using errcode = '23514'; end if;
  end if;
  if new.finalized_session_id is not null then
    select study_plan_id into session_plan from public.study_sessions where id = new.finalized_session_id;
    if session_plan is null or session_plan <> new.study_plan_id then raise exception 'Sessão finalizada não pertence ao plano.' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger validate_timer_relations before insert or update on public.study_timer_runs for each row execute function public.validate_timer_relations();

-- Um bloco em uso por timer ativo não pode ser cancelado ou reagendado, nem
-- mesmo por escrita direta fora da interface. Recalcular progresso continua permitido.
create or replace function public.protect_block_with_active_timer() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('CANCELLED', 'RESCHEDULED')
    and new.status is distinct from old.status
    and exists (
      select 1 from public.study_timer_runs
      where planned_study_block_id = old.id and status in ('RUNNING', 'PAUSED')
    )
  then
    raise exception 'Finalize ou cancele o cronômetro ativo antes de alterar o bloco.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger protect_block_with_active_timer before update on public.planned_study_blocks
for each row execute function public.protect_block_with_active_timer();

create or replace function public.protect_timed_session() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.provenance_source_field = 'study_timer' then
    raise exception 'Sessões cronometradas não podem ser alteradas pelo fluxo manual.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger protect_timed_session before update on public.study_sessions for each row execute function public.protect_timed_session();

create or replace function public.start_study_timer(p_timer_id uuid, p_operation_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid, p_activity_kind text, p_planned_study_block_id uuid default null)
returns public.study_timer_runs language plpgsql security invoker set search_path = '' as $$
declare result public.study_timer_runs; server_now timestamptz := clock_timestamp();
begin
  select * into result from public.study_timer_runs where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id;
  if found then return result; end if;
  if not exists (
    select 1 from public.study_plan_items
    where id = p_study_plan_item_id and study_plan_id = p_study_plan_id and included_in_plan
  ) then raise exception 'Item não está incluído no plano.' using errcode = '23514'; end if;
  if p_planned_study_block_id is not null and not exists (select 1 from public.planned_study_blocks where id = p_planned_study_block_id and study_plan_id = p_study_plan_id and status in ('PLANNED', 'PARTIALLY_COMPLETED')) then raise exception 'Bloco indisponível para iniciar cronômetro.' using errcode = '23514'; end if;
  insert into public.study_timer_runs (id, study_plan_id, study_plan_item_id, planned_study_block_id, activity_kind, status, creation_operation_id, started_at_utc)
  values (p_timer_id, p_study_plan_id, p_study_plan_item_id, p_planned_study_block_id, p_activity_kind, 'RUNNING', p_operation_id, server_now) returning * into result;
  insert into public.study_timer_segments (id, timer_run_id, started_at_utc) values (gen_random_uuid(), result.id, server_now);
  return result;
exception when unique_violation then
  select * into result from public.study_timer_runs where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id;
  if found then return result; end if;
  raise exception 'Já existe um cronômetro ativo neste plano.' using errcode = '23505';
end $$;

create or replace function public.pause_study_timer(p_timer_id uuid, p_operation_id uuid)
returns public.study_timer_runs language plpgsql security invoker set search_path = '' as $$
declare result public.study_timer_runs; server_now timestamptz := clock_timestamp();
begin
  select * into result from public.study_timer_runs where id = p_timer_id for update;
  if not found then raise exception 'Cronômetro não encontrado.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.study_timer_operations where timer_run_id = p_timer_id and operation_id = p_operation_id and operation_kind = 'PAUSE') then return result; end if;
  if result.status <> 'RUNNING' then raise exception 'O cronômetro não está em execução.' using errcode = '23514'; end if;
  update public.study_timer_segments set ended_at_utc = server_now where timer_run_id = p_timer_id and ended_at_utc is null;
  if not found then raise exception 'Segmento aberto não encontrado.' using errcode = '23514'; end if;
  update public.study_timer_runs set status = 'PAUSED', updated_at = server_now where id = p_timer_id returning * into result;
  insert into public.study_timer_operations values (p_timer_id, p_operation_id, 'PAUSE', server_now);
  return result;
end $$;

create or replace function public.resume_study_timer(p_timer_id uuid, p_operation_id uuid)
returns public.study_timer_runs language plpgsql security invoker set search_path = '' as $$
declare result public.study_timer_runs; server_now timestamptz := clock_timestamp();
begin
  select * into result from public.study_timer_runs where id = p_timer_id for update;
  if not found then raise exception 'Cronômetro não encontrado.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.study_timer_operations where timer_run_id = p_timer_id and operation_id = p_operation_id and operation_kind = 'RESUME') then return result; end if;
  if result.status <> 'PAUSED' then raise exception 'O cronômetro não está pausado.' using errcode = '23514'; end if;
  insert into public.study_timer_segments values (gen_random_uuid(), p_timer_id, server_now, null, server_now);
  update public.study_timer_runs set status = 'RUNNING', updated_at = server_now where id = p_timer_id returning * into result;
  insert into public.study_timer_operations values (p_timer_id, p_operation_id, 'RESUME', server_now);
  return result;
end $$;

create or replace function public.cancel_study_timer(p_timer_id uuid, p_operation_id uuid)
returns public.study_timer_runs language plpgsql security invoker set search_path = '' as $$
declare result public.study_timer_runs; server_now timestamptz := clock_timestamp();
begin
  select * into result from public.study_timer_runs where id = p_timer_id for update;
  if not found then raise exception 'Cronômetro não encontrado.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.study_timer_operations where timer_run_id = p_timer_id and operation_id = p_operation_id and operation_kind = 'CANCEL') then return result; end if;
  if result.status not in ('RUNNING', 'PAUSED') then raise exception 'Cronômetro já encerrado.' using errcode = '23514'; end if;
  if result.status = 'RUNNING' then update public.study_timer_segments set ended_at_utc = server_now where timer_run_id = p_timer_id and ended_at_utc is null; end if;
  update public.study_timer_runs set status = 'CANCELLED', finalized_at_utc = server_now, updated_at = server_now where id = p_timer_id returning * into result;
  insert into public.study_timer_operations values (p_timer_id, p_operation_id, 'CANCEL', server_now);
  return result;
end $$;

create or replace function public.finalize_study_timer(p_timer_id uuid, p_operation_id uuid, p_session_id uuid)
returns public.study_timer_runs language plpgsql security invoker set search_path = '' as $$
declare
  result public.study_timer_runs;
  server_now timestamptz := clock_timestamp();
  total_seconds integer;
  first_start timestamptz;
  local_study_date date;
begin
  select * into result from public.study_timer_runs where id = p_timer_id for update;
  if not found then raise exception 'Cronômetro não encontrado.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.study_timer_operations where timer_run_id = p_timer_id and operation_id = p_operation_id and operation_kind = 'FINALIZE') then return result; end if;
  if result.status = 'FINALIZED' then return result; end if;
  if result.status not in ('RUNNING', 'PAUSED') then raise exception 'Cronômetro indisponível para finalizar.' using errcode = '23514'; end if;
  if result.status = 'RUNNING' then
    update public.study_timer_segments set ended_at_utc = server_now where timer_run_id = p_timer_id and ended_at_utc is null;
    if not found then raise exception 'Segmento aberto não encontrado.' using errcode = '23514'; end if;
  end if;
  select floor(sum(extract(epoch from (ended_at_utc - started_at_utc))))::integer, min(started_at_utc)
  into total_seconds, first_start from public.study_timer_segments where timer_run_id = p_timer_id and ended_at_utc is not null;
  if total_seconds is null or total_seconds < 60 then raise exception 'Estude por pelo menos 60 segundos antes de finalizar.' using errcode = '22023'; end if;
  if total_seconds > 86400 then raise exception 'A duração excedeu o limite de 24 horas; cancele o cronômetro.' using errcode = '22023'; end if;
  local_study_date := (first_start at time zone result.time_zone)::date;
  insert into public.study_sessions (id, study_plan_id, planned_study_block_id, creation_operation_id, activity_kind, started_at_utc, ended_at_utc, study_date, time_zone, actual_duration_seconds, provenance_kind, provenance_source_entity_id, provenance_source_field, provenance_methodology_version)
  values (p_session_id, result.study_plan_id, result.planned_study_block_id, p_operation_id, result.activity_kind, first_start, server_now, local_study_date, result.time_zone, total_seconds, 'OBSERVED_ACTIVITY', result.id, 'study_timer', 'study-timer-v1');
  insert into public.study_session_items (study_session_id, study_plan_item_id, actual_duration_seconds, emphasis_weight)
  values (p_session_id, result.study_plan_item_id, total_seconds, 1);

  with segment_days as (
    select s.started_at_utc, s.ended_at_utc, day_value::date as study_date
    from public.study_timer_segments s
    cross join lateral generate_series(
      (s.started_at_utc at time zone result.time_zone)::date,
      (s.ended_at_utc at time zone result.time_zone)::date,
      interval '1 day'
    ) day_value
    where s.timer_run_id = p_timer_id and s.ended_at_utc is not null
  ), raw_by_day as (
    select study_date, sum(extract(epoch from (
      least(ended_at_utc, ((study_date + 1)::timestamp at time zone result.time_zone))
      - greatest(started_at_utc, (study_date::timestamp at time zone result.time_zone))
    ))) as raw_seconds
    from segment_days
    where least(ended_at_utc, ((study_date + 1)::timestamp at time zone result.time_zone))
      > greatest(started_at_utc, (study_date::timestamp at time zone result.time_zone))
    group by study_date
  ), apportioned as (
    select study_date, floor(raw_seconds)::integer as base_seconds,
      row_number() over (order by study_date) as position,
      total_seconds - sum(floor(raw_seconds)::integer) over () as remainder
    from raw_by_day
  )
  insert into public.study_session_day_allocations (study_session_id, study_date, time_zone, actual_duration_seconds)
  select p_session_id, study_date, result.time_zone,
    base_seconds + case when position <= remainder then 1 else 0 end
  from apportioned
  where base_seconds + case when position <= remainder then 1 else 0 end > 0;

  if (select coalesce(sum(actual_duration_seconds), 0) from public.study_session_day_allocations where study_session_id = p_session_id) <> total_seconds then
    raise exception 'Falha ao distribuir a duração entre os dias.' using errcode = '23514';
  end if;
  update public.study_timer_runs set status = 'FINALIZED', finalized_at_utc = server_now, finalized_session_id = p_session_id, updated_at = server_now where id = p_timer_id returning * into result;
  insert into public.study_timer_operations values (p_timer_id, p_operation_id, 'FINALIZE', server_now);
  return result;
end $$;

revoke all on function public.start_study_timer(uuid, uuid, uuid, uuid, text, uuid) from public;
revoke all on function public.pause_study_timer(uuid, uuid) from public;
revoke all on function public.resume_study_timer(uuid, uuid) from public;
revoke all on function public.finalize_study_timer(uuid, uuid, uuid) from public;
revoke all on function public.cancel_study_timer(uuid, uuid) from public;
grant execute on function public.start_study_timer(uuid, uuid, uuid, uuid, text, uuid) to authenticated;
grant execute on function public.pause_study_timer(uuid, uuid) to authenticated;
grant execute on function public.resume_study_timer(uuid, uuid) to authenticated;
grant execute on function public.finalize_study_timer(uuid, uuid, uuid) to authenticated;
grant execute on function public.cancel_study_timer(uuid, uuid) to authenticated;
