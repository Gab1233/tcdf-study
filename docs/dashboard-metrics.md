# Dashboard — métricas do Lote A

O Dashboard é uma camada exclusivamente de leitura. Todas as datas civis e a
conversão de `completed_at_utc` usam `America/Fortaleza`; o intervalo selecionado
é inclusivo.

## Metodologia

- **Planejado:** soma de `planned_duration_seconds` dos blocos cuja data pertence
  ao período e cujo estado é `PLANNED`, `PARTIALLY_COMPLETED` ou `COMPLETED`.
  Blocos `CANCELLED` e `RESCHEDULED` não entram.
- **Realizado:** soma exclusiva de
  `study_session_day_allocations.actual_duration_seconds` no período.
- **Planejado × realizado:** diferença = realizado − planejado; percentual =
  realizado ÷ planejado × 100. Sem planejado, o percentual é exibido como “—”.
- **Distribuição por disciplina:** cada alocação de uma sessão com um item é
  atribuída integralmente a esse item. Com múltiplos itens, aplica-se à alocação
  a proporção `duração real do item ÷ duração real da sessão`. Eventual parcela
  sem duração de item suficiente permanece como “Conteúdo não atribuído”, para
  que a soma nunca duplique nem perca tempo. O item sobe pela hierarquia até o
  ancestral `SUBJECT`. Percentual = segundos da disciplina ÷ total realizado.
- **Ritmo:** soma de alocações e volume de questões por data civil; dias sem fatos
  são zero.
- **Cobertura declarada do plano (situação atual):** parte dos itens atualmente
  incluídos e remove todo item incluído que possua descendente também incluído.
  Um item contável é iniciado se `current_study_state <> NOT_STARTED`. Cobertura
  = iniciados ÷ total contável × 100. Não mede domínio, proficiência ou retenção.
- **Questões:** somente baterias `ACTIVE` com origem `PRACTICE` e `study_date` no
  período. Primeiro são somados total, acertos, erros, brancos, inéditas e
  repetidas; só então são calculados: líquido Cebraspe = acertos − erros; bruto
  = acertos ÷ total × 100; líquido percentual = (acertos − erros) ÷ total × 100.
  Simulados e discursivas não entram.
- **Inéditas/repetidas:** exibidas apenas como volume e como parcela do volume
  total. O schema não cruza exposição com resultado, portanto não há acurácia ou
  líquido por exposição.
- **Metas:** somente versões `ACTIVE` de metas semanais de tempo, persistidas e
  integralmente contidas no filtro. Para cada semana, resultado é a soma das
  alocações daquela semana; diferença = resultado − meta e atingimento =
  resultado ÷ meta × 100. Outros tipos de meta não são fabricados.
- **Revisões:** previstas excluem `CANCELLED` e `RESCHEDULED`; realizadas usam o
  dia civil de `completed_at_utc`; atrasadas agora são as `SCHEDULED` anteriores
  ao dia atual em Fortaleza. Resultados qualitativos são contagens, não notas.
- **Simulados:** somente `ACTIVE` no período, separados de questões. As três
  partes são somadas antes das mesmas fórmulas Cebraspe.
- **Discursivas:** somente `ACTIVE`. Cada nota corrigida é convertida pela sua
  própria escala (`score_value ÷ score_max × 100`) e a média é feita apenas entre
  esses percentuais. Práticas sem nota ficam fora do denominador.

Toda divisão por zero produz ausência matemática (“—”), nunca `NaN`, `Infinity`
ou um percentual artificial.

## Roteiro manual único

1. Em uma conta com dados conhecidos, conferir Hoje, 7 dias, 30 dias e um
   período personalizado inclusivo; tentar também início posterior ao fim.
2. Conferir tempo planejado, realizado, diferença e percentual diretamente com
   os fatos persistidos.
3. Conferir que a soma da legenda por disciplina fecha com o total realizado e
   com o centro da rosca; validar duração e percentual de cada legenda.
4. Conferir questões, acertos, erros, brancos, líquido, bruto, líquido percentual
   e amostra; confirmar que simulados não aparecem nessa métrica.
5. Conferir inéditas e repetidas apenas em volume e a mensagem de limitação.
6. Criar uma hierarquia com pai e filho incluídos e conferir a cobertura sem
   dupla contagem e sem alteração automática de estado.
7. Conferir uma meta semanal de tempo inteiramente contida no filtro, revisões
   previstas/realizadas/atrasadas, simulados e discursivas com e sem nota.
8. Repetir com todos os conjuntos vazios e confirmar ausência de `NaN`,
   `Infinity`, `undefined` ou `null` visível.
9. Alternar filtros rapidamente e usar **Atualizar dados**; confirmar que resposta
   antiga não substitui a nova e que erro invalida todo o snapshot.
10. Validar o fluxo vertical e a rosca no Android e o grid, legenda e rolagem no
    Web.
11. Entrar com uma segunda conta e confirmar isolamento completo por RLS.

Não há migration nem ação manual no Supabase para este lote.
