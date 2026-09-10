-- TCDF Study — Prompt 7, Lote C: simulados e práticas discursivas observadas.

create table public.mock_exams (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  exam_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  mode text not null check (mode in ('FULL', 'PARTIAL')),
  title text check (title is null or length(title) <= 200),
  source_label text check (source_label is null or length(source_label) <= 200),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  p1_total integer not null, p1_correct integer not null, p1_wrong integer not null, p1_blank integer not null,
  p2_total integer not null, p2_correct integer not null, p2_wrong integer not null, p2_blank integer not null,
  p3_total integer not null, p3_correct integer not null, p3_wrong integer not null, p3_blank integer not null,
  note text check (note is null or length(note) <= 2000),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'VOIDED')),
  creation_operation_id uuid not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind = 'USER_DECLARED'),
  provenance_source_entity_id uuid, provenance_source_field text not null default 'mock_exam_form',
  provenance_methodology_version text not null default 'manual-mock-exam-v1', provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint mock_exam_nonnegative check (p1_total >= 0 and p1_correct >= 0 and p1_wrong >= 0 and p1_blank >= 0 and p2_total >= 0 and p2_correct >= 0 and p2_wrong >= 0 and p2_blank >= 0 and p3_total >= 0 and p3_correct >= 0 and p3_wrong >= 0 and p3_blank >= 0),
  constraint mock_exam_section_sums check (p1_correct + p1_wrong + p1_blank = p1_total and p2_correct + p2_wrong + p2_blank = p2_total and p3_correct + p3_wrong + p3_blank = p3_total),
  constraint mock_exam_official_limits check ((mode = 'FULL' and p1_total = 35 and p2_total = 45 and p3_total = 70) or (mode = 'PARTIAL' and p1_total between 0 and 35 and p2_total between 0 and 45 and p3_total between 0 and 70 and p1_total + p2_total + p3_total > 0))
);

create table public.essay_practices (
  id uuid primary key,
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  study_plan_item_id uuid references public.study_plan_items(id) on delete restrict,
  practice_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  practice_kind text not null check (practice_kind in ('DISCURSIVE_QUESTION', 'TECHNICAL_INFORMATION')),
  theme text not null check (length(btrim(theme)) between 1 and 300),
  prompt text check (prompt is null or length(prompt) <= 10000), source_label text check (source_label is null or length(source_label) <= 200),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0), line_count integer check (line_count is null or line_count > 0),
  score_value numeric, score_max numeric, correction_source_label text check (correction_source_label is null or length(correction_source_label) <= 200),
  note text check (note is null or length(note) <= 2000), status text not null default 'ACTIVE' check (status in ('ACTIVE', 'VOIDED')),
  creation_operation_id uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  provenance_kind text not null default 'USER_DECLARED' check (provenance_kind = 'USER_DECLARED'),
  provenance_source_entity_id uuid, provenance_source_field text not null default 'essay_practice_form',
  provenance_methodology_version text not null default 'manual-essay-practice-v1', provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, creation_operation_id),
  constraint essay_score_consistency check (
    (score_value is null and score_max is null)
    or (
      score_value is not null and score_max is not null
      and score_max > 0 and score_value >= 0 and score_value <= score_max
      and correction_source_label is not null
      and length(btrim(correction_source_label)) > 0
    )
  )
);

create index mock_exams_plan_date_idx on public.mock_exams (study_plan_id, exam_date desc, created_at desc);
create index essay_practices_plan_date_idx on public.essay_practices (study_plan_id, practice_date desc, created_at desc);

alter table public.mock_exams enable row level security;
alter table public.essay_practices enable row level security;
create policy mock_exams_select on public.mock_exams for select to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy mock_exams_insert on public.mock_exams for insert to authenticated with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy mock_exams_update on public.mock_exams for update to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))) with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy essays_select on public.essay_practices for select to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy essays_insert on public.essay_practices for insert to authenticated with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
create policy essays_update on public.essay_practices for update to authenticated using (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))) with check (exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid())));
grant select, insert, update on public.mock_exams, public.essay_practices to authenticated;

create or replace function public.validate_observed_fact_update() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'VOIDED' then raise exception 'Registro anulado é terminal.' using errcode = '23514'; end if;
  if new.study_plan_id is distinct from old.study_plan_id
    or new.creation_operation_id is distinct from old.creation_operation_id
    or new.created_at is distinct from old.created_at
    or new.provenance_kind is distinct from old.provenance_kind
    or new.provenance_source_entity_id is distinct from old.provenance_source_entity_id
    or new.provenance_source_field is distinct from old.provenance_source_field
    or new.provenance_methodology_version is distinct from old.provenance_methodology_version
    or new.provenance_recorded_at is distinct from old.provenance_recorded_at
  then raise exception 'Metadados de criação e proveniência são imutáveis.' using errcode = '23514'; end if;
  if new.status = 'VOIDED'
    and (to_jsonb(new) - array['status', 'updated_at']) is distinct from (to_jsonb(old) - array['status', 'updated_at'])
  then raise exception 'A anulação não pode alterar o fato observado.' using errcode = '23514'; end if;
  return new;
end $$;
create trigger validate_mock_exam_update before update on public.mock_exams for each row execute function public.validate_observed_fact_update();
create trigger validate_essay_update before update on public.essay_practices for each row execute function public.validate_observed_fact_update();

create or replace function public.validate_essay_item() returns trigger language plpgsql set search_path = '' as $$
declare item_plan uuid; item_included boolean;
begin
  if new.study_plan_item_id is null then return new; end if;
  select i.study_plan_id, i.included_in_plan into item_plan, item_included from public.study_plan_items i where i.id = new.study_plan_item_id;
  if item_plan is null or item_plan <> new.study_plan_id then raise exception 'O item deve pertencer ao mesmo plano.' using errcode = '23514'; end if;
  if (tg_op = 'INSERT' or new.study_plan_item_id is distinct from old.study_plan_item_id) and item_included is not true then raise exception 'O item selecionado deve estar incluído no plano.' using errcode = '23514'; end if;
  return new;
end $$;
create trigger validate_essay_item before insert or update on public.essay_practices for each row execute function public.validate_essay_item();

create or replace function public.save_mock_exam(p_id uuid, p_study_plan_id uuid, p_exam_date date, p_mode text, p_title text, p_source_label text, p_duration_seconds integer, p_p1_total integer, p_p1_correct integer, p_p1_wrong integer, p_p1_blank integer, p_p2_total integer, p_p2_correct integer, p_p2_wrong integer, p_p2_blank integer, p_p3_total integer, p_p3_correct integer, p_p3_wrong integer, p_p3_blank integer, p_note text, p_creation_operation_id uuid, p_expected_updated_at timestamptz default null)
returns public.mock_exams language plpgsql security invoker set search_path = '' as $$
declare result public.mock_exams;
begin
  if p_expected_updated_at is null then
    select * into result from public.mock_exams where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id; if found then return result; end if;
    insert into public.mock_exams(id,study_plan_id,exam_date,mode,title,source_label,duration_seconds,p1_total,p1_correct,p1_wrong,p1_blank,p2_total,p2_correct,p2_wrong,p2_blank,p3_total,p3_correct,p3_wrong,p3_blank,note,creation_operation_id)
    values(p_id,p_study_plan_id,p_exam_date,p_mode,nullif(btrim(p_title),''),nullif(btrim(p_source_label),''),p_duration_seconds,p_p1_total,p_p1_correct,p_p1_wrong,p_p1_blank,p_p2_total,p_p2_correct,p_p2_wrong,p_p2_blank,p_p3_total,p_p3_correct,p_p3_wrong,p_p3_blank,nullif(btrim(p_note),''),p_creation_operation_id) returning * into result;
  else
    select * into result from public.mock_exams where id=p_id for update;
    if not found then raise exception 'Simulado não encontrado.' using errcode='P0002'; end if;
    if result.status <> 'ACTIVE' then raise exception 'Somente simulado ativo pode ser editado.' using errcode='23514'; end if;
    if result.updated_at <> p_expected_updated_at then raise exception 'O simulado foi alterado em outro dispositivo. Atualize e tente novamente.' using errcode='40001'; end if;
    update public.mock_exams set exam_date=p_exam_date,mode=p_mode,title=nullif(btrim(p_title),''),source_label=nullif(btrim(p_source_label),''),duration_seconds=p_duration_seconds,p1_total=p_p1_total,p1_correct=p_p1_correct,p1_wrong=p_p1_wrong,p1_blank=p_p1_blank,p2_total=p_p2_total,p2_correct=p_p2_correct,p2_wrong=p_p2_wrong,p2_blank=p_p2_blank,p3_total=p_p3_total,p3_correct=p_p3_correct,p3_wrong=p_p3_wrong,p3_blank=p_p3_blank,note=nullif(btrim(p_note),''),updated_at=clock_timestamp() where id=p_id returning * into result;
  end if; return result;
exception when unique_violation then select * into result from public.mock_exams where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id; if found and p_expected_updated_at is null then return result; end if; raise;
end $$;

create or replace function public.void_mock_exam(p_id uuid,p_expected_updated_at timestamptz) returns public.mock_exams language plpgsql security invoker set search_path='' as $$
declare result public.mock_exams; begin select * into result from public.mock_exams where id=p_id for update; if not found then raise exception 'Simulado não encontrado.' using errcode='P0002'; end if; if result.status = 'VOIDED' then return result; end if; if result.updated_at <> p_expected_updated_at then raise exception 'O simulado foi alterado em outro dispositivo. Atualize e tente novamente.' using errcode='40001'; end if; update public.mock_exams set status='VOIDED',updated_at=clock_timestamp() where id=p_id returning * into result; return result; end $$;

create or replace function public.save_essay_practice(p_id uuid,p_study_plan_id uuid,p_study_plan_item_id uuid,p_practice_date date,p_practice_kind text,p_theme text,p_prompt text,p_source_label text,p_duration_seconds integer,p_line_count integer,p_score_value numeric,p_score_max numeric,p_correction_source_label text,p_note text,p_creation_operation_id uuid,p_expected_updated_at timestamptz default null)
returns public.essay_practices language plpgsql security invoker set search_path='' as $$
declare result public.essay_practices;
begin
 if p_expected_updated_at is null then
  select * into result from public.essay_practices where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id; if found then return result; end if;
  insert into public.essay_practices(id,study_plan_id,study_plan_item_id,practice_date,practice_kind,theme,prompt,source_label,duration_seconds,line_count,score_value,score_max,correction_source_label,note,creation_operation_id) values(p_id,p_study_plan_id,p_study_plan_item_id,p_practice_date,p_practice_kind,btrim(p_theme),nullif(btrim(p_prompt),''),nullif(btrim(p_source_label),''),p_duration_seconds,p_line_count,p_score_value,p_score_max,nullif(btrim(p_correction_source_label),''),nullif(btrim(p_note),''),p_creation_operation_id) returning * into result;
 else
  select * into result from public.essay_practices where id=p_id for update; if not found then raise exception 'Prática não encontrada.' using errcode='P0002'; end if; if result.status <> 'ACTIVE' then raise exception 'Somente prática ativa pode ser editada.' using errcode='23514'; end if; if result.updated_at <> p_expected_updated_at then raise exception 'A prática foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode='40001'; end if;
  update public.essay_practices set study_plan_item_id=p_study_plan_item_id,practice_date=p_practice_date,practice_kind=p_practice_kind,theme=btrim(p_theme),prompt=nullif(btrim(p_prompt),''),source_label=nullif(btrim(p_source_label),''),duration_seconds=p_duration_seconds,line_count=p_line_count,score_value=p_score_value,score_max=p_score_max,correction_source_label=nullif(btrim(p_correction_source_label),''),note=nullif(btrim(p_note),''),updated_at=clock_timestamp() where id=p_id returning * into result;
 end if; return result;
exception when unique_violation then select * into result from public.essay_practices where study_plan_id=p_study_plan_id and creation_operation_id=p_creation_operation_id; if found and p_expected_updated_at is null then return result; end if; raise;
end $$;

create or replace function public.void_essay_practice(p_id uuid,p_expected_updated_at timestamptz) returns public.essay_practices language plpgsql security invoker set search_path='' as $$
declare result public.essay_practices; begin select * into result from public.essay_practices where id=p_id for update; if not found then raise exception 'Prática não encontrada.' using errcode='P0002'; end if; if result.status = 'VOIDED' then return result; end if; if result.updated_at <> p_expected_updated_at then raise exception 'A prática foi alterada em outro dispositivo. Atualize e tente novamente.' using errcode='40001'; end if; update public.essay_practices set status='VOIDED',updated_at=clock_timestamp() where id=p_id returning * into result; return result; end $$;

grant execute on function public.save_mock_exam(uuid,uuid,date,text,text,text,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,text,uuid,timestamptz) to authenticated;
grant execute on function public.void_mock_exam(uuid,timestamptz) to authenticated;
grant execute on function public.save_essay_practice(uuid,uuid,uuid,date,text,text,text,text,integer,integer,numeric,numeric,text,text,uuid,timestamptz) to authenticated;
grant execute on function public.void_essay_practice(uuid,timestamptz) to authenticated;
