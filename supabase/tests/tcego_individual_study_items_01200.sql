-- Isolated database only. Transactional fixtures are always rolled back.
begin;

do $$ begin
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64')<>251 then raise exception 'Unexpected total catalog count'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and active_for_study and kind='TOPIC')<>195 then raise exception 'Expected 195 active topics'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and active_for_study and kind='SUBTOPIC')<>34 then raise exception 'Expected 34 active subtopics'; end if;
 if (select count(*) from public.syllabus_nodes where official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and not active_for_study)<>6 then raise exception 'Historical aggregates must remain available'; end if;
 if exists(select 1 from public.syllabus_nodes child join public.syllabus_nodes parent on parent.id=child.parent_id where child.official_notice_id='8c1205da-226a-89f7-8fe2-a1028c849a64' and child.active_for_study and not parent.active_for_study) then raise exception 'An active child has an inactive parent'; end if;
 if exists(select 1 from public.syllabus_nodes where stable_key like '%/reading-unit:%' and original_reference is not null) then raise exception 'Editorial numbers must not impersonate official numbering'; end if;
end $$;

insert into auth.users(id,aud,role,email,created_at,updated_at) values
 ('95000000-0000-4000-8000-000000000001','authenticated','authenticated','individual-a@example.invalid',now(),now()),
 ('95000000-0000-4000-8000-000000000002','authenticated','authenticated','individual-b@example.invalid',now(),now());
insert into public.study_plans(id,user_id,stable_key,official_notice_id,name,status) values
 ('95000000-0000-4000-8000-000000000010','95000000-0000-4000-8000-000000000001','individual-plan-a','8c1205da-226a-89f7-8fe2-a1028c849a64','Independent items A','ACTIVE'),
 ('95000000-0000-4000-8000-000000000020','95000000-0000-4000-8000-000000000002','individual-plan-b','8c1205da-226a-89f7-8fe2-a1028c849a64','Independent items B','ACTIVE');

-- Preserve a previously recorded large aggregate exactly as it was recorded.
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,difficulty,volume,current_study_state,declared_mastery_level,included_in_plan,study_cycle,provenance_kind,provenance_source_field)
select '95000000-0000-4000-8000-000000000030','95000000-0000-4000-8000-000000000010',official_notice_id,id,4.5,3.5,'MASTERED',4,true,'B','USER_DECLARED','historical-aggregate-fixture'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:comportamento-organizacional/topic:001';

set local role authenticated;
set local request.jwt.claim.sub='95000000-0000-4000-8000-000000000001';

-- Two new CASP siblings are two real catalog nodes and two real StudyPlanItems.
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
select '95000000-0000-4000-8000-000000000031','95000000-0000-4000-8000-000000000010',official_notice_id,id,'ACQUIRING',true,'USER_DECLARED'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:contabilidade-aplicada-ao-setor-publico/reading-unit:1.1';
insert into public.study_plan_items(id,study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
select '95000000-0000-4000-8000-000000000032','95000000-0000-4000-8000-000000000010',official_notice_id,id,'NOT_STARTED',true,'USER_DECLARED'
from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:contabilidade-aplicada-ao-setor-publico/reading-unit:1.2';
update public.study_plan_items set declared_mastery_level=2,study_cycle='A',difficulty=2 where id='95000000-0000-4000-8000-000000000031';

do $$ begin
 if (select count(distinct syllabus_node_id) from public.study_plan_items where id in ('95000000-0000-4000-8000-000000000031','95000000-0000-4000-8000-000000000032'))<>2 then raise exception 'Siblings are not independent'; end if;
 if not exists(select 1 from public.study_plan_items where id='95000000-0000-4000-8000-000000000031' and declared_mastery_level=2 and current_study_state='ACQUIRING') then raise exception 'Selected item did not save'; end if;
 if not exists(select 1 from public.study_plan_items where id='95000000-0000-4000-8000-000000000032' and declared_mastery_level is null and difficulty is null and study_cycle is null and current_study_state='NOT_STARTED') then raise exception 'Selected item contaminated its sibling'; end if;
 if not exists(select 1 from public.study_plan_items where id='95000000-0000-4000-8000-000000000030' and declared_mastery_level=4 and current_study_state='MASTERED' and difficulty=4.5 and volume=3.5 and study_cycle='B' and provenance_source_field='historical-aggregate-fixture') then raise exception 'Historical settings were rewritten'; end if;
 if exists(select 1 from public.study_plan_items item join public.syllabus_nodes node on node.id=item.syllabus_node_id where item.study_plan_id='95000000-0000-4000-8000-000000000010' and node.stable_key like '%comportamento-organizacional/reading-unit:%') then raise exception 'Historical aggregate progress was distributed to new children'; end if;
 begin
  insert into public.study_plan_items(study_plan_id,official_notice_id,syllabus_node_id,current_study_state,included_in_plan,provenance_kind)
  select '95000000-0000-4000-8000-000000000020',official_notice_id,id,'MASTERED',true,'USER_DECLARED' from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:contabilidade-aplicada-ao-setor-publico/reading-unit:1.1';
  raise exception 'A user changed another account plan';
 exception when insufficient_privilege then null;
 end;
end $$;

-- New subtopics are valid targets for the already implemented planning RPC.
select public.create_planned_study_block('95000000-0000-4000-8000-000000000040','95000000-0000-4000-8000-000000000040','95000000-0000-4000-8000-000000000010','95000000-0000-4000-8000-000000000031','2026-09-22',1800,null);
do $$ begin
 if not exists(select 1 from public.planned_study_block_items where planned_study_block_id='95000000-0000-4000-8000-000000000040' and study_plan_item_id='95000000-0000-4000-8000-000000000031') then raise exception 'Planning lost the independent subtopic'; end if;
 if exists(select 1 from public.planned_study_block_items where planned_study_block_id='95000000-0000-4000-8000-000000000040' and study_plan_item_id='95000000-0000-4000-8000-000000000032') then raise exception 'Planning selected the unchosen sibling'; end if;
end $$;

set local request.jwt.claim.sub='95000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select 1 from public.study_plan_items where study_plan_id='95000000-0000-4000-8000-000000000010') then raise exception 'Independent settings leaked to another account'; end if;
 if not exists(select 1 from public.syllabus_nodes where stable_key='official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:contabilidade-aplicada-ao-setor-publico/reading-unit:1.1') then raise exception 'Approved independent catalog is not readable'; end if;
end $$;
rollback;
