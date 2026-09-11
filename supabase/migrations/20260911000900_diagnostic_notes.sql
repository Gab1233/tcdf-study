create table public.diagnostic_notes (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  difficulties text not null default '' check (char_length(difficulties) <= 8000),
  adjustments text not null default '' check (char_length(adjustments) <= 8000),
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind = 'USER_DECLARED'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_operation_id uuid not null,
  constraint diagnostic_notes_valid_period check (period_start <= period_end),
  unique (study_plan_id, period_start, period_end, time_zone)
);

create table public.diagnostic_note_operations (
  operation_id uuid primary key,
  diagnostic_note_id uuid not null references public.diagnostic_notes(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.diagnostic_notes enable row level security;
alter table public.diagnostic_note_operations enable row level security;
create policy diagnostic_notes_owner on public.diagnostic_notes for all to authenticated
  using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
grant select, insert, update on public.diagnostic_notes to authenticated;
create policy diagnostic_note_operations_owner on public.diagnostic_note_operations for all to authenticated
  using (exists(select 1 from public.diagnostic_notes n join public.study_plans p on p.id=n.study_plan_id where n.id=diagnostic_note_id and p.user_id=(select auth.uid())))
  with check (exists(select 1 from public.diagnostic_notes n join public.study_plans p on p.id=n.study_plan_id where n.id=diagnostic_note_id and p.user_id=(select auth.uid())));
grant select, insert on public.diagnostic_note_operations to authenticated;

create function public.save_diagnostic_note(
  p_id uuid, p_study_plan_id uuid, p_period_start date, p_period_end date,
  p_time_zone text, p_difficulties text, p_adjustments text, p_operation_id uuid,
  p_expected_updated_at timestamptz default null
) returns public.diagnostic_notes language plpgsql security invoker set search_path = '' as $$
declare r public.diagnostic_notes;
begin
  if p_period_start > p_period_end or p_time_zone <> 'America/Fortaleza'
     or char_length(p_difficulties) > 8000 or char_length(p_adjustments) > 8000 then
    raise exception 'Dados de anotação inválidos.' using errcode = '22023';
  end if;
  select n.* into r from public.diagnostic_note_operations o join public.diagnostic_notes n on n.id=o.diagnostic_note_id where o.operation_id=p_operation_id;
  if found then return r; end if;
  select * into r from public.diagnostic_notes
    where study_plan_id=p_study_plan_id and period_start=p_period_start
      and period_end=p_period_end and time_zone=p_time_zone for update;
  if found then
    if exists(select 1 from public.diagnostic_note_operations where operation_id=p_operation_id and diagnostic_note_id=r.id) then return r; end if;
    if p_expected_updated_at is null or r.updated_at <> p_expected_updated_at then
      raise exception 'Anotação alterada em outro cliente.' using errcode = '40001';
    end if;
    update public.diagnostic_notes set difficulties=p_difficulties, adjustments=p_adjustments,
      updated_at=clock_timestamp(),last_operation_id=p_operation_id where id=r.id returning * into r;
  else
    insert into public.diagnostic_notes(id,study_plan_id,period_start,period_end,time_zone,difficulties,adjustments,last_operation_id)
      values(p_id,p_study_plan_id,p_period_start,p_period_end,p_time_zone,p_difficulties,p_adjustments,p_operation_id)
      on conflict(study_plan_id,period_start,period_end,time_zone) do nothing returning * into r;
    if not found then
      select n.* into r from public.diagnostic_note_operations o join public.diagnostic_notes n on n.id=o.diagnostic_note_id where o.operation_id=p_operation_id;
      if found then return r; end if;
      raise exception 'Anotação criada em outro cliente; recarregue e tente novamente.' using errcode='40001';
    end if;
  end if;
  insert into public.diagnostic_note_operations(operation_id,diagnostic_note_id) values(p_operation_id,r.id);
  return r;
end $$;
grant execute on function public.save_diagnostic_note(uuid,uuid,date,date,text,text,text,uuid,timestamptz) to authenticated;
