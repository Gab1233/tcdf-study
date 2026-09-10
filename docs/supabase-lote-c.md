# Supabase — Prompt 5, Lote C (catálogo e plano real)

Este lote carrega o catálogo oficial aprovado e persiste somente o plano e seus
itens. Não implementa realtime, sessões completas, questões, revisões,
simulados, discursivas, dashboard analítico ou diagnóstico.

## 1. Gerar e revisar o catálogo no terminal

Execute na raiz do projeto:

```bash
npm run import:edital
npm run validate:edital
npm run generate:catalog-seed
git diff --exit-code -- src/data/tcdf-analista-v2.ts supabase/seed.sql
```

O último comando deve terminar sem diferenças quando os arquivos versionados já
correspondem à fonte oficial. O gerador lê o dataset produzido pelo importador;
não edite `supabase/seed.sql` nem `src/data/tcdf-analista-v2.ts` manualmente.

## 2. Levar o catálogo ao Supabase

A migration do Lote A já deve estar aplicada. Para o fluxo manual:

1. Abra o projeto correto no Supabase Dashboard.
2. Entre em **SQL Editor > New query**.
3. No VS Code, abra `supabase/seed.sql`, copie o arquivo completo e cole no SQL
   Editor.
4. Clique em **Run** uma vez e aguarde a confirmação de sucesso.
5. O script executa em uma transação, faz `upsert` pelos UUIDs determinísticos e
   valida os totais antes do `commit`. Ele pode ser executado novamente sem
   duplicar edital, importação ou nós.
6. Não use secret key, `service_role` ou senha do banco no aplicativo. O SQL
   Editor executa a carga administrativa; o cliente continua usando apenas a
   publishable key e respeitando RLS.

Execute a validação no SQL Editor:

```sql
select
  count(distinct n.id) as notices,
  count(distinct i.id) filter (
    where i.execution_status = 'SUCCEEDED' and i.review_status = 'APPROVED'
  ) as approved_imports,
  count(distinct s.id) as nodes,
  count(distinct s.id) filter (where s.kind = 'SECTION') as groups,
  count(distinct s.id) filter (where s.kind = 'SUBJECT') as subjects,
  count(distinct s.stable_key) as unique_stable_keys
from public.official_notices n
join public.notice_imports i on i.official_notice_id = n.id
join public.syllabus_nodes s on s.official_notice_id = n.id
where n.stable_key = 'official-notice:tcdf:analista:v2';
```

Resultado esperado: `1`, `1`, `317`, `3`, `16`, `317`.

## 3. Operações persistidas pelo aplicativo

A camada `src/data/repositories` concentra todas as consultas. A tela não chama
o Supabase diretamente. Na primeira gravação, o repository cria um `StudyPlan`
`DRAFT`, sem datas ou valores estratégicos inventados. A combinação
`user_id + stable_key` e o tratamento de conflito evitam planos duplicados.

Para cada disciplina, tópico ou subtópico escolhido, o aplicativo faz upsert de
um único `StudyPlanItem` por `study_plan_id + syllabus_node_id`, persistindo:

- `study_cycle` (`A`, `B` ou `null`);
- `topic_priority` (`A`, `B`, `C` ou `null`);
- `difficulty` e `volume` (`1` a `5` ou `null`);
- `current_study_state` nos quatro estados oficiais;
- `included_in_plan`.

O estado `MASTERED` somente é salvo quando selecionado explicitamente. A mensagem
de sucesso aparece apenas após o Supabase devolver a linha gravada.

## 4. Teste manual Android e Web

1. Confirme que o `.env.local` do Lote B aponta para o projeto onde o seed foi
   aplicado e reinicie o Expo com `npx expo start --clear`.
2. Entre com a mesma conta no Android e na Web.
3. Abra **Plano** no Android, selecione uma disciplina ou tópico, altere o estado
   e pressione **Salvar no Supabase**. Aguarde a confirmação.
4. Na Web, abra **Plano** e pressione **Atualizar** (não há realtime). Confirme o
   mesmo estado e os demais campos escolhidos.
5. Feche e reabra ambos os clientes e confirme que os valores retornam do banco.
6. Saia e entre com uma segunda conta. Confirme que os itens da primeira conta
   não aparecem. Salve um valor diferente.
7. Volte à primeira conta e confirme que seu valor original permanece.

Para inspeção administrativa no SQL Editor, sem copiar IDs ou tokens para o app:

```sql
select p.user_id, count(distinct p.id) as plans, count(i.id) as items
from public.study_plans p
left join public.study_plan_items i on i.study_plan_id = p.id
group by p.user_id
order by p.user_id;
```

Cada conta deve possuir somente seu plano e seus itens. O isolamento efetivo das
requisições do aplicativo continua sendo imposto pelas políticas RLS do Lote A,
não por filtros visuais do frontend.

Pare aqui ao concluir os testes. Não avance para funcionalidades posteriores.
