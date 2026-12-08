-- v2: banco enxuto dos registros de estudo (docs/v2/PLANO.md, etapa 6).
--
-- Só ACRESCENTA tabelas: nenhuma tabela antiga (TCE-GO) é alterada ou apagada aqui.
-- Edital, frentes, ciclo e metas iniciais vivem no app (src/contests/<id>/); o banco guarda
-- só os seus registros. Toda tabela tem user_id + contest_id e RLS "só as minhas linhas".
-- Três nomes do PLANO já existiam no banco antigo, por isso mudaram:
-- study_sessions -> study_logs, reviews -> spaced_reviews, mock_exams -> practice_exams.

begin;

create function public.v2_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Folga ou plantão de cada dia, com a variante A/B.
create table public.day_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  day date not null,
  kind text not null check (kind in ('FOLGA', 'PLANTAO')),
  variant text not null check (variant in ('A', 'B')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, contest_id, day)
);

-- Registrar > Estudo. Um registro cobre um tópico e um ou mais subtópicos.
create table public.study_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  study_date date not null,
  frente_id text not null check (length(frente_id) between 1 and 64),
  topic_ref text check (length(topic_ref) between 1 and 64),
  subtopic_refs text[] not null default '{}' check (cardinality(subtopic_refs) <= 100),
  minutes integer not null check (minutes between 1 and 1440),
  activity text not null check (activity in ('TEORIA', 'QUESTOES', 'REVISAO_LIVRE', 'MISTO')),
  extra boolean not null default false,
  notes text check (length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index study_logs_period on public.study_logs (user_id, contest_id, study_date);

-- Fila de revisões espaçadas (D1, D3, D7, D14, D30) por subtópico. Pendente = done_on nulo.
-- A revisão seguinte aponta para a anterior em previous_id.
create table public.spaced_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  frente_id text not null check (length(frente_id) between 1 and 64),
  subtopic_ref text not null check (length(subtopic_ref) between 1 and 64),
  interval_days integer not null check (interval_days between 1 and 365),
  due_on date not null,
  previous_id uuid unique references public.spaced_reviews (id) on delete set null,
  source_study_log_id uuid references public.study_logs (id) on delete set null,
  done_on date,
  minutes integer check (minutes between 0 and 1440),
  mode text check (mode in ('MEMORIA', 'QUESTOES', 'AUDIO')),
  explained boolean,
  rating text check (rating in ('FRACO', 'PARCIAL', 'BOM', 'FORTE')),
  notes text check (length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint spaced_reviews_done_fields check (
    (done_on is null and mode is null and rating is null)
    or (done_on is not null and mode is not null and rating is not null)
  )
);
create unique index spaced_reviews_one_pending
  on public.spaced_reviews (user_id, contest_id, subtopic_ref) where done_on is null;
create index spaced_reviews_due on public.spaced_reviews (user_id, contest_id, due_on);
create index spaced_reviews_done on public.spaced_reviews (user_id, contest_id, done_on);

-- Lotes de questões, sempre ligados a um estudo ou a uma revisão feita.
-- log_date e frente_id são copiados do registro de origem pelo banco.
create table public.question_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  study_log_id uuid references public.study_logs (id) on delete cascade,
  review_id uuid references public.spaced_reviews (id) on delete cascade,
  log_date date not null,
  frente_id text not null,
  subtopic_ref text check (length(subtopic_ref) between 1 and 64),
  origin text not null check (origin in ('INEDITA', 'REPETIDA', 'IA')),
  correct integer not null default 0 check (correct between 0 and 10000),
  wrong integer not null default 0 check (wrong between 0 and 10000),
  blank integer not null default 0 check (blank between 0 and 10000),
  source text check (length(source) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint question_logs_one_parent check (num_nonnulls(study_log_id, review_id) = 1),
  constraint question_logs_not_empty check (correct + wrong + blank > 0)
);
create index question_logs_period on public.question_logs (user_id, contest_id, log_date);
create index question_logs_study on public.question_logs (study_log_id);
create index question_logs_review on public.question_logs (review_id);

-- Simulados: título livre, resultado por bloco e erros por causa.
create table public.practice_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  exam_date date not null,
  title text not null check (length(title) between 1 and 200),
  minutes integer check (minutes between 0 and 1440),
  -- [{ "bloco": "basicos", "correct": 30, "wrong": 5, "blank": 5 }, ...]
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),
  -- { "conteudo": 3, "leitura": 2, ... }
  error_causes jsonb not null default '{}' check (jsonb_typeof(error_causes) = 'object'),
  notes text check (length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index practice_exams_period on public.practice_exams (user_id, contest_id, exam_date);

-- Discursivas.
create table public.essays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  essay_date date not null,
  theme text not null check (length(theme) between 1 and 500),
  minutes integer check (minutes between 0 and 1440),
  lines integer check (lines between 0 and 1000),
  cac numeric(6, 2) check (cac >= 0),
  ot numeric(6, 2) check (ot >= 0),
  dlp numeric(6, 2) check (dlp >= 0),
  score numeric(6, 2) check (score >= 0),
  corrected_by text check (length(corrected_by) <= 200),
  body text check (length(body) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index essays_period on public.essays (user_id, contest_id, essay_date);

-- Diário: um texto por dia.
create table public.journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  entry_date date not null,
  body text not null check (length(body) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, contest_id, entry_date)
);

-- Situação atual de cada subtópico, marcada à mão.
create table public.edital_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  subtopic_ref text not null check (length(subtopic_ref) between 1 and 64),
  status text not null check (status in ('INICIADO', 'CONSOLIDADO', 'DOMINADO')),
  marked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, contest_id, subtopic_ref)
);

-- Ajustes seus sobre o pacote do concurso (ex.: metas editadas em Mais > Metas).
create table public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id text not null check (contest_id ~ '^[a-z0-9-]{1,64}$'),
  key text not null check (key ~ '^[a-z0-9_.-]{1,64}$'),
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, contest_id, key)
);

-- Lotes de questões: data, frente, usuário e concurso vêm do registro de origem.
create function public.v2_question_logs_from_parent() returns trigger
language plpgsql set search_path = '' as $$
declare
  parent_user uuid;
  parent_contest text;
  parent_date date;
  parent_frente text;
begin
  if new.study_log_id is not null then
    select s.user_id, s.contest_id, s.study_date, s.frente_id
      into parent_user, parent_contest, parent_date, parent_frente
      from public.study_logs s where s.id = new.study_log_id;
  else
    select r.user_id, r.contest_id, r.done_on, r.frente_id
      into parent_user, parent_contest, parent_date, parent_frente
      from public.spaced_reviews r where r.id = new.review_id;
  end if;
  if parent_user is null then
    raise exception 'Registro de origem do lote de questões não encontrado.' using errcode = '23503';
  end if;
  if parent_user <> new.user_id or parent_contest <> new.contest_id then
    raise exception 'O lote de questões é de outro usuário ou concurso.' using errcode = '42501';
  end if;
  if parent_date is null then
    raise exception 'Questões só entram em revisões já feitas.' using errcode = '23514';
  end if;
  new.log_date := parent_date;
  new.frente_id := parent_frente;
  return new;
end $$;

-- Mudou a data ou a frente do estudo/revisão: os lotes acompanham.
create function public.v2_question_logs_follow_parent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'study_logs' then
    update public.question_logs set log_date = new.study_date, frente_id = new.frente_id
      where study_log_id = new.id;
  elsif new.done_on is null then
    if exists (select 1 from public.question_logs where review_id = new.id) then
      raise exception 'Apague os lotes de questões antes de reabrir a revisão.' using errcode = '23514';
    end if;
  else
    update public.question_logs set log_date = new.done_on, frente_id = new.frente_id
      where review_id = new.id;
  end if;
  return null;
end $$;

create trigger question_logs_from_parent
  before insert or update on public.question_logs
  for each row execute function public.v2_question_logs_from_parent();

create trigger study_logs_follow
  after update of study_date, frente_id on public.study_logs
  for each row
  when (old.study_date is distinct from new.study_date or old.frente_id is distinct from new.frente_id)
  execute function public.v2_question_logs_follow_parent();

create trigger spaced_reviews_follow
  after update of done_on, frente_id on public.spaced_reviews
  for each row
  when (old.done_on is distinct from new.done_on or old.frente_id is distinct from new.frente_id)
  execute function public.v2_question_logs_follow_parent();

-- updated_at, RLS e permissões iguais em todas as tabelas novas.
do $$
declare
  t text;
begin
  foreach t in array array[
    'day_log', 'study_logs', 'spaced_reviews', 'question_logs', 'practice_exams',
    'essays', 'journal', 'edital_progress', 'user_settings'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.v2_touch_updated_at()',
      t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_own_rows', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

revoke all on function public.v2_touch_updated_at() from public, anon;
revoke all on function public.v2_question_logs_from_parent() from public, anon;
revoke all on function public.v2_question_logs_follow_parent() from public, anon;

commit;
