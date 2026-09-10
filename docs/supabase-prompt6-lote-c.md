# Prompt 6 — Lote C: cronômetro persistente

## Única ação manual no Supabase

As migrations `20260910000200_manual_study_sessions.sql` e `20260910000300_weekly_goals_and_planning.sql` já foram aplicadas e permanecem imutáveis. No **Supabase SQL Editor**, execute integralmente somente:

`supabase/migrations/20260910000400_study_timer.sql`

Não altere Auth ou chaves, não use `service_role` no cliente e não desabilite RLS.

## Fonte de tempo e divisão diária

O servidor abre e fecha segmentos com `clock_timestamp()`. A duração da sessão é a soma dos segmentos fechados; pausas não entram. Na finalização, cada segmento é intersectado com os limites de cada `LocalDate` em `America/Fortaleza`. Frações de segundo são distribuídas deterministicamente para que a soma inteira das alocações seja exatamente igual a `study_sessions.actual_duration_seconds`. A revisão SQL cobre a travessia de meia-noite; não é necessário aguardá-la no teste manual.

## Roteiro manual final — Android e Web, sem realtime

Atualize manualmente o outro cliente em cada conferência; realtime não é necessário.

1. Em **Hoje**, inicie um cronômetro a partir de um bloco `PLANNED` ou `PARTIALLY_COMPLETED`.
2. Deixe o cronômetro correr e observe o contador visual.
3. Coloque o aplicativo em background ou bloqueie a tela e aguarde alguns segundos.
4. Volte ao aplicativo e confirme, após a reconciliação com o Supabase, que o tempo avançou corretamente.
5. Toque em **Pausar** e aguarde a confirmação do Supabase.
6. Espere alguns segundos com o cronômetro pausado.
7. Confirme que o tempo visual não avançou durante a pausa.
8. Feche e reabra o aplicativo com o cronômetro pausado.
9. Confirme que o mesmo cronômetro continua pausado e com a duração preservada.
10. Toque em **Retomar** e confirme a criação de um novo período ativo.
11. Depois de acumular pelo menos 60 segundos ativos, toque em **Finalizar**.
12. Atualize a tela e confira que foi criada exatamente uma `StudySession`, inclusive após repetir a tentativa de finalização.
13. Compare a duração com os segmentos e confirme que o período pausado não foi incluído.
14. Confira se o bloco ficou `PARTIALLY_COMPLETED` ou `COMPLETED` conforme a soma de todas as sessões vinculadas.
15. Confira o mesmo tempo realizado em **Hoje** e no progresso de **Meta semanal**, sem dupla contagem.
16. Abra **Registrar**, confirme o rótulo **Cronometrada**, ausência da ação de edição manual e exclusão ainda protegida por confirmação.
17. Em **Hoje**, escolha um item real do plano, inicie um cronômetro sem bloco e finalize depois de pelo menos 60 segundos ativos.
18. Inicie outro cronômetro, use **Cancelar**, confirme o descarte e verifique que nenhum `StudySession` foi criado.
19. Abra a Web com a mesma conta, atualize e confirme timer, sessões, blocos e totais persistidos; faça também o sentido Web → Android.
20. Entre com uma segunda conta e confirme que ela não enxerga nem consegue operar timers, segmentos, operações ou sessões da primeira.
