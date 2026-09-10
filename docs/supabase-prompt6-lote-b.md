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

## Roteiro manual final — Android e Web, sem realtime

Atualize manualmente cada cliente antes das conferências entre plataformas; realtime não é necessário.

1. Em **Meta semanal**, defina uma meta de tempo e confirme a mensagem somente após a resposta do Supabase.
2. Altere a meta da mesma semana e confirme que a versão anterior permanece no histórico como `SUPERSEDED`.
3. Em **Hoje**, crie um bloco planejado para a data atual, com um item real do plano e duração definida pelo usuário.
4. Confirme que **Tempo planejado** aumentou exatamente pela duração do bloco, uma única vez.
5. No bloco, use **Registrar estudo** e confira o item, a data e o tempo planejado preenchidos a partir do bloco existente.
6. Salve a sessão e, no Table Editor ou SQL Editor, confirme que ela referencia o bloco original e que nenhum segundo `planned_study_block` foi criado.
7. Registre duração realizada menor que a planejada e confirme `PARTIALLY_COMPLETED` na agenda após atualizar.
8. Use novamente **Registrar estudo** no mesmo bloco, registre o restante e confirme `COMPLETED` quando a soma das sessões atingir ou superar o planejado.
9. Confirme que **Tempo realizado** do dia equivale à soma das `study_session_day_allocations`, sem somar novamente sessões ou itens.
10. Edite uma sessão vinculada e confira o novo status; depois exclua-a e confirme novo recálculo, mantendo o bloco criado em **Hoje**.
11. Crie outro bloco, cancele-o e confirme que permanece no histórico como `CANCELLED`, mas sai do planejamento vigente.
12. Crie outro bloco, realize apenas uma parte e reagende-o explicitamente. Confirme o original como `RESCHEDULED`, as sessões preservadas nele, o vínculo `rescheduled_from_block_id` no novo e a duração do novo igual somente ao tempo restante ainda não realizado.
13. Atualize a Web usando a mesma conta do Android e confirme as mesmas metas, versões, blocos, sessões, totais e estados; faça uma alteração na Web e atualize o Android para conferir o sentido inverso.
14. Feche e reabra ambos os clientes e confirme a persistência após uma nova leitura do Supabase.
15. Entre com uma segunda conta e confirme que ela não consegue ver nem alterar metas, blocos, relações ou sessões da primeira conta.
