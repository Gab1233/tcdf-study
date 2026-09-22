-- Disposable Supabase only. These fixtures are rolled back.
begin;
do $$ begin
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64')<>261 then raise exception 'Expected 261 total TCE-GO nodes'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and active_for_study)<>255 then raise exception 'Expected 255 active TCE-GO nodes'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and active_for_study and kind='SUBTOPIC')<>44 then raise exception 'Expected 44 active subtopics'; end if;
 if (select count(*) from public.syllabus_nodes where stable_key like '%/subject:legislacao-institucional/topic:%' and kind='TOPIC' and active_for_study)<>8 then raise exception 'The eight institutional parent topics were changed'; end if;
 if (select count(*) from public.syllabus_nodes where stable_key like '%/subject:legislacao-institucional/reading-unit:%' and kind='SUBTOPIC' and active_for_study)<>10 then raise exception 'Expected ten independent institutional subtopics'; end if;
 if (select count(*) from public.syllabus_nodes child join public.syllabus_nodes parent on parent.id=child.parent_id where parent.stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/topic:001' and child.active_for_study)<>3 then raise exception 'Constitutional grouping differs from the three approved items'; end if;
 if (select count(*) from public.syllabus_nodes child join public.syllabus_nodes parent on parent.id=child.parent_id where parent.stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/topic:008' and child.active_for_study)<>7 then raise exception 'Institutional policies differ from the seven approved items'; end if;
 if exists(select 1 from public.syllabus_nodes where stable_key like '%/subject:legislacao-institucional/reading-unit:%' and original_reference is not null) then raise exception 'Editorial numbering must not impersonate official references'; end if;
 if not exists(select 1 from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/reading-unit:8.3' and raw_source_text like '%Resolução Normativa nº 5/2024%') then raise exception 'Normative Resolution 5/2024 is missing'; end if;
 if not exists(select 1 from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/reading-unit:8.5' and raw_source_text like '%Resolução Administrativa nº 5/2024%') then raise exception 'Administrative Resolution 5/2024 is missing'; end if;
end $$;

insert into auth.users(id,aud,role,email,created_at,updated_at) values
 ('96000000-0000-4000-8000-000000000001','authenticated','authenticated','legislation-a@example.invalid',now(),now()),
 ('96000000-0000-4000-8000-000000000002','authenticated','authenticated','legislation-b@example.invalid',now(),now());
insert into public.study_plans(id,user_id,stable_key,official_notice_id,name,status) values
 ('96000000-0000-4000-8000-000000000010','96000000-0000-4000-8000-000000000001','legislation-plan-a','8c1205da-226a-89f7-8fe2-a1028c849a64','Legislation A','ACTIVE'),
 ('96000000-0000-4000-8000-000000000020','96000000-0000-4000-8000-000000000002','legislation-plan-b','8c1205da-226a-89f7-8fe2-a1028c849a64','Legislation B','ACTIVE');

-- A pre-existing parent retains its settings without filling the children.
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,declared_mastery_level,difficulty,volume,included_in_plan,study_cycle,provenance_kind,provenance_source_field)
select '96000000-0000-4000-8000-000000000030','96000000-0000-4000-8000-000000000010',official_notice_id,id,'MASTERED',4,4.5,3.5,true,'B','USER_DECLARED','before-institutional-subdivision'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/topic:008';

set local role authenticated;
set local request.jwt.claim.sub='96000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.study_plan_items item join public.syllabus_nodes node on node.id=item.syllabus_node_id where item.study_plan_id='96000000-0000-4000-8000-000000000010' and node.stable_key like '%/subject:legislacao-institucional/reading-unit:%') then raise exception 'Parent settings were copied to the new subtopics'; end if;
end $$;

insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
select '96000000-0000-4000-8000-000000000031','96000000-0000-4000-8000-000000000010',official_notice_id,id,'NOT_STARTED',true,'USER_DECLARED'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/reading-unit:8.3';
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
select '96000000-0000-4000-8000-000000000032','96000000-0000-4000-8000-000000000010',official_notice_id,id,'NOT_STARTED',true,'USER_DECLARED'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/reading-unit:8.5';
update public.study_plan_items set current_study_state='ACQUIRING',declared_mastery_level=2,difficulty=2 where id='96000000-0000-4000-8000-000000000032';

do $$ begin
 if (select count(distinct syllabus_node_id) from public.study_plan_items where id in ('96000000-0000-4000-8000-000000000031','96000000-0000-4000-8000-000000000032'))<>2 then raise exception 'The two resolutions do not have independent identities'; end if;
 if not exists(select 1 from public.study_plan_items where id='96000000-0000-4000-8000-000000000031' and current_study_state='NOT_STARTED' and declared_mastery_level is null and difficulty is null and study_cycle is null) then raise exception 'Saving a resolution changed its sibling'; end if;
 if not exists(select 1 from public.study_plan_items where id='96000000-0000-4000-8000-000000000032' and current_study_state='ACQUIRING' and declared_mastery_level=2 and difficulty=2) then raise exception 'Individual resolution settings were not saved'; end if;
 if not exists(select 1 from public.study_plan_items where id='96000000-0000-4000-8000-000000000030' and current_study_state='MASTERED' and declared_mastery_level=4 and difficulty=4.5 and volume=3.5 and study_cycle='B' and provenance_source_field='before-institutional-subdivision') then raise exception 'The earlier parent record changed'; end if;
 begin
  insert into public.study_plan_items(study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
  select '96000000-0000-4000-8000-000000000020',official_notice_id,id,'MASTERED',true,'USER_DECLARED'
  from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional/reading-unit:1.1';
  raise exception 'User A wrote to user B plan';
 exception when insufficient_privilege then null;
 end;
end $$;

select public.create_planned_study_block('96000000-0000-4000-8000-000000000040','96000000-0000-4000-8000-000000000040','96000000-0000-4000-8000-000000000010','96000000-0000-4000-8000-000000000032','2026-09-22',1200,null);
select public.create_planned_study_block('96000000-0000-4000-8000-000000000040','96000000-0000-4000-8000-000000000040','96000000-0000-4000-8000-000000000010','96000000-0000-4000-8000-000000000032','2026-09-22',1200,null);
do $$ begin
 if (select count(*) from public.planned_study_blocks where id='96000000-0000-4000-8000-000000000040')<>1 then raise exception 'Repeated planning duplicated the block'; end if;
 if not exists(select 1 from public.planned_study_block_items where planned_study_block_id='96000000-0000-4000-8000-000000000040' and study_plan_item_id='96000000-0000-4000-8000-000000000032') then raise exception 'Planning lost the individual institutional item'; end if;
 if exists(select 1 from public.planned_study_block_items where planned_study_block_id='96000000-0000-4000-8000-000000000040' and study_plan_item_id in ('96000000-0000-4000-8000-000000000030','96000000-0000-4000-8000-000000000031')) then raise exception 'Planning selected parent or sibling instead'; end if;
end $$;

set local request.jwt.claim.sub='96000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select 1 from public.study_plan_items where study_plan_id='96000000-0000-4000-8000-000000000010') then raise exception 'Account isolation failed'; end if;
 if (select count(*) from public.syllabus_nodes where stable_key like '%/subject:legislacao-institucional/reading-unit:%')<>10 then raise exception 'The approved institutional catalogue is not readable'; end if;
end $$;
rollback;
