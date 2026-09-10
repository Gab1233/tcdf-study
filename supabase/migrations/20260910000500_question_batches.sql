-- TCDF Study — Prompt 7, Lote A: baterias agregadas de questões.
-- Registros granulares (question_attempts) continuam reservados para dados reais futuros.

create table public.question_batches (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete restrict,
  study_session_id uuid references public.study_sessions(id) on delete restrict,
  study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  source_label text not null check (length(btrim(source_label)) between 1 and 200),
  total_count integer not null check (total_count > 0),
  correct_count integer not null check (correct_count >= 0),
  wrong_count integer not null check (wrong_count >= 0),
  blank_count integer not null check (blank_count >= 0),
  first_seen_count integer not null check (first_seen_count >= 0),
  repeated_count integer not null check (repeated_count >= 0),
  origin_kind text not null default 'PRACTICE' check (origin_kind = 'PRACTICE'),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'VOIDED')),
  scoring_policy_code text not null default 'CEBRASPE_RIGHT_MINUS_WRONG' check (scoring_policy_code = 'CEBRASPE_RIGHT_MINUS_WRONG'),
  scoring_policy_version text not null default 'cebraspe-v1' check (scoring_policy_version = 'cebraspe-v1'),
  creation_operation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind = 'USER_DECLARED'),
  provenance_source_entity_id uuid,
  provenance_source_field text not null default 'question_batch_form',
  provenance_methodology_version text not null default 'aggregate-question-batch-v1',
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint question_batch_outcome_sum check (correct_count + wrong_count + blank_count = total_count),
  constraint question_batch_exposure_sum check (first_seen_count + repeated_count = total_count)
);

create table public.question_batch_error_counts (
  question_batch_id uuid not null references public.question_batches(id) on delete cascade,
  error_code text not null check (error_code in ('C', 'CC', 'L', 'I', 'A', 'CAL', 'EX', 'T')),
  error_count integer not null check (error_count > 0),
  note text check (note is null or length(note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (question_batch_id, error_code)
);

create index question_batches_plan_date_idx on public.question_batches (study_plan_id, study_date desc, created_at desc);
create index question_batches_today_active_idx on public.question_batches (study_plan_id, study_date) where status = 'ACTIVE' and origin_kind = 'PRACTICE';

alter table public.question_batches enable row level security;
alter table public.question_batch_error_counts enable row level security;

create policy question_batches_select on public.question_batches for select to authenticated
using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy question_batches_insert on public.question_batches for insert to authenticated
with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy question_batches_update on public.question_batches for update to authenticated
using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy question_errors_select on public.question_batch_error_counts for select to authenticated
using (exists (select 1 from public.question_batches b join public.study_plans p on p.id = b.study_plan_id where b.id = question_batch_id and p.user_id = (select auth.uid())));
create policy question_errors_insert on public.question_batch_error_counts for insert to authenticated
with check (exists (select 1 from public.question_batches b join public.study_plans p on p.id = b.study_plan_id where b.id = question_batch_id and p.user_id = (select auth.uid())));
create policy question_errors_update on public.question_batch_error_counts for update to authenticated
using (exists (select 1 from public.question_batches b join public.study_plans p on p.id = b.study_plan_id where b.id = question_batch_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.question_batches b join public.study_plans p on p.id = b.study_plan_id where b.id = question_batch_id and p.user_id = (select auth.uid())));
create policy question_errors_delete on public.question_batch_error_counts for delete to authenticated
using (exists (select 1 from public.question_batches b join public.study_plans p on p.id = b.study_plan_id where b.id = question_batch_id and p.user_id = (select auth.uid())));

grant select, insert, update on public.question_batches to authenticated;
grant select, insert, update, delete on public.question_batch_error_counts to authenticated;

create or replace function public.validate_question_batch_relations() returns trigger language plpgsql set search_path = '' as $$
declare
  item_plan uuid;
  item_included boolean;
begin
  select i.study_plan_id, i.included_in_plan
  into item_plan, item_included
  from public.study_plan_items i
  where i.id = new.study_plan_item_id;

  if item_plan is null or item_plan <> new.study_plan_id then
    raise exception 'O item deve existir e pertencer ao mesmo plano.' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' and item_included is not true then
    raise exception 'O item deve estar incluído no plano para criar a bateria.' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'VOIDED' then
      raise exception 'Bateria anulada é terminal e não pode ser editada.' using errcode = '23514';
    end if;

    if new.status = 'VOIDED' then
      if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
        raise exception 'A anulação não pode alterar os dados históricos da bateria.' using errcode = '23514';
      end if;
    elsif new.study_plan_item_id is distinct from old.study_plan_item_id and item_included is not true then
      raise exception 'O novo item deve estar incluído no plano.' using errcode = '23514';
    end if;
  end if;

  if new.study_session_id is not null and not exists (
    select 1 from public.study_sessions s
    where s.id = new.study_session_id and s.study_plan_id = new.study_plan_id
  ) then
    raise exception 'A sessão deve pertencer ao mesmo plano.' using errcode = '23514';
  end if;

  if coalesce((
    select sum(e.error_count)
    from public.question_batch_error_counts e
    where e.question_batch_id = new.id
  ), 0) > new.wrong_count then
    raise exception 'A classificação excede o número de erros.' using errcode = '23514';
  end if;

  return new;
end $$;
create trigger validate_question_batch_relations before insert or update on public.question_batches for each row execute function public.validate_question_batch_relations();

create or replace function public.validate_question_batch_error_total() returns trigger language plpgsql set search_path = '' as $$
declare
  old_batch_id uuid;
  new_batch_id uuid;
  locked_batch_id uuid;
  allowed integer;
  classified integer;
  parent_status text;
begin
  if tg_op = 'INSERT' then
    new_batch_id := new.question_batch_id;
  elsif tg_op = 'UPDATE' then
    old_batch_id := old.question_batch_id;
    new_batch_id := new.question_batch_id;
  elsif tg_op = 'DELETE' then
    old_batch_id := old.question_batch_id;
  else
    raise exception 'Operação não suportada para classificação de erros: %', tg_op;
  end if;

  -- Serializa alterações concorrentes da mesma bateria. A ordem estável evita
  -- deadlocks caso uma escrita direta mova uma classificação entre baterias.
  for locked_batch_id in
    select b.id
    from public.question_batches b
    where b.id = old_batch_id or b.id = new_batch_id
    order by b.id
    for update
  loop
    null;
  end loop;

  if new_batch_id is not null then
    select b.wrong_count, b.status
    into allowed, parent_status
    from public.question_batches b
    where b.id = new_batch_id;

    if not found then
      raise exception 'Bateria de questões inexistente.' using errcode = '23503';
    end if;
    if parent_status <> 'ACTIVE' then
      raise exception 'Bateria anulada é terminal e não pode ter classificações alteradas.' using errcode = '23514';
    end if;

    select coalesce(sum(e.error_count), 0)
    into classified
    from public.question_batch_error_counts e
    where e.question_batch_id = new_batch_id;

    if tg_op = 'INSERT' then
      classified := classified + new.error_count;
    elsif tg_op = 'UPDATE' then
      if old_batch_id = new_batch_id then
        classified := classified - old.error_count + new.error_count;
      else
        classified := classified + new.error_count;
      end if;
    end if;

    if classified > allowed then
      raise exception 'A classificação excede o número de erros.' using errcode = '23514';
    end if;
  end if;

  if old_batch_id is not null and (tg_op = 'DELETE' or old_batch_id is distinct from new_batch_id) then
    select b.status
    into parent_status
    from public.question_batches b
    where b.id = old_batch_id;

    if not found then
      raise exception 'Bateria de questões inexistente.' using errcode = '23503';
    end if;
    if parent_status <> 'ACTIVE' then
      raise exception 'Bateria anulada é terminal e não pode ter classificações alteradas.' using errcode = '23514';
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger validate_question_batch_error_total before insert or update or delete on public.question_batch_error_counts for each row execute function public.validate_question_batch_error_total();

create or replace function public.save_question_batch(
  p_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid, p_study_date date, p_source_label text,
  p_total_count integer, p_correct_count integer, p_wrong_count integer, p_blank_count integer,
  p_first_seen_count integer, p_repeated_count integer, p_creation_operation_id uuid,
  p_error_counts jsonb default '[]'::jsonb, p_expected_updated_at timestamptz default null
) returns public.question_batches language plpgsql security invoker set search_path = '' as $$
declare result public.question_batches; server_now timestamptz := clock_timestamp(); entry jsonb;
begin
  if p_expected_updated_at is null then
    select * into result from public.question_batches where study_plan_id = p_study_plan_id and creation_operation_id = p_creation_operation_id;
    if found then return result; end if;

    if not exists (
      select 1 from public.study_plan_items i
      where i.id = p_study_plan_item_id and i.study_plan_id = p_study_plan_id and i.included_in_plan
    ) then
      raise exception 'O item deve estar incluído no plano para criar a bateria.' using errcode = '23514';
    end if;
  else
    select * into result from public.question_batches where id = p_id for update;
    if not found then raise exception 'Bateria não encontrada.' using errcode = 'P0002'; end if;
    if result.status <> 'ACTIVE' then raise exception 'Bateria anulada não pode ser editada.' using errcode = '23514'; end if;
    if result.updated_at <> p_expected_updated_at then raise exception 'A bateria foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
    if result.study_plan_id <> p_study_plan_id then raise exception 'Não é permitido mover a bateria entre planos.' using errcode = '23514'; end if;
    if not exists (
      select 1 from public.study_plan_items i
      where i.id = p_study_plan_item_id and i.study_plan_id = p_study_plan_id and i.included_in_plan
    ) then
      raise exception 'O item deve estar incluído no plano para editar a bateria.' using errcode = '23514';
    end if;
    delete from public.question_batch_error_counts where question_batch_id = p_id;
  end if;

  if jsonb_typeof(p_error_counts) <> 'array' then raise exception 'Classificações inválidas.' using errcode = '22023'; end if;

  if p_expected_updated_at is null then
    insert into public.question_batches (id, study_plan_id, study_plan_item_id, study_date, source_label, total_count, correct_count, wrong_count, blank_count, first_seen_count, repeated_count, creation_operation_id)
    values (p_id, p_study_plan_id, p_study_plan_item_id, p_study_date, btrim(p_source_label), p_total_count, p_correct_count, p_wrong_count, p_blank_count, p_first_seen_count, p_repeated_count, p_creation_operation_id) returning * into result;
  else
    update public.question_batches set study_plan_item_id = p_study_plan_item_id, study_date = p_study_date, source_label = btrim(p_source_label), total_count = p_total_count, correct_count = p_correct_count, wrong_count = p_wrong_count, blank_count = p_blank_count, first_seen_count = p_first_seen_count, repeated_count = p_repeated_count, updated_at = server_now
    where id = p_id returning * into result;
  end if;

  for entry in select value from jsonb_array_elements(p_error_counts) loop
    insert into public.question_batch_error_counts (question_batch_id, error_code, error_count, note, updated_at)
    values (result.id, entry->>'code', (entry->>'count')::integer, nullif(btrim(entry->>'note'), ''), server_now);
  end loop;
  return result;
exception when unique_violation then
  if p_expected_updated_at is null then
    select * into result from public.question_batches where study_plan_id = p_study_plan_id and creation_operation_id = p_creation_operation_id;
    if found then return result; end if;
  end if;
  raise;
end $$;

create or replace function public.void_question_batch(p_id uuid, p_expected_updated_at timestamptz)
returns public.question_batches language plpgsql security invoker set search_path = '' as $$
declare result public.question_batches;
begin
  select * into result from public.question_batches where id = p_id for update;
  if not found then raise exception 'Bateria não encontrada.' using errcode = 'P0002'; end if;
  if result.status = 'VOIDED' then return result; end if;
  if result.updated_at <> p_expected_updated_at then raise exception 'A bateria foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
  update public.question_batches set status = 'VOIDED', updated_at = clock_timestamp() where id = p_id returning * into result;
  return result;
end $$;

grant execute on function public.save_question_batch(uuid, uuid, uuid, date, text, integer, integer, integer, integer, integer, integer, uuid, jsonb, timestamptz) to authenticated;
grant execute on function public.void_question_batch(uuid, timestamptz) to authenticated;
