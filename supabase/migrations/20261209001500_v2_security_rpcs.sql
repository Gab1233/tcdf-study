-- v2: blindagem cross-tenant em spaced_reviews, imutabilidade de dono e RPCs transacionais.
begin;

-- Impede apontar previous_id ou source_study_log_id para registros de outro usuário/concurso
-- (evita oráculo de UUID e DoS pela restrição UNIQUE de previous_id), e trava troca de dono.
create function public.v2_spaced_reviews_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  ref_user uuid;
  ref_contest text;
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id or new.contest_id is distinct from old.contest_id then
      raise exception 'Usuário ou concurso não pode ser alterado.' using errcode = '42501';
    end if;
  end if;

  if new.previous_id is not null and (tg_op = 'INSERT' or new.previous_id is distinct from old.previous_id) then
    select r.user_id, r.contest_id
      into ref_user, ref_contest
      from public.spaced_reviews r
      where r.id = new.previous_id;
    if ref_user is null or ref_user <> new.user_id or ref_contest <> new.contest_id then
      raise exception 'Revisão anterior não encontrada.' using errcode = '23503';
    end if;
  end if;

  if new.source_study_log_id is not null and (tg_op = 'INSERT' or new.source_study_log_id is distinct from old.source_study_log_id) then
    select s.user_id, s.contest_id
      into ref_user, ref_contest
      from public.study_logs s
      where s.id = new.source_study_log_id;
    if ref_user is null or ref_user <> new.user_id or ref_contest <> new.contest_id then
      raise exception 'Estudo de origem não encontrado.' using errcode = '23503';
    end if;
  end if;

  return new;
end $$;

create trigger spaced_reviews_guard
  before insert or update on public.spaced_reviews
  for each row execute function public.v2_spaced_reviews_guard();

-- Impede trocar user_id ou contest_id após a criação em study_logs e question_logs.
create function public.v2_immutable_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.contest_id is distinct from old.contest_id then
    raise exception 'Usuário ou concurso não pode ser alterado.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger study_logs_immutable_owner
  before update on public.study_logs
  for each row execute function public.v2_immutable_owner();

create trigger question_logs_immutable_owner
  before update on public.question_logs
  for each row execute function public.v2_immutable_owner();

-- RPC atômica: registra estudo, lotes, situação do edital e primeiras revisões (D1).
create function public.v2_register_study(
  p_contest_id text,
  p_study jsonb,
  p_lots jsonb,
  p_statuses jsonb,
  p_first_interval integer
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_refs text[];
  v_study public.study_logs%rowtype;
  v_lots jsonb := '[]'::jsonb;
  v_reviews jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Sessão inválida ou expirada.' using errcode = '42501';
  end if;

  select coalesce(array_agg(x), '{}'::text[])
    into v_refs
    from jsonb_array_elements_text(coalesce(p_study->'subtopic_refs', '[]'::jsonb)) as x;

  insert into public.study_logs (
    user_id, contest_id, study_date, frente_id, topic_ref, subtopic_refs, minutes, activity, extra, notes
  )
  values (
    v_uid,
    p_contest_id,
    (p_study->>'study_date')::date,
    p_study->>'frente_id',
    nullif(p_study->>'topic_ref', ''),
    v_refs,
    (p_study->>'minutes')::integer,
    p_study->>'activity',
    coalesce((p_study->>'extra')::boolean, false),
    p_study->>'notes'
  )
  returning * into v_study;

  if jsonb_typeof(p_lots) = 'array' and jsonb_array_length(p_lots) > 0 then
    with ins as (
      insert into public.question_logs (
        user_id, contest_id, study_log_id, subtopic_ref, origin, correct, wrong, blank, source
      )
      select
        v_uid,
        p_contest_id,
        v_study.id,
        nullif(elem->>'subtopic_ref', ''),
        elem->>'origin',
        coalesce((elem->>'correct')::integer, 0),
        coalesce((elem->>'wrong')::integer, 0),
        coalesce((elem->>'blank')::integer, 0),
        elem->>'source'
      from jsonb_array_elements(p_lots) as elem
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(ins) order by ins.created_at, ins.id), '[]'::jsonb)
      into v_lots from ins;
  end if;

  if jsonb_typeof(p_statuses) = 'object' and exists (select 1 from jsonb_each_text(p_statuses)) then
    insert into public.edital_progress (user_id, contest_id, subtopic_ref, status, marked_at)
    select v_uid, p_contest_id, t.k, t.v, now()
    from jsonb_each_text(p_statuses) as t(k, v)
    on conflict (user_id, contest_id, subtopic_ref)
    do update set status = excluded.status, marked_at = excluded.marked_at;
  end if;

  if v_study.activity <> 'REVISAO_LIVRE' and coalesce(array_length(v_study.subtopic_refs, 1), 0) > 0 then
    with refs as (
      select distinct unnest(v_study.subtopic_refs) as subtopic_ref
    ),
    ins as (
      insert into public.spaced_reviews (
        user_id, contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id
      )
      select
        v_uid,
        p_contest_id,
        v_study.frente_id,
        r.subtopic_ref,
        p_first_interval,
        v_study.study_date + p_first_interval,
        v_study.id
      from refs r
      where not exists (
        select 1 from public.spaced_reviews sr
        where sr.user_id = v_uid and sr.contest_id = p_contest_id and sr.subtopic_ref = r.subtopic_ref
      )
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_reviews from ins;
  end if;

  return jsonb_build_object('study', to_jsonb(v_study), 'lots', v_lots, 'reviews', v_reviews);
end $$;

-- RPC atômica: edita estudo, substitui lotes, atualiza/remove situação e cria D1 para novos subtópicos.
create function public.v2_edit_study(
  p_contest_id text,
  p_study_id uuid,
  p_study jsonb,
  p_lots jsonb,
  p_statuses jsonb,
  p_cleared_refs text[],
  p_first_interval integer
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_refs text[];
  v_study public.study_logs%rowtype;
  v_lots jsonb := '[]'::jsonb;
  v_reviews jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Sessão inválida ou expirada.' using errcode = '42501';
  end if;

  select coalesce(array_agg(x), '{}'::text[])
    into v_refs
    from jsonb_array_elements_text(coalesce(p_study->'subtopic_refs', '[]'::jsonb)) as x;

  update public.study_logs
     set study_date = (p_study->>'study_date')::date,
         frente_id = p_study->>'frente_id',
         topic_ref = nullif(p_study->>'topic_ref', ''),
         subtopic_refs = v_refs,
         minutes = (p_study->>'minutes')::integer,
         activity = p_study->>'activity',
         extra = coalesce((p_study->>'extra')::boolean, false),
         notes = p_study->>'notes'
   where id = p_study_id and user_id = v_uid and contest_id = p_contest_id
   returning * into v_study;

  if v_study.id is null then
    raise exception 'Estudo não encontrado para edição.' using errcode = 'P0002';
  end if;

  delete from public.question_logs
   where study_log_id = p_study_id and user_id = v_uid and contest_id = p_contest_id;

  if jsonb_typeof(p_lots) = 'array' and jsonb_array_length(p_lots) > 0 then
    with ins as (
      insert into public.question_logs (
        user_id, contest_id, study_log_id, subtopic_ref, origin, correct, wrong, blank, source
      )
      select
        v_uid,
        p_contest_id,
        p_study_id,
        nullif(elem->>'subtopic_ref', ''),
        elem->>'origin',
        coalesce((elem->>'correct')::integer, 0),
        coalesce((elem->>'wrong')::integer, 0),
        coalesce((elem->>'blank')::integer, 0),
        elem->>'source'
      from jsonb_array_elements(p_lots) as elem
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(ins) order by ins.created_at, ins.id), '[]'::jsonb)
      into v_lots from ins;
  end if;

  if jsonb_typeof(p_statuses) = 'object' and exists (select 1 from jsonb_each_text(p_statuses)) then
    insert into public.edital_progress (user_id, contest_id, subtopic_ref, status, marked_at)
    select v_uid, p_contest_id, t.k, t.v, now()
    from jsonb_each_text(p_statuses) as t(k, v)
    on conflict (user_id, contest_id, subtopic_ref)
    do update set status = excluded.status, marked_at = excluded.marked_at;
  end if;

  if coalesce(array_length(p_cleared_refs, 1), 0) > 0 then
    delete from public.edital_progress
     where user_id = v_uid and contest_id = p_contest_id and subtopic_ref = any(p_cleared_refs);
  end if;

  if v_study.activity <> 'REVISAO_LIVRE' and coalesce(array_length(v_study.subtopic_refs, 1), 0) > 0 then
    with refs as (
      select distinct unnest(v_study.subtopic_refs) as subtopic_ref
    ),
    ins as (
      insert into public.spaced_reviews (
        user_id, contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id
      )
      select
        v_uid,
        p_contest_id,
        v_study.frente_id,
        r.subtopic_ref,
        p_first_interval,
        v_study.study_date + p_first_interval,
        v_study.id
      from refs r
      where not exists (
        select 1 from public.spaced_reviews sr
        where sr.user_id = v_uid and sr.contest_id = p_contest_id and sr.subtopic_ref = r.subtopic_ref
      )
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_reviews from ins;
  end if;

  return jsonb_build_object('study', to_jsonb(v_study), 'lots', v_lots, 'reviews', v_reviews);
end $$;

-- RPC atômica: conclui revisão, salva lotes dela e cria a próxima revisão da cadeia.
create function public.v2_complete_review(
  p_contest_id text,
  p_review_id uuid,
  p_done_on date,
  p_minutes integer,
  p_mode text,
  p_explained boolean,
  p_rating text,
  p_notes text,
  p_lots jsonb,
  p_next_interval integer,
  p_next_due_on date
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_done public.spaced_reviews%rowtype;
  v_lots jsonb := '[]'::jsonb;
  v_next public.spaced_reviews%rowtype;
  v_has_next boolean := false;
begin
  if v_uid is null then
    raise exception 'Sessão inválida ou expirada.' using errcode = '42501';
  end if;

  update public.spaced_reviews
     set done_on = p_done_on,
         minutes = p_minutes,
         mode = p_mode,
         explained = p_explained,
         rating = p_rating,
         notes = p_notes
   where id = p_review_id
     and user_id = v_uid
     and contest_id = p_contest_id
     and done_on is null
   returning * into v_done;

  if v_done.id is null then
    raise exception 'Esta revisão já foi registrada ou não existe mais.' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_lots) = 'array' and jsonb_array_length(p_lots) > 0 then
    with ins as (
      insert into public.question_logs (
        user_id, contest_id, review_id, subtopic_ref, origin, correct, wrong, blank, source
      )
      select
        v_uid,
        p_contest_id,
        v_done.id,
        nullif(elem->>'subtopic_ref', ''),
        elem->>'origin',
        coalesce((elem->>'correct')::integer, 0),
        coalesce((elem->>'wrong')::integer, 0),
        coalesce((elem->>'blank')::integer, 0),
        elem->>'source'
      from jsonb_array_elements(p_lots) as elem
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(ins) order by ins.created_at, ins.id), '[]'::jsonb)
      into v_lots from ins;
  end if;

  if p_next_interval is not null then
    insert into public.spaced_reviews (
      user_id, contest_id, frente_id, subtopic_ref, interval_days, due_on, previous_id, source_study_log_id
    )
    values (
      v_uid,
      p_contest_id,
      v_done.frente_id,
      v_done.subtopic_ref,
      p_next_interval,
      coalesce(p_next_due_on, p_done_on + p_next_interval),
      v_done.id,
      v_done.source_study_log_id
    )
    returning * into v_next;
    v_has_next := true;
  end if;

  return jsonb_build_object(
    'review', to_jsonb(v_done),
    'lots', v_lots,
    'next', case when v_has_next then to_jsonb(v_next) else null end
  );
end $$;

revoke all on function public.v2_spaced_reviews_guard() from public, anon;
revoke all on function public.v2_immutable_owner() from public, anon;
revoke all on function public.v2_register_study(text, jsonb, jsonb, jsonb, integer) from public, anon;
revoke all on function public.v2_edit_study(text, uuid, jsonb, jsonb, jsonb, text[], integer) from public, anon;
revoke all on function public.v2_complete_review(text, uuid, date, integer, text, boolean, text, text, jsonb, integer, date) from public, anon;

grant execute on function public.v2_register_study(text, jsonb, jsonb, jsonb, integer) to authenticated;
grant execute on function public.v2_edit_study(text, uuid, jsonb, jsonb, jsonb, text[], integer) to authenticated;
grant execute on function public.v2_complete_review(text, uuid, date, integer, text, boolean, text, text, jsonb, integer, date) to authenticated;

commit;
