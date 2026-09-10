# Prompt 7 — Lote A: baterias de questões

## Única ação manual no Supabase

Execute **somente** `supabase/migrations/20260910000500_question_batches.sql` no SQL Editor do projeto. As migrations anteriores permanecem aplicadas e não devem ser repetidas.

## Modelo e garantias

- `question_batches` guarda um fato agregado e uma única atribuição ao item mais específico do plano; não cria tentativas individuais nem timestamps artificiais de resolução.
- `question_batch_error_counts` guarda a classificação parcial ou total pelos códigos estáveis `C`, `CC`, `L`, `I`, `A`, `CAL`, `EX` e `T`.
- Checks garantem contagens inteiras não negativas, total positivo e as duas somas obrigatórias. Triggers garantem a relação entre plano/item/sessão e impedem classificações acima do número de erros.
- `save_question_batch` grava bateria e classificações atomicamente, é idempotente por `(study_plan_id, creation_operation_id)` e usa `updated_at` para concorrência otimista nas edições.
- `void_question_batch` faz anulação lógica. A consulta de Hoje soma uma única vez apenas `ACTIVE + PRACTICE + study_date` do plano atual.
- RLS de ambas as tabelas deriva o proprietário de `study_plans.user_id = auth.uid()`. As RPCs usam `security invoker`.
- Resultado líquido e percentuais Cebraspe são derivados em leitura das contagens; nenhum percentual redundante é persistido e nenhum estado de domínio é alterado.

## Roteiro manual único

1. Entre na conta A, inclua um item no plano e abra **Registrar → Registrar bateria** (repita o fluxo no Android e na Web).
2. Crie uma bateria com data de hoje, fonte `teste manual`, total `20`, acertos `14`, erros `4`, brancos `2`, inéditas `15`, repetidas `5`, `C = 2` e `A = 1`.
3. Confirme: total `20`, líquido `10`, acurácia bruta `70%`, acurácia entre respondidas aproximadamente `77,78%`, líquido percentual `50%`, `3` erros classificados e `1` não classificado. Em Hoje, confirme `20` questões exatamente uma vez.
4. Tente salvar, separadamente, acertos/erros/brancos com soma diferente do total; inéditas/repetidas com soma diferente do total; e classificação acima de `4`. Confirme que cada caso é rejeitado.
5. Edite data, item, fonte e contagens; depois edite as classificações. Em dois clientes, salve a mesma versão e confirme que o segundo recebe conflito de concorrência.
6. Simule falha de rede ao criar: confirme que o formulário permanece e não há sucesso; reconecte e tente novamente com a mesma operação. Confirme que há uma única bateria.
7. Feche e reabra o app e confirme persistência. Anule a bateria com a confirmação explícita; confirme que permanece no histórico como anulada e deixa de contar em Hoje.
8. Crie outra bateria ativa para hoje e confirme novamente que ela aparece em Hoje exatamente uma vez.
9. Entre na conta B e confirme que nenhum registro da conta A pode ser lido, editado ou anulado.
