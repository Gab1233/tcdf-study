# Remodelagem do ciclo, cobertura e planejamento

## Frentes

O contador da tela Hoje representa `SUBJECT`s distintos alcançados pelos conteúdos disponíveis, e não o número de `StudyPlanItem`s. Assim, tópicos e subtópicos adicionais não aumentam a quantidade de frentes. A interface mostra separadamente frentes e conteúdos e respeita exclusões e sobrescritas explícitas de ciclo.

## Cobertura e domínio

**Itens iniciados** usa como denominador todos os 314 conteúdos do catálogo ativo (16 disciplinas, 87 tópicos e 211 subtópicos), mesmo sem `StudyPlanItem` ou fora do plano. Somente o estado explícito diferente de `NOT_STARTED` entra no numerador; estados não são herdados.

**Domínio declarado** é a avaliação explícita e editável em Meu Plano: Não avaliado, Inicial, Em desenvolvimento, Seguro ou Dominado. Ela persiste em `study_plan_items.declared_mastery_level` (migration aditiva 00800), sem preencher registros antigos. O consolidado usa folhas reais do catálogo — subtópicos, tópicos sem subdivisão ou disciplinas sem descendentes — e não propaga avaliações de pais.

Discursiva não pertence ao catálogo e fica fora das duas métricas.

## Durações e calendário provisório

As quatro grades iniciais somam 780 minutos. Alterações são salvas explicitamente no AsyncStorage em `tcdf-study:<user-id>:<plan-id>:duration-grids`; abrir a tela não sobrescreve valores salvos nem cria blocos. O botão “Usar padrão da frente” copia a sugestão para o bloco, cuja duração continua livre. Blocos já distribuídos na frente informam orçamento usado/restante, sem bloquear ajustes.

A referência civil absoluta é 12/09/2026 (Dia A com discursiva). A sugestão alterna A/B por dia e prevê discursiva em 12, 15, 18, 21, 24 e 27/09. Em 30/09 prevalece diagnóstico/transição de 8h, sem grade regular. A regra não se estende a outubro e não escolhe sábado reduzido. Ela não muda o filtro operacional, não cria blocos e não avança com abertura ou conclusão.

## Discursiva

Questão discursiva e Peça técnica — Informação compartilham um único orçamento de 150 minutos, distribuído em blocos com duração própria. O planejamento e o cronômetro segmentado usam `planned_essay_activities` (migration 00800), sem `SUBJECT` ou IDs fictícios. Pausa/retomada sobrevivem à reabertura; a finalização persiste a duração observada em segundos e entra em `REGISTRATION_PENDING`. O formulário existente é aberto com essa duração e usa o ID da atividade como operação idempotente; somente seu salvamento explícito cria/vincula a prática em `essay_practices` e conclui o fluxo.

Os segmentos são distribuídos por data civil em `America/Fortaleza`, inclusive ao atravessar meia-noite. Práticas manuais `ACTIVE` com duração declarada entram nos tempos; quando vinculadas a cronômetro, somente as alocações observadas entram, evitando duplicação. Editar a prática não reescreve os segmentos; anulá-la preserva a execução observada como fato histórico, enquanto uma prática manual anulada deixa de contribuir.

Até a migration 00800 ser revisada e aplicada posteriormente, domínio e planejamento/cronômetro de discursiva não funcionam no ambiente remoto. Nenhuma migration foi aplicada nesta entrega. A criação e o vínculo da prática originada no cronômetro são atômicos pela RPC `save_linked_essay_practice`, inclusive em retries.

O SQL pode ser exercitado de forma reproduzível, sem acesso automático ao ambiente remoto, com `LOCAL_DATABASE_URL`, `TEST_STUDY_PLAN_ID` e `npm run test:essay-sql` em um Supabase/PostgreSQL local isolado.
