-- TCDF Study — Prompt 6, Lote A: blocos e sessões manuais.

create table public.planned_study_blocks (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  planned_study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  planned_local_start_time time,
  planned_duration_seconds integer not null check (planned_duration_seconds between 60 and 86400),
  status text not null default 'PLANNED' check (status in ('PLANNED', 'CANCELLED', 'COMPLETED', 'PARTIALLY_COMPLETED')),
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now()
);

create table public.planned_study_block_items (
  planned_study_block_id uuid not null references public.planned_study_blocks(id) on delete cascade,
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete restrict,
  planned_duration_seconds integer check (planned_duration_seconds between 60 and 86400),
  allocation_weight numeric check (allocation_weight > 0 and allocation_weight <= 1),
  note text,
  primary key (planned_study_block_id, study_plan_item_id)
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  planned_study_block_id uuid references public.planned_study_blocks(id) on delete set null,
  creation_operation_id uuid not null,
  activity_kind text not null check (activity_kind in ('THEORY', 'QUESTIONS', 'REVIEW', 'MIXED')),
  started_at_utc timestamptz,
  ended_at_utc timestamptz,
  study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  actual_duration_seconds integer not null check (actual_duration_seconds between 60 and 86400),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  provenance_kind text not null default 'OBSERVED_ACTIVITY' check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint study_sessions_time_order check (ended_at_utc is null or ended_at_utc >= started_at_utc)
);

create table public.study_session_items (
  study_session_id uuid not null references public.study_sessions(id) on delete cascade,
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete restrict,
  actual_duration_seconds integer check (actual_duration_seconds between 60 and 86400),
  emphasis_weight numeric check (emphasis_weight > 0 and emphasis_weight <= 1),
  note text,
  primary key (study_session_id, study_plan_item_id)
);

create table public.study_session_day_allocations (
  study_session_id uuid not null references public.study_sessions(id) on delete cascade,
  study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  actual_duration_seconds integer not null check (actual_duration_seconds between 1 and 86400),
  primary key (study_session_id, study_date),
  unique (study_session_id, study_date, time_zone)
);

create index planned_study_blocks_plan_date_idx on public.planned_study_blocks (study_plan_id, planned_study_date desc);
create index study_sessions_plan_date_idx on public.study_sessions (study_plan_id, study_date desc, created_at desc);
create index study_session_items_plan_item_idx on public.study_session_items (study_plan_item_id);

alter table public.planned_study_blocks enable row level security;
alter table public.planned_study_block_items enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_session_items enable row level security;
alter table public.study_session_day_allocations enable row level security;

do $policies$
declare target_table text; ownership_expression text; operation text;
begin
  for target_table, ownership_expression in values
    ('planned_study_blocks', 'exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))'),
    ('planned_study_block_items', 'exists (select 1 from public.planned_study_blocks b join public.study_plans p on p.id = b.study_plan_id where b.id = planned_study_block_id and p.user_id = (select auth.uid()))'),
    ('study_sessions', 'exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))'),
    ('study_session_items', 'exists (select 1 from public.study_sessions s join public.study_plans p on p.id = s.study_plan_id where s.id = study_session_id and p.user_id = (select auth.uid()))'),
    ('study_session_day_allocations', 'exists (select 1 from public.study_sessions s join public.study_plans p on p.id = s.study_plan_id where s.id = study_session_id and p.user_id = (select auth.uid()))')
  loop
    foreach operation in array array['select', 'insert', 'update', 'delete'] loop
      if operation = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (%s)', target_table || '_insert', target_table, ownership_expression);
      elsif operation = 'update' then
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', target_table || '_update', target_table, ownership_expression, ownership_expression);
      else
        execute format('create policy %I on public.%I for %s to authenticated using (%s)', target_table || '_' || operation, target_table, operation, ownership_expression);
      end if;
    end loop;
  end loop;
end $policies$;

grant select, insert, update, delete on public.planned_study_blocks, public.planned_study_block_items,
  public.study_sessions, public.study_session_items, public.study_session_day_allocations to authenticated;

-- Impede relações cruzadas mesmo que uma política seja alterada no futuro.
create or replace function public.validate_study_session_relations() returns trigger language plpgsql set search_path = '' as $$
declare session_plan uuid; item_plan uuid; block_plan uuid;
begin
  if tg_table_name = 'study_session_items' then
    select study_plan_id into session_plan from public.study_sessions where id = new.study_session_id;
    select study_plan_id into item_plan from public.study_plan_items where id = new.study_plan_item_id;
    if session_plan is null or item_plan is null or session_plan <> item_plan then raise exception 'Sessão e item devem pertencer ao mesmo plano.' using errcode = '23514'; end if;
  elsif tg_table_name = 'planned_study_block_items' then
    select study_plan_id into block_plan from public.planned_study_blocks where id = new.planned_study_block_id;
    select study_plan_id into item_plan from public.study_plan_items where id = new.study_plan_item_id;
    if block_plan is null or item_plan is null or block_plan <> item_plan then raise exception 'Bloco e item devem pertencer ao mesmo plano.' using errcode = '23514'; end if;
  else
    if new.planned_study_block_id is not null then
      select study_plan_id into block_plan from public.planned_study_blocks where id = new.planned_study_block_id;
      if block_plan is null or block_plan <> new.study_plan_id then raise exception 'Sessão e bloco devem pertencer ao mesmo plano.' using errcode = '23514'; end if;
    end if;
  end if;
  return new;
end $$;

create trigger validate_session_block before insert or update on public.study_sessions for each row execute function public.validate_study_session_relations();
create trigger validate_session_item before insert or update on public.study_session_items for each row execute function public.validate_study_session_relations();
create trigger validate_block_item before insert or update on public.planned_study_block_items for each row execute function public.validate_study_session_relations();

-- Escrita atômica; retries de criação com o mesmo operation_id devolvem a sessão já criada.
create or replace function public.save_manual_study_session(
  p_session_id uuid, p_operation_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid,
  p_activity_kind text, p_study_date date, p_actual_duration_seconds integer,
  p_planned_duration_seconds integer, p_note text, p_expected_updated_at timestamptz default null
) returns public.study_sessions language plpgsql security invoker set search_path = '' as $$
declare result public.study_sessions; block_id uuid; inserted_count integer;
begin
  if p_actual_duration_seconds not between 60 and 86400 then raise exception 'Duração realizada inválida.' using errcode = '22023'; end if;
  if p_planned_duration_seconds is not null and p_planned_duration_seconds not between 60 and 86400 then raise exception 'Duração planejada inválida.' using errcode = '22023'; end if;
  if not exists (select 1 from public.study_plan_items i where i.id = p_study_plan_item_id and i.study_plan_id = p_study_plan_id) then raise exception 'Item não pertence ao plano.' using errcode = '23514'; end if;

  if p_expected_updated_at is null then
    if p_planned_duration_seconds is not null then
      insert into public.planned_study_blocks (study_plan_id, planned_study_date, planned_duration_seconds, status, provenance_source_field)
      values (p_study_plan_id, p_study_date, p_planned_duration_seconds, case when p_planned_duration_seconds = p_actual_duration_seconds then 'COMPLETED' else 'PARTIALLY_COMPLETED' end, 'manual_session_form') returning id into block_id;
      insert into public.planned_study_block_items values (block_id, p_study_plan_item_id, p_planned_duration_seconds, 1, null);
    end if;
    insert into public.study_sessions (id, study_plan_id, planned_study_block_id, creation_operation_id, activity_kind, started_at_utc, ended_at_utc, study_date, actual_duration_seconds, note, provenance_source_field)
    values (p_session_id, p_study_plan_id, block_id, p_operation_id, p_activity_kind,
      null, null, p_study_date, p_actual_duration_seconds, nullif(btrim(p_note), ''), 'manual_session_form')
    on conflict (study_plan_id, creation_operation_id) do nothing returning * into result;
    get diagnostics inserted_count = row_count;
    if inserted_count = 0 then
      if block_id is not null then delete from public.planned_study_blocks where id = block_id; end if;
      select * into result from public.study_sessions where study_plan_id = p_study_plan_id and creation_operation_id = p_operation_id;
      return result;
    end if;
  else
    select planned_study_block_id into block_id from public.study_sessions where id = p_session_id and study_plan_id = p_study_plan_id;
    if not found then raise exception 'Sessão não encontrada.' using errcode = 'P0002'; end if;
    if p_planned_duration_seconds is null and block_id is not null then
      update public.study_sessions set planned_study_block_id = null where id = p_session_id;
      delete from public.planned_study_blocks where id = block_id; block_id := null;
    elsif p_planned_duration_seconds is not null and block_id is null then
      insert into public.planned_study_blocks (study_plan_id, planned_study_date, planned_duration_seconds, status, provenance_source_field)
      values (p_study_plan_id, p_study_date, p_planned_duration_seconds, 'PARTIALLY_COMPLETED', 'manual_session_form') returning id into block_id;
    elsif block_id is not null then
      update public.planned_study_blocks set planned_study_date = p_study_date, planned_duration_seconds = p_planned_duration_seconds,
        status = case when p_planned_duration_seconds = p_actual_duration_seconds then 'COMPLETED' else 'PARTIALLY_COMPLETED' end where id = block_id;
    end if;
    if block_id is not null then
      delete from public.planned_study_block_items where planned_study_block_id = block_id;
      insert into public.planned_study_block_items values (block_id, p_study_plan_item_id, p_planned_duration_seconds, 1, null);
    end if;
    update public.study_sessions set planned_study_block_id = block_id, activity_kind = p_activity_kind,
      started_at_utc = null, ended_at_utc = null, study_date = p_study_date,
      actual_duration_seconds = p_actual_duration_seconds, note = nullif(btrim(p_note), ''), updated_at = now()
    where id = p_session_id and study_plan_id = p_study_plan_id and updated_at = p_expected_updated_at returning * into result;
    if not found then raise exception 'A sessão foi alterada em outro cliente. Atualize e tente novamente.' using errcode = '40001'; end if;
    delete from public.study_session_items where study_session_id = p_session_id;
    delete from public.study_session_day_allocations where study_session_id = p_session_id;
  end if;
  insert into public.study_session_items values (result.id, p_study_plan_item_id, p_actual_duration_seconds, 1, null);
  insert into public.study_session_day_allocations values (result.id, p_study_date, 'America/Fortaleza', p_actual_duration_seconds);
  return result;
end $$;

revoke all on function public.save_manual_study_session(uuid, uuid, uuid, uuid, text, date, integer, integer, text, timestamptz) from public;
grant execute on function public.save_manual_study_session(uuid, uuid, uuid, uuid, text, date, integer, integer, text, timestamptz) to authenticated;

-- Exclui a sessão e, apenas quando foi criado pelo formulário manual e não é
-- compartilhado, também o bloco planejado. A chamada inteira é transacional.
create or replace function public.delete_manual_study_session(p_session_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare block_id uuid; deleted_count integer;
begin
  select planned_study_block_id into block_id
  from public.study_sessions
  where id = p_session_id;
  if not found then return false; end if;

  delete from public.study_sessions where id = p_session_id;
  get diagnostics deleted_count = row_count;
  if deleted_count <> 1 then return false; end if;

  if block_id is not null
    and exists (
      select 1 from public.planned_study_blocks
      where id = block_id and provenance_source_field = 'manual_session_form'
    )
    and not exists (
      select 1 from public.study_sessions where planned_study_block_id = block_id
    )
  then
    delete from public.planned_study_blocks where id = block_id;
  end if;
  return true;
end $$;

revoke all on function public.delete_manual_study_session(uuid) from public;
grant execute on function public.delete_manual_study_session(uuid) to authenticated;
