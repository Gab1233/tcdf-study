# Prompt 6 — Lote A: registro da aplicação

## Situação no Supabase

A migration `supabase/migrations/20260910000200_manual_study_sessions.sql` já foi aplicada e validada. Ela é imutável e **não deve ser executada novamente**.

Sessões registradas apenas com data e duração não recebem um horário fictício:
`study_date` e `actual_duration_seconds` são autoritativos, enquanto
`started_at_utc` e `ended_at_utc` permanecem nulos até existir um intervalo real.
A exclusão usa uma RPC transacional que também remove o bloco planejado criado
exclusivamente pelo formulário manual e seus itens, sem apagar blocos compartilhados.

O roteiro consolidado dos Lotes A e B está em `docs/supabase-prompt6-lote-b.md`.
