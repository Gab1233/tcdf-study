-- Disposable, non-personal fixture for the isolated CI database.
insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('82000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
        'essay-timer-ci@example.invalid', now(), now())
on conflict (id) do nothing;

insert into public.study_plans
  (id, user_id, stable_key, official_notice_id, name, status, starts_on)
select '82000000-0000-4000-8000-000000000002',
       '82000000-0000-4000-8000-000000000001',
       'essay-timer-ci', notice.id, 'Plano descartável de teste', 'ACTIVE', '2026-09-12'
from public.official_notices notice
order by notice.created_at desc, notice.id
limit 1
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from public.study_plans where id='82000000-0000-4000-8000-000000000002') then
    raise exception 'Seed/migrations não disponibilizaram edital para o plano de teste.';
  end if;
end $$;
