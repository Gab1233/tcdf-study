# Prompt 6 — Lote B: planejamento diário e meta semanal

## Aplicação no Supabase

A migration do Lote A (`20260910000200_manual_study_sessions.sql`) já aplicada permanece imutável. Aplique somente a nova migration incremental do Lote B ao projeto vinculado:

```bash
npx supabase db push
```

A migration `20260910000300_weekly_goals_and_planning.sql` adiciona versionamento histórico de metas, idempotência e histórico de reagendamento aos blocos existentes, além das RPCs transacionais usadas pelos clientes. RLS continua habilitada; não use `service_role` no aplicativo e não desabilite políticas.

## Fontes canônicas dos indicadores

- Tempo planejado diário: soma de `planned_study_blocks.planned_duration_seconds`, excluindo `CANCELLED` e `RESCHEDULED`. Os itens dos blocos não são somados novamente.
- Tempo realizado diário e semanal: soma de `study_session_day_allocations.actual_duration_seconds`. Sessões e itens de sessão não são somados novamente.
- A semana vai de segunda-feira a domingo por `LocalDate`, em `America/Fortaleza`.
- Questões permanecem indisponíveis até existir um módulo com dados reais.

## Teste manual resumido

1. Acesse **Hoje**, crie um bloco para hoje e outro para outra data; atualize Android e Web e confirme persistência.
2. Crie um bloco sem horário e confirme que nenhum horário é inventado. Crie outro com horário e confira sua apresentação.
3. Cancele um bloco pendente e confirme que continua no histórico, sem integrar o total planejado vigente.
4. Reagende um bloco, confirme que o original fica `RESCHEDULED`, o novo aponta para ele e somente o novo conta como vigente.
5. Em um bloco pendente, use **Registrar estudo**, salve a sessão e confirme que nenhum segundo bloco é criado.
6. Registre menos que a duração planejada e confira `PARTIALLY_COMPLETED`; complete ou ultrapasse o planejado e confira `COMPLETED`.
7. Edite e exclua sessões vinculadas e confirme o recálculo do status. O bloco criado em **Hoje** deve permanecer após excluir a sessão.
8. Em **Meta semanal**, defina uma meta, atualize-a e confirme que a anterior fica `SUPERSEDED`; cancele a vigente e confirme que não foi apagada.
9. Confira que o realizado semanal equivale às alocações diárias reais e que o percentual só aparece com meta vigente válida.
10. Repita uma criação após resposta lenta e confirme a idempotência; teste uma segunda conta para validar isolamento por RLS.
