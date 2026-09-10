-- TCDF Study — Prompt 5, Lote A: fundação PostgreSQL/Supabase.
-- Não instala extensões: gen_random_uuid() é nativa no PostgreSQL suportado.

create table public.official_notices (
  id uuid primary key,
  stable_key text not null unique,
  authority text not null check (btrim(authority) <> ''),
  exam text not null check (btrim(exam) <> ''),
  role text not null check (btrim(role) <> ''),
  version_label text not null check (btrim(version_label) <> ''),
  source_file_name text not null check (btrim(source_file_name) <> ''),
  source_checksum_sha256 text not null check (source_checksum_sha256 ~ '^[0-9a-f]{64}$'),
  supersedes_notice_id uuid references public.official_notices(id) on delete restrict,
  created_at timestamptz not null,
  constraint official_notices_not_self_superseding check (supersedes_notice_id is null or supersedes_notice_id <> id)
);

create table public.notice_imports (
  id uuid primary key,
  official_notice_id uuid not null references public.official_notices(id) on delete restrict,
  source_checksum_sha256 text not null check (source_checksum_sha256 ~ '^[0-9a-f]{64}$'),
  parser_version text not null check (btrim(parser_version) <> ''),
  stable_key_algorithm_version integer not null check (stable_key_algorithm_version > 0),
  execution_status text not null check (execution_status in ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED')),
  review_status text not null check (review_status in ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
  started_at timestamptz,
  finished_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text,
  inserted_count integer not null default 0 check (inserted_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  unchanged_count integer not null default 0 check (unchanged_count >= 0),
  rejected_count integer not null default 0 check (rejected_count >= 0),
  technical_error_summary text,
  constraint notice_imports_finished_after_started check (finished_at is null or started_at is null or finished_at >= started_at),
  constraint notice_imports_approval_requires_success check (review_status <> 'APPROVED' or execution_status = 'SUCCEEDED'),
  constraint notice_imports_review_consistency check (
    (review_status = 'PENDING_REVIEW' and reviewed_at is null and reviewed_by is null)
    or (review_status in ('APPROVED', 'REJECTED') and reviewed_at is not null)
  )
);

create index notice_imports_source_attempts_idx on public.notice_imports
  (official_notice_id, source_checksum_sha256, parser_version, stable_key_algorithm_version);
alter table public.notice_imports add constraint notice_imports_id_notice_unique unique (id, official_notice_id);

create table public.syllabus_nodes (
  id uuid primary key,
  official_notice_id uuid not null references public.official_notices(id) on delete restrict,
  parent_id uuid,
  stable_key text not null unique,
  kind text not null check (kind in ('SECTION', 'SUBJECT', 'TOPIC', 'SUBTOPIC')),
  original_reference text,
  raw_source_text text not null,
  canonical_text text not null check (btrim(canonical_text) <> ''),
  position integer not null check (position > 0),
  depth integer not null check (depth >= 0),
  order_path text not null check (order_path ~ '^[0-9]{4}(\.[0-9]{4})*$'),
  source_start_line integer not null check (source_start_line > 0),
  source_end_line integer not null check (source_end_line >= source_start_line),
  raw_source_text_hash text not null check (raw_source_text_hash ~ '^[0-9a-f]{64}$'),
  created_by_import_id uuid not null,
  last_seen_import_id uuid not null,
  provenance_kind text not null check (provenance_kind = 'OFFICIAL_SOURCE'),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null,
  unique (official_notice_id, order_path),
  constraint syllabus_nodes_root_kind check ((parent_id is null and kind = 'SECTION' and depth = 0) or (parent_id is not null and depth > 0)),
  constraint syllabus_nodes_not_self_parent check (parent_id is null or parent_id <> id)
);

alter table public.syllabus_nodes add constraint syllabus_nodes_id_notice_unique unique (id, official_notice_id);
alter table public.syllabus_nodes add constraint syllabus_nodes_parent_same_notice_fk
  foreign key (parent_id, official_notice_id) references public.syllabus_nodes(id, official_notice_id) on delete restrict;
alter table public.syllabus_nodes add constraint syllabus_nodes_created_import_same_notice_fk
  foreign key (created_by_import_id, official_notice_id) references public.notice_imports(id, official_notice_id) on delete restrict;
alter table public.syllabus_nodes add constraint syllabus_nodes_last_seen_import_same_notice_fk
  foreign key (last_seen_import_id, official_notice_id) references public.notice_imports(id, official_notice_id) on delete restrict;

create index syllabus_nodes_notice_parent_position_idx on public.syllabus_nodes (official_notice_id, parent_id, position);
create index syllabus_nodes_created_by_import_idx on public.syllabus_nodes (created_by_import_id);
create index syllabus_nodes_last_seen_import_idx on public.syllabus_nodes (last_seen_import_id);

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stable_key text not null,
  official_notice_id uuid not null references public.official_notices(id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  status text not null check (status in ('DRAFT', 'ACTIVE', 'ARCHIVED')),
  starts_on date,
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, stable_key),
  constraint study_plans_date_order check (target_date is null or starts_on is null or target_date >= starts_on)
);

alter table public.study_plans add constraint study_plans_id_notice_unique unique (id, official_notice_id);

create index study_plans_user_status_idx on public.study_plans (user_id, status);

create table public.study_plan_items (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null,
  official_notice_id uuid not null,
  syllabus_node_id uuid not null,
  difficulty smallint check (difficulty between 1 and 5),
  volume smallint check (volume between 1 and 5),
  topic_priority text check (topic_priority in ('A', 'B', 'C')),
  study_cycle text check (study_cycle in ('A', 'B')),
  current_study_state text not null default 'NOT_STARTED' check (current_study_state in ('NOT_STARTED', 'ACQUIRING', 'CONSOLIDATING', 'MASTERED')),
  included_in_plan boolean not null default true,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_id, syllabus_node_id),
  constraint study_plan_items_plan_notice_fk
    foreign key (study_plan_id, official_notice_id) references public.study_plans(id, official_notice_id) on delete cascade,
  constraint study_plan_items_node_notice_fk
    foreign key (syllabus_node_id, official_notice_id) references public.syllabus_nodes(id, official_notice_id) on delete restrict
);

create index study_plan_items_syllabus_node_idx on public.study_plan_items (syllabus_node_id);

create table public.structural_priority_calculations (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  methodology_version text not null check (btrim(methodology_version) <> ''),
  scale_min smallint not null default 0 check (scale_min = 0),
  scale_max smallint not null default 100 check (scale_max = 100),
  computed_ipe numeric check (computed_ipe between 0 and 100),
  calculated_at timestamptz,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now()
);

create index structural_priority_calculations_item_idx on public.structural_priority_calculations (study_plan_item_id, calculated_at desc);

create table public.structural_priority_components (
  id uuid primary key default gen_random_uuid(),
  structural_priority_calculation_id uuid not null references public.structural_priority_calculations(id) on delete cascade,
  component_code text not null check (btrim(component_code) <> ''),
  component_label text not null check (btrim(component_label) <> ''),
  raw_value numeric,
  raw_scale_min numeric not null,
  raw_scale_max numeric not null,
  normalized_value numeric check (normalized_value between 0 and 100),
  weight numeric not null check (weight between 0 and 1),
  weighted_contribution numeric,
  normalization_method text not null check (btrim(normalization_method) <> ''),
  methodology_version text not null check (btrim(methodology_version) <> ''),
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  unique (structural_priority_calculation_id, component_code),
  constraint structural_priority_components_scale check (raw_scale_max > raw_scale_min),
  constraint structural_priority_components_raw_value_in_scale check (
    raw_value is null or raw_value between raw_scale_min and raw_scale_max
  )
);

create table public.essay_priority_adjustments (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  adjustment_value numeric not null,
  rationale text,
  methodology_version text not null check (btrim(methodology_version) <> ''),
  created_at timestamptz not null default now(),
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now()
);

create index essay_priority_adjustments_item_idx on public.essay_priority_adjustments (study_plan_item_id, created_at desc);

create table public.mastery_targets (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null unique references public.study_plan_items(id) on delete cascade,
  target_value numeric check (target_value between 0 and 100),
  target_date date,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now()
);

create table public.perceived_mastery_measurements (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  value numeric check (value between 0 and 100),
  measured_at_utc timestamptz not null,
  study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  note text,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now()
);

create index perceived_mastery_item_measured_idx on public.perceived_mastery_measurements (study_plan_item_id, measured_at_utc desc);

create table public.observed_performance_measurements (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  value numeric,
  metric_code text not null check (metric_code in ('GROSS_ACCURACY', 'ANSWERED_ACCURACY', 'CEBRASPE_NET_PERCENT', 'RETENTION_ACCURACY')),
  window_start_utc timestamptz not null,
  window_end_utc timestamptz not null,
  sample_size integer not null check (sample_size >= 0),
  sample_sufficient boolean not null,
  methodology_version text not null check (btrim(methodology_version) <> ''),
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  constraint observed_performance_window check (window_end_utc >= window_start_utc),
  constraint observed_performance_value_by_metric check (
    value is null
    or (metric_code = 'CEBRASPE_NET_PERCENT' and value between -100 and 100)
    or (metric_code <> 'CEBRASPE_NET_PERCENT' and value between 0 and 100)
  )
);

create index observed_performance_item_window_idx on public.observed_performance_measurements (study_plan_item_id, window_end_utc desc);

create table public.study_state_transitions (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  from_state text not null check (from_state in ('NOT_STARTED', 'ACQUIRING', 'CONSOLIDATING', 'MASTERED')),
  to_state text not null check (to_state in ('NOT_STARTED', 'ACQUIRING', 'CONSOLIDATING', 'MASTERED')),
  effective_at_utc timestamptz not null,
  study_date date not null,
  time_zone text not null default 'America/Fortaleza' check (time_zone = 'America/Fortaleza'),
  trigger text not null check (trigger in ('USER_CONFIRMED', 'AUTHORIZED_RULE')),
  reason text,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  constraint study_state_transitions_changes_state check (from_state <> to_state)
);

alter table public.study_state_transitions add constraint study_state_transitions_id_item_unique unique (id, study_plan_item_id);

create index study_state_transitions_item_effective_idx on public.study_state_transitions (study_plan_item_id, effective_at_utc desc);

create table public.study_state_recommendations (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  current_state_at_evaluation text not null check (current_state_at_evaluation in ('NOT_STARTED', 'ACQUIRING', 'CONSOLIDATING', 'MASTERED')),
  recommended_state text not null check (recommended_state in ('NOT_STARTED', 'ACQUIRING', 'CONSOLIDATING', 'MASTERED')),
  status text not null check (status in ('PENDING', 'ACCEPTED', 'DISMISSED', 'EXPIRED')),
  rationale text not null check (btrim(rationale) <> ''),
  methodology_version text not null check (btrim(methodology_version) <> ''),
  generated_at_utc timestamptz not null,
  decided_at_utc timestamptz,
  resulting_transition_id uuid unique,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  constraint study_state_recommendations_decision check (
    (status = 'PENDING' and decided_at_utc is null and resulting_transition_id is null)
    or (status in ('DISMISSED', 'EXPIRED') and decided_at_utc is not null and resulting_transition_id is null)
    or (status = 'ACCEPTED' and decided_at_utc is not null and resulting_transition_id is not null)
  )
);

alter table public.study_state_recommendations
  add constraint study_state_recommendations_transition_fk
  foreign key (resulting_transition_id, study_plan_item_id)
  references public.study_state_transitions(id, study_plan_item_id) on delete restrict;

create index study_state_recommendations_item_status_idx on public.study_state_recommendations (study_plan_item_id, status, generated_at_utc desc);

create table public.study_activity_progress (
  id uuid primary key default gen_random_uuid(),
  study_plan_item_id uuid not null references public.study_plan_items(id) on delete cascade,
  activity_kind text not null check (activity_kind in ('THEORY', 'QUESTIONS', 'REVIEW')),
  started_at_utc timestamptz,
  completed_at_utc timestamptz,
  completion_ratio numeric check (completion_ratio between 0 and 1),
  last_activity_at_utc timestamptz,
  provenance_kind text not null check (provenance_kind in ('OFFICIAL_SOURCE', 'USER_DECLARED', 'USER_STRATEGY', 'OBSERVED_ACTIVITY', 'DERIVED_CALCULATION')),
  provenance_source_entity_id uuid,
  provenance_source_field text,
  provenance_methodology_version text,
  provenance_recorded_at timestamptz not null default now(),
  unique (study_plan_item_id, activity_kind),
  constraint study_activity_progress_time_order check (completed_at_utc is null or started_at_utc is null or completed_at_utc >= started_at_utc)
);

-- RLS: catálogo legível, nunca gravável pelos papéis do aplicativo.
alter table public.official_notices enable row level security;
alter table public.notice_imports enable row level security;
alter table public.syllabus_nodes enable row level security;

create policy official_notices_read on public.official_notices for select to anon, authenticated
using (
  exists (
    select 1 from public.notice_imports i
    where i.official_notice_id = official_notices.id
      and i.execution_status = 'SUCCEEDED'
      and i.review_status = 'APPROVED'
  )
);
create policy notice_imports_read on public.notice_imports for select to anon, authenticated
using (execution_status = 'SUCCEEDED' and review_status = 'APPROVED');
create policy syllabus_nodes_read on public.syllabus_nodes for select to anon, authenticated
using (
  exists (
    select 1 from public.notice_imports i
    where i.id = syllabus_nodes.last_seen_import_id
      and i.official_notice_id = syllabus_nodes.official_notice_id
      and i.execution_status = 'SUCCEEDED'
      and i.review_status = 'APPROVED'
  )
);

revoke all on public.official_notices, public.notice_imports, public.syllabus_nodes from anon, authenticated;
grant select on public.official_notices, public.notice_imports, public.syllabus_nodes to anon, authenticated;

-- RLS: toda entidade pessoal é alcançada por um plano pertencente a auth.uid().
alter table public.study_plans enable row level security;
alter table public.study_plan_items enable row level security;
alter table public.structural_priority_calculations enable row level security;
alter table public.structural_priority_components enable row level security;
alter table public.essay_priority_adjustments enable row level security;
alter table public.mastery_targets enable row level security;
alter table public.perceived_mastery_measurements enable row level security;
alter table public.observed_performance_measurements enable row level security;
alter table public.study_state_transitions enable row level security;
alter table public.study_state_recommendations enable row level security;
alter table public.study_activity_progress enable row level security;

create policy study_plans_select on public.study_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy study_plans_insert on public.study_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy study_plans_update on public.study_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy study_plans_delete on public.study_plans for delete to authenticated using ((select auth.uid()) = user_id);

-- Gera quatro políticas por tabela descendente sem criar função security definer.
do $policies$
declare
  target_table text;
  ownership_expression text;
  operation text;
begin
  for target_table, ownership_expression in values
    ('study_plan_items', 'exists (select 1 from public.study_plans p where p.id = study_plan_id and p.user_id = (select auth.uid()))'),
    ('structural_priority_calculations', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('structural_priority_components', 'exists (select 1 from public.structural_priority_calculations c join public.study_plan_items i on i.id = c.study_plan_item_id join public.study_plans p on p.id = i.study_plan_id where c.id = structural_priority_calculation_id and p.user_id = (select auth.uid()))'),
    ('essay_priority_adjustments', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('mastery_targets', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('perceived_mastery_measurements', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('observed_performance_measurements', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('study_state_transitions', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('study_state_recommendations', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))'),
    ('study_activity_progress', 'exists (select 1 from public.study_plan_items i join public.study_plans p on p.id = i.study_plan_id where i.id = study_plan_item_id and p.user_id = (select auth.uid()))')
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
end
$policies$;

grant select, insert, update, delete on
  public.study_plans,
  public.study_plan_items,
  public.structural_priority_calculations,
  public.structural_priority_components,
  public.essay_priority_adjustments,
  public.mastery_targets,
  public.perceived_mastery_measurements,
  public.observed_performance_measurements,
  public.study_state_transitions,
  public.study_state_recommendations,
  public.study_activity_progress
to authenticated;
