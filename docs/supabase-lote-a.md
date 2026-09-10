# Supabase — Prompt 5, Lote A

Este lote prepara **somente a fundação do banco**. Ele não instala o cliente
Supabase no aplicativo, não implementa autenticação e não persiste dados pelas
telas. Os lotes B e C dependem de autorização explícita.

## 1. Ações no painel Supabase

Pare ao concluir estas ações e confirme o resultado antes de avançar para os
lotes seguintes.

1. Acesse [supabase.com/dashboard](https://supabase.com/dashboard), entre na sua
   conta e clique em **New project**.
2. Escolha a organização, informe um nome como `tcdf-study` e selecione uma
   região próxima dos usuários.
3. Crie uma senha forte para o banco e guarde-a em um gerenciador de senhas.
   **Não envie essa senha no chat e não a salve no repositório.**
4. Clique em **Create new project** e aguarde o provisionamento terminar.
5. Abra **Project Settings (ícone de engrenagem) > API Keys**. Copie apenas:
   - a **Project URL**; e
   - a chave **Publishable** (`sb_publishable_...`).
6. No VS Code, copie `.env.example` para `.env.local` e substitua somente os
   dois placeholders. `.env.local` é ignorado pelo Git. Não use `secret`,
   `service_role` nem a senha do banco no aplicativo.
7. Para o fluxo manual inicial, abra **SQL Editor > New query**. Abra no VS Code
   o arquivo `supabase/migrations/20260910000100_lote_a_foundation.sql`, copie
   seu conteúdo completo, cole no editor e clique em **Run** uma única vez.
8. Confirme que a execução terminou com sucesso. Em **Table Editor**, verifique
   a presença das 14 tabelas descritas abaixo. Não desligue RLS.
9. Execute as consultas da seção **Testes no SQL Editor**. Elas são somente de
   inspeção e não exigem credenciais no texto SQL.

Se o passo 7 falhar, não tente desabilitar RLS e não repita trechos isolados.
Copie apenas a mensagem de erro (sem credenciais) para diagnóstico. A migration
é transacional quando aplicada pelo CLI; o SQL Editor também executa o script
como uma solicitação, mas a confirmação visual deve ser conferida antes de uma
nova tentativa.

## 2. SQL

A migration versionada cria:

- catálogo oficial: `official_notices`, `notice_imports`, `syllabus_nodes`;
- planejamento: `study_plans`, `study_plan_items`;
- prioridade e domínio fundamentais:
  `structural_priority_calculations`, `structural_priority_components`,
  `essay_priority_adjustments`, `mastery_targets`,
  `perceived_mastery_measurements`, `observed_performance_measurements`,
  `study_state_transitions`, `study_state_recommendations` e
  `study_activity_progress`.

Todos os identificadores são `uuid`. Somente dados pessoais novos recebem
`default gen_random_uuid()`; os UUIDs determinísticos do catálogo serão
preservados. `stable_key` continua sendo identidade lógica única, enquanto as
relações usam UUID. Checks preservam os valores independentes de
`study_cycle` (`A | B`), `topic_priority` (`A | B | C`) e os quatro estados de
estudo. Não há regra que transforme progresso em `MASTERED`.

As constraints compostas também impedem que um item de plano aponte para um nó
de outra edição do edital, que a hierarquia ou as importações de um nó atravessem
edições e que uma recomendação use a transição de outro item. Cada execução do
importador mantém seu próprio registro de auditoria; os campos de origem possuem
um índice de consulta não único. Percentuais líquidos Cebraspe aceitam `-100` a
`100`, enquanto as demais métricas percentuais permanecem entre `0` e `100`.

Nenhuma extensão adicional é habilitada. Nas versões de PostgreSQL suportadas
pelo Supabase, `gen_random_uuid()` está disponível nativamente.

### RLS

- O catálogo tem política apenas de `SELECT` para `anon` e `authenticated`, e
  somente expõe editais, importações e nós associados a uma importação com
  execução `SUCCEEDED` e revisão `APPROVED`.
  Os privilégios de escrita desses papéis são explicitamente revogados; não há
  políticas de `INSERT`, `UPDATE` ou `DELETE` para o aplicativo.
- `study_plans.user_id` referencia `auth.users(id)`. As quatro operações pessoais
  exigem que `user_id = (select auth.uid())`; `INSERT` e `UPDATE` também usam
  `WITH CHECK`.
- Cada tabela descendente tem políticas separadas para `SELECT`, `INSERT`,
  `UPDATE` e `DELETE`. A propriedade é verificada no banco percorrendo as FKs
  até `study_plans`; nenhum isolamento depende de filtro do frontend.

### Estratégia reproduzível para o edital v2

Ao encerrar o Lote A, `supabase/seed.sql` era deliberadamente vazio. No Lote C,
posteriormente autorizado, ele passou a ser produzido por um gerador que consome
exclusivamente os exports do pipeline existente:

```text
docs/TCDF_Analista_conteudo_programatico_v2.txt
  -> scripts/import-tcdf-edital.js
  -> scripts/validate-tcdf-edital.js
  -> src/data/tcdf-analista-v2.ts
  -> SQL idempotente e revisável
```

Esse SQL insere na ordem `official_notices`, `notice_imports` e
`syllabus_nodes`, com `ON CONFLICT` apenas nas identidades determinísticas do
catálogo, em uma única transação. Cada tentativa de importação deve gerar um
novo UUID e um registro de auditoria, mesmo quando arquivo, parser e algoritmo
forem iguais. A importação persistida e aprovada registra `execution_status =
'SUCCEEDED'` e `review_status = 'APPROVED'`, sem modificar os 317 nós para obter
a aprovação. O dataset gerado não deve ser editado à mão. A carga continua fora
do Lote A e só é executada no Lote C autorizado.

## 3. Arquivos do VS Code

- `supabase/config.toml`: configuração local criada pelo Supabase CLI.
- `supabase/migrations/20260910000100_lote_a_foundation.sql`: schema completo,
  constraints, índices, grants, RLS e políticas.
- `supabase/seed.sql`: marcador explícito da carga futura do catálogo.
- `.env.example`: nomes e placeholders seguros das variáveis públicas futuras.
- `.gitignore`: bloqueia arquivos `.env*`, exceto o exemplo seguro.

Arquivo local a criar manualmente (não versionado):

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUBSTITUA_PELA_SUA_CHAVE
```

## 4. Comandos no terminal

O painel e o SQL Editor são suficientes para o primeiro fluxo manual. Como
alternativa futura, depois de instalar Docker e autenticar o Supabase CLI:

```bash
npx supabase start
npx supabase db reset
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

`supabase login` abre o fluxo próprio do CLI. Não grave token, senha ou string
de conexão em arquivos versionados. Antes de `db push`, confira que o projeto
vinculado é o projeto de desenvolvimento correto.

## 5. Testes

### Testes no SQL Editor

Depois de aplicar a migration, execute cada bloco separadamente.

```sql
-- Deve retornar 14 linhas, todas com rowsecurity = true.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'official_notices', 'notice_imports', 'syllabus_nodes', 'study_plans',
    'study_plan_items', 'structural_priority_calculations',
    'structural_priority_components', 'essay_priority_adjustments',
    'mastery_targets', 'perceived_mastery_measurements',
    'observed_performance_measurements', 'study_state_transitions',
    'study_state_recommendations', 'study_activity_progress'
  )
order by tablename;
```

```sql
-- Deve retornar 47 políticas: 3 leituras do catálogo e 44 políticas pessoais.
select count(*) as policy_count
from pg_policies
where schemaname = 'public';
```

```sql
-- Catálogo: somente SELECT deve aparecer para anon/authenticated.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('official_notices', 'notice_imports', 'syllabus_nodes')
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;
```

Não crie usuários nem teste login neste momento; isso pertence ao lote B. Não
insira planos ou estados pelas telas; isso pertence ao lote C.
