# Prompt 6 — Lote A: aplicação e teste manual

## Aplicar no Supabase

Aplique a migration `supabase/migrations/20260910000200_manual_study_sessions.sql` no projeto usado pelos clientes. Pela CLI vinculada ao projeto, execute:

```bash
npx supabase db push
```

Não é necessário alterar chaves do cliente nem desabilitar RLS. Depois do `db push`, reinicie/atualize os clientes para que a função RPC e as tabelas estejam disponíveis.

## Roteiro manual Android ↔ Web

1. Entre no celular e na Web com a mesma conta e confirme que há ao menos um item incluído em **Plano**.
2. No celular, abra **Registrar**, preencha disciplina/item, tipo, data, tempo realizado, tempo planejado opcional e observação, e toque em **Salvar no Supabase**.
3. Confirme que a mensagem de sucesso só aparece depois da resposta do Supabase. Para simular falha, desligue a conexão antes de salvar: deve aparecer erro e o formulário deve permanecer preenchido; religue e tente novamente.
4. Abra/atualize **Registrar** na Web e confirme que a sessão aparece em **Registros recentes**.
5. Na Web, clique em **Editar**, altere um campo e salve. Atualize no celular e confirme a correção.
6. Feche e reabra os dois clientes e confirme a persistência.
7. Em uma sessão de teste, clique em **Excluir**, confira que nada é removido antes de **Confirmar exclusão**, confirme e atualize ambos os clientes.
8. Entre com uma segunda conta e confirme que nenhuma sessão, bloco ou relação da primeira conta aparece ou pode ser alterada.
9. Para verificar idempotência, provoque um retry da mesma tentativa de criação (por exemplo, resposta lenta seguida de novo envio sem limpar o formulário) e confirme que há somente uma sessão com aquela operação.
