# Exportação JSON — Prompt 8, Lote C

## Contrato

O formato `1.2.0` é UTF-8, `application/json` e usa a versão real do aplicativo (`app.json`). A raiz contém `format_version`, `app_identifier`, `app_version`, `export_started_at`, `export_completed_at`, `time_zone`, `scope`, `counts_by_type`, `records`, `catalog_references`, `limitations`, `local_preferences`, `units` e `planning_references`.

Datas técnicas terminadas em `_at`/`_utc` são preservadas como ISO UTC retornado pelo banco. Datas civis e `time_zone` são preservados separadamente. Campos persistidos de duração do banco têm unidade **segundos**; valores das grades em `local_preferences` permanecem em **minutos**. Valores `null`, IDs reais, stable keys, estados, proveniência e vínculos não são sintetizados nem normalizados para zero. `declared_mastery_level` preserva o domínio declarado (inclusive `4` e `null`) sem convertê-lo em medição observada.

`counts_by_type` deve ser igual ao tamanho da coleção correspondente em `records`. A coleta inclui todos os planos TCE-GO da conta, inclusive arquivados, e todo o histórico ainda persistido. As consultas são paginadas, têm ordenação pela chave real e filtros `in(...)` particionados.

## Entidades e campos

A allow-list executável em `src/data/repositories/data-export-repository.ts` é a especificação normativa de campos. Ela cobre as tabelas pessoais existentes nas migrations 00100–00900 e os campos aditivos das migrations 01000–01200: planos e itens; cálculos/componentes/ajustes; metas e medições; estados e progresso; blocos/itens; sessões/itens/alocações; cronômetros/segmentos/operações; questões/erros; revisões; simulados; práticas discursivas; planejamento/alocações/segmentos/operações discursivas; e anotações/operações do Diagnóstico.

As referências de catálogo incluem o edital usado pelos planos e os nós referenciados, seus ancestrais e os nós originais que deram origem às subdivisões editoriais, com IDs, stable keys, nomes, versão e proveniência. O campo `active_for_study` distingue os itens atuais dos registros anteriores agrupados (`false`). Estes continuam exportados quando vinculados ao histórico ou usados como referência da divisão; estados, domínio, questões e tempo não são copiados para os novos filhos. Interfaces TypeScript sem tabela persistida não criam coleções artificiais.

`local_preferences` só lê as chaves conhecidas e isoladas por conta/plano: ciclo, grades e padrões de duração TCE-GO (`today-study-cycle`, `duration-grids` e `tcego-duration-defaults-v1`). A origem é `LOCAL_DEVICE`; as grades preservam seus valores originais em minutos. O exportador nunca enumera o armazenamento inteiro nem lê sessão, tokens ou rascunhos.

## Segurança e consistência

O repository usa o cliente autenticado e RLS, filtra os planos por `user_id`, valida pertencimento, unicidade e relações. Falha de qualquer página/tabela obrigatória cancela tudo. Não há gravação no Supabase, bootstrap, `getOrCreate`, upload ou envio automático.

Antes das migrations TCE-GO, apenas a ausência específica das novas colunas ativa a consulta legada: as linhas recebem `_schema_compatibility: "PRE_TCEGO_MIGRATION"` e a limitação aparece no arquivo. Antes da migration 01200, a ausência específica de `active_for_study` ativa uma consulta que mantém os demais campos do catálogo. As referências recebem `_schema_compatibility: "PRE_STUDY_UNITS_MIGRATION"`, sem inventar o campo ausente, e essa limitação aparece no arquivo. Ausência de outra coluna não aciona esse fallback. Falhas de rede, autorização ou RLS continuam cancelando a exportação; nunca são tratadas como schema antigo nem viram coleções vazias.

Consultas sucessivas não são uma fotografia transacional atômica. Início e fim são registrados e inconsistências relacionais evidentes pedem nova tentativa; recomenda-se não editar durante a coleta. Exclusões físicas são irrecuperáveis. Uma troca de conta/logout ou geração mais recente invalida o resultado anterior antes de exibir, baixar ou compartilhar.

No Android, cada temporário tem nome associado à operação. Falhas ou invalidações anteriores ao compartilhamento removem esse arquivo. Após o menu ser aberto, o temporário fica no cache por até 24 horas: `shareAsync` não informa quando o aplicativo destinatário terminou de lê-lo, portanto apagá-lo imediatamente seria inseguro. A limpeza é limitada aos arquivos criados por esta funcionalidade e não alcança cópias externas. Na Web, a URL de objeto é revogada após 60 segundos.

Este arquivo contém seus registros. A restauração automática ainda não está implementada.

## Exemplo sintético

```json
{
  "format_version": "1.2.0",
  "app_identifier": "tcdf-study",
  "app_version": "1.0.0",
  "export_started_at": "2026-09-11T12:00:00.000Z",
  "export_completed_at": "2026-09-11T12:00:01.000Z",
  "time_zone": "America/Fortaleza",
  "scope": { "account_id": "00000000-0000-4000-8000-000000000001", "contest": "TCEGO_A01_2026", "plans": "TCEGO_OWNED_INCLUDING_ARCHIVED" },
  "counts_by_type": { "study_plans": 1 },
  "records": { "study_plans": [{ "id": "00000000-0000-4000-8000-000000000002", "status": "ARCHIVED", "starts_on": null }] },
  "catalog_references": { "official_notices": [], "syllabus_nodes": [] },
  "limitations": ["EXEMPLO SINTÉTICO: consultas sucessivas não são atômicas."],
  "local_preferences": { "origin": "LOCAL_DEVICE", "note": "Exemplo sintético.", "entries": [] },
  "units": { "persisted_duration_fields": "SECONDS", "local_duration_grid_values": "MINUTES" }
}
```

## Roteiro manual

1. Entre em **Conta**, toque em **Gerar exportação JSON** e confirme que nada é gerado ao abrir a tela.
2. Confira carregamento, resumo, tentativa novamente após erro e aviso de dados pessoais/restauração indisponível.
3. Na Web, toque em **Baixar arquivo JSON**, abra o arquivo baixado e valide acentos/quebras de linha.
4. No Android/tablet, toque em **Salvar ou compartilhar arquivo**, selecione um destino e abra a cópia. A mensagem só confirma o fechamento do menu, não que o destino salvou.
5. Durante uma geração lenta, saia/troque de conta; confirme que resultado e ação desaparecem. Repita gerando A e depois B; A não deve substituir B.
6. Teste uma conta vazia, múltiplos planos e um arquivado. Evite alterações simultâneas ao validar uma exportação normal.
7. Antes de arquivar, rode `npm run export:check -- caminho/do/arquivo.json`. Ele confere formato, concurso, `export_completed_at` e se `counts_by_type` bate com `records`, e mostra só contagens, datas e o SHA-256. Guarde o arquivo fora do repositório: o `.gitignore` bloqueia `tcdf-study-export-*.json`.

Dependências adicionadas com `npx expo install`: `expo-file-system` e `expo-sharing`. Após atualizar: `npm install`. Não há migração ou comando Supabase.

Commit-base: `322ee9dc5bf9f777dd6f4ae25b12b585dfa8574a` (merge do PR #11). Todas as migrations 00100–00900 permanecem inalteradas.

**Prompt 8 — Lote C não requer ação manual no Supabase.**


## Compatibilidade da divisão individual

A versão 1.2.0 acrescenta `active_for_study` às referências, sem mudar as unidades nem o vínculo dos registros existentes. O exportador não aplica a migration 01200; o detalhamento individual completo depende de sua aplicação separada. As migrations 00100–01100 permanecem inalteradas nesta integração.

A migration 01300 acrescenta dez subtópicos de Legislação Institucional, mantendo os oito tópicos anteriores, seus IDs e textos. Esses pais continuam ativos; estado, domínio, tempo e questões já registrados permanecem neles e não são copiados para os filhos. A exportação mantém o contrato 1.2.0 e inclui as referências dos subtópicos efetivamente vinculados a itens pessoais, seus pais e fontes. O domínio consolidado passa a considerar as novas folhas sem atribuir a elas a avaliação anterior do pai.
