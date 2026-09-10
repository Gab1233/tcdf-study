# Prompt 6 — Lote B: planejamento diário e meta semanal

## Única ação manual no Supabase

A migration do Lote A (`20260910000200_manual_study_sessions.sql`) já aplicada permanece imutável e não deve ser executada novamente.

A única ação necessária é abrir o **Supabase SQL Editor** do projeto e executar integralmente o conteúdo desta nova migration:

`supabase/migrations/20260910000300_weekly_goals_and_planning.sql`

Não altere chaves ou a configuração de Auth, não use `service_role` no aplicativo e não desabilite RLS.

## Fontes canônicas dos indicadores

- Tempo planejado diário: soma de `planned_study_blocks.planned_duration_seconds`, excluindo `CANCELLED` e `RESCHEDULED`. Os itens dos blocos não são somados novamente.
- Tempo realizado diário e semanal: soma de `study_session_day_allocations.actual_duration_seconds`. Sessões e itens de sessão não são somados novamente.
- A semana vai de segunda-feira a domingo por `LocalDate`, em `America/Fortaleza`.
- Questões permanecem indisponíveis até existir um módulo com dados reais.

O roteiro consolidado final do Prompt 6 está em `docs/supabase-prompt6-lote-c.md`.
