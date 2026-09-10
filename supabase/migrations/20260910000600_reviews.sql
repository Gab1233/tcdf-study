-- TCDF Study — Prompt 7, Lote B: revisões planejadas e seus resultados qualitativos.

create table public.reviews (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete restrict,
  source_study_session_id uuid references public.study_sessions(id) on delete restrict,
  source_question_batch_id uuid references public.question_batches(id) on delete restrict,
  rescheduled_from_review_id uuid unique references public.reviews(id) on delete restrict,
  scheduled_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED')),
  review_method text check (review_method is null or length(review_method) <= 200),
  result_kind text check (result_kind is null or result_kind in ('POOR', 'PARTIAL', 'GOOD', 'STRONG')),
  note text check (note is null or length(note) <= 2000),
  creation_operation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at_utc timestamptz,
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind = 'USER_DECLARED'),
  provenance_source_entity_id uuid,
  provenance_source_field text not null default 'review_form',
  provenance_methodology_version text not null default 'manual-review-v1',
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint review_completion_consistency check (
    (status = 'COMPLETED' and completed_at_utc is not null)
    or (status <> 'COMPLETED' and completed_at_utc is null)
  ),
  constraint review_result_only_when_completed check (
    status = 'COMPLETED' or (review_method is null and result_kind is null)
  ),
  constraint review_does_not_replace_itself check (rescheduled_from_review_id is null or rescheduled_from_review_id <> id)
);

create index reviews_plan_schedule_idx on public.reviews (study_plan_id, scheduled_date, created_at);
create index reviews_open_schedule_idx on public.reviews (study_plan_id, scheduled_date) where status = 'SCHEDULED';

alter table public.reviews enable row level security;
create policy reviews_select on public.reviews for select to authenticated
using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy reviews_insert on public.reviews for insert to authenticated
with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy reviews_update on public.reviews for update to authenticated
using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
grant select, insert, update on public.reviews to authenticated;

create or replace function public.validate_review_relations() returns trigger language plpgsql set search_path = '' as $$
declare item_plan uuid; item_included boolean; prior public.reviews;
begin
  select i.study_plan_id, i.included_in_plan into item_plan, item_included
  from public.study_plan_items i where i.id = new.study_plan_item_id;
  if item_plan is null or item_plan <> new.study_plan_id then
    raise exception 'O item deve pertencer ao mesmo plano da revisão.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and item_included is not true and new.rescheduled_from_review_id is null then
    raise exception 'O item deve estar incluído no plano para criar a revisão.' using errcode = '23514';
  end if;
  if new.source_study_session_id is not null and not exists (
    select 1 from public.study_sessions s where s.id = new.source_study_session_id and s.study_plan_id = new.study_plan_id
  ) then raise exception 'A sessão de origem deve pertencer ao mesmo plano.' using errcode = '23514'; end if;
  if new.source_question_batch_id is not null and not exists (
    select 1 from public.question_batches b where b.id = new.source_question_batch_id and b.study_plan_id = new.study_plan_id
  ) then raise exception 'A bateria de origem deve pertencer ao mesmo plano.' using errcode = '23514'; end if;
  if tg_op = 'UPDATE' then
    if old.status <> 'SCHEDULED' then raise exception 'Revisão terminal não pode ser alterada.' using errcode = '23514'; end if;
    if new.study_plan_id <> old.study_plan_id then raise exception 'Não é permitido mover revisão entre planos.' using errcode = '23514'; end if;
    if new.rescheduled_from_review_id is distinct from old.rescheduled_from_review_id then
      raise exception 'A relação histórica de reagendamento não pode ser alterada.' using errcode = '23514';
    end if;
    if new.study_plan_item_id is distinct from old.study_plan_item_id and item_included is not true then
      raise exception 'O novo item deve estar incluído no plano.' using errcode = '23514';
    end if;
  end if;
  if new.rescheduled_from_review_id is not null then
    select * into prior from public.reviews where id = new.rescheduled_from_review_id;
    if not found or prior.study_plan_id <> new.study_plan_id or prior.study_plan_item_id <> new.study_plan_item_id or prior.status <> 'RESCHEDULED' then
      raise exception 'A revisão anterior deve estar reagendada e manter plano e item.' using errcode = '23514';
    end if;
    if prior.rescheduled_from_review_id = new.id then raise exception 'Ciclo de reagendamento não permitido.' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger validate_review_relations before insert or update on public.reviews for each row execute function public.validate_review_relations();

-- Uma constraint comum não consegue exigir a linha sucessora porque ela é
-- inserida depois da atualização da original. O constraint trigger diferido
-- avalia o estado final da transação e mantém a RPC de reagendamento atômica.
create or replace function public.validate_rescheduled_review_has_successor() returns trigger language plpgsql set search_path = '' as $$
declare reviewed_id uuid; reviewed_status text; successor_count integer;
begin
  reviewed_id := new.id;
  select r.status into reviewed_status from public.reviews r where r.id = reviewed_id;
  if found and reviewed_status = 'RESCHEDULED' then
    select count(*) into successor_count from public.reviews r where r.rescheduled_from_review_id = reviewed_id;
    if successor_count <> 1 then
      raise exception 'Revisão reagendada deve possuir exatamente uma sucessora.' using errcode = '23514';
    end if;
  end if;
  return null;
end $$;
create constraint trigger validate_rescheduled_review_has_successor
after insert or update on public.reviews
deferrable initially deferred
for each row execute function public.validate_rescheduled_review_has_successor();

create or replace function public.save_review(
  p_id uuid, p_study_plan_id uuid, p_study_plan_item_id uuid, p_scheduled_date date,
  p_creation_operation_id uuid, p_source_study_session_id uuid default null,
  p_source_question_batch_id uuid default null, p_note text default null,
  p_expected_updated_at timestamptz default null
) returns public.reviews language plpgsql security invoker set search_path = '' as $$
declare result public.reviews;
begin
  if p_expected_updated_at is null then
    select * into result from public.reviews where study_plan_id = p_study_plan_id and creation_operation_id = p_creation_operation_id;
    if found then return result; end if;
    insert into public.reviews (id, study_plan_id, study_plan_item_id, source_study_session_id, source_question_batch_id, scheduled_date, note, creation_operation_id)
    values (p_id, p_study_plan_id, p_study_plan_item_id, p_source_study_session_id, p_source_question_batch_id, p_scheduled_date, nullif(btrim(p_note), ''), p_creation_operation_id)
    returning * into result;
  else
    select * into result from public.reviews where id = p_id for update;
    if not found then raise exception 'Revisão não encontrada.' using errcode = 'P0002'; end if;
    if result.status <> 'SCHEDULED' then raise exception 'Somente revisão agendada pode ser editada.' using errcode = '23514'; end if;
    if result.updated_at <> p_expected_updated_at then raise exception 'A revisão foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
    if result.study_plan_id <> p_study_plan_id then raise exception 'Não é permitido mover revisão entre planos.' using errcode = '23514'; end if;
    update public.reviews set study_plan_item_id = p_study_plan_item_id, source_study_session_id = p_source_study_session_id,
      source_question_batch_id = p_source_question_batch_id, scheduled_date = p_scheduled_date,
      note = nullif(btrim(p_note), ''), updated_at = clock_timestamp()
    where id = p_id returning * into result;
  end if;
  return result;
exception when unique_violation then
  if p_expected_updated_at is null then
    select * into result from public.reviews where study_plan_id = p_study_plan_id and creation_operation_id = p_creation_operation_id;
    if found then return result; end if;
  end if;
  raise;
end $$;

create or replace function public.complete_review(p_id uuid, p_expected_updated_at timestamptz, p_review_method text default null, p_result_kind text default null, p_note text default null)
returns public.reviews language plpgsql security invoker set search_path = '' as $$
declare result public.reviews;
begin
  select * into result from public.reviews where id = p_id for update;
  if not found then raise exception 'Revisão não encontrada.' using errcode = 'P0002'; end if;
  if result.status <> 'SCHEDULED' then raise exception 'Somente revisão agendada pode ser concluída.' using errcode = '23514'; end if;
  if result.updated_at <> p_expected_updated_at then raise exception 'A revisão foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
  update public.reviews set status = 'COMPLETED', completed_at_utc = clock_timestamp(), review_method = nullif(btrim(p_review_method), ''),
    result_kind = p_result_kind, note = nullif(btrim(p_note), ''), updated_at = clock_timestamp()
  where id = p_id returning * into result;
  return result;
end $$;

create or replace function public.cancel_review(p_id uuid, p_expected_updated_at timestamptz)
returns public.reviews language plpgsql security invoker set search_path = '' as $$
declare result public.reviews;
begin
  select * into result from public.reviews where id = p_id for update;
  if not found then raise exception 'Revisão não encontrada.' using errcode = 'P0002'; end if;
  if result.status <> 'SCHEDULED' then raise exception 'Somente revisão agendada pode ser cancelada.' using errcode = '23514'; end if;
  if result.updated_at <> p_expected_updated_at then raise exception 'A revisão foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
  update public.reviews set status = 'CANCELLED', updated_at = clock_timestamp() where id = p_id returning * into result;
  return result;
end $$;

create or replace function public.reschedule_review(p_id uuid, p_expected_updated_at timestamptz, p_new_id uuid, p_new_creation_operation_id uuid, p_new_scheduled_date date)
returns public.reviews language plpgsql security invoker set search_path = '' as $$
declare original public.reviews; result public.reviews;
begin
  select * into result from public.reviews where study_plan_id = (select study_plan_id from public.reviews where id = p_id) and creation_operation_id = p_new_creation_operation_id;
  if found then return result; end if;
  select * into original from public.reviews where id = p_id for update;
  if not found then raise exception 'Revisão não encontrada.' using errcode = 'P0002'; end if;
  if original.status <> 'SCHEDULED' then raise exception 'Somente revisão agendada pode ser reagendada.' using errcode = '23514'; end if;
  if original.updated_at <> p_expected_updated_at then raise exception 'A revisão foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode = '40001'; end if;
  update public.reviews set status = 'RESCHEDULED', updated_at = clock_timestamp() where id = p_id returning * into original;
  insert into public.reviews (id, study_plan_id, study_plan_item_id, source_study_session_id, source_question_batch_id,
    rescheduled_from_review_id, scheduled_date, note, creation_operation_id, provenance_source_field)
  values (p_new_id, original.study_plan_id, original.study_plan_item_id, original.source_study_session_id, original.source_question_batch_id,
    original.id, p_new_scheduled_date, original.note, p_new_creation_operation_id, 'review_reschedule') returning * into result;
  return result;
exception when unique_violation then
  select * into result from public.reviews where study_plan_id = original.study_plan_id and creation_operation_id = p_new_creation_operation_id;
  if found then return result; end if;
  raise;
end $$;

grant execute on function public.save_review(uuid, uuid, uuid, date, uuid, uuid, uuid, text, timestamptz) to authenticated;
grant execute on function public.complete_review(uuid, timestamptz, text, text, text) to authenticated;
grant execute on function public.cancel_review(uuid, timestamptz) to authenticated;
grant execute on function public.reschedule_review(uuid, timestamptz, uuid, uuid, date) to authenticated;
