# Prompt 7 — Lote B: revisões

## Ação manual no Supabase SQL Editor

Execute somente `supabase/migrations/20260910000600_reviews.sql`.

## Roteiro manual final

Use o mesmo plano e conteúdo nos passos em que isso facilitar a conferência:

1. Em **Revisões**, crie uma revisão com a data de hoje e confirme a mensagem do Supabase.
2. Em **Hoje**, confira separadamente a quantidade de revisões previstas para hoje.
3. Abra a revisão, conclua-a com resultado **Bom (GOOD)** e confirme que não foi registrada duração.
4. Volte a **Revisões** e confirme o registro em **Histórico**, com status **Realizada** e resultado **Bom**.
5. Crie uma revisão para uma data passada e confira-a em **Pendentes** como **Pendente / atrasada**.
6. Reagende essa revisão para amanhã.
7. Confirme no histórico a original como **Reagendada** e, em **Próximas**, a nova revisão como **Agendada**.
8. Cancele uma revisão agendada e confirme-a no histórico como **Cancelada**.
9. Simule um retry de criação com o mesmo `creation_operation_id` e confirme, consultando `reviews`, que existe apenas uma linha para a operação.
10. Feche e reabra o aplicativo e confirme que agenda, pendências e histórico persistiram.
11. Repita a leitura no Android e na Web e confirme os mesmos dados e agrupamentos.
12. Entre com uma segunda conta e confirme que ela não visualiza nenhuma revisão da primeira conta.

Durante o roteiro, confira também que concluir uma revisão não altera `current_study_state`, não cria medição de domínio percebido ou retenção e não soma tempo ou questões.
