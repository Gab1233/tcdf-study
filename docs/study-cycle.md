# Ciclo de estudos A/B

Esta é a definição canônica do projeto. Ela pertence à camada de domínio, usa os `stableKey`s exatos dos `SUBJECT`s do catálogo oficial e **não** é gravada em massa no Supabase. A implementação está em `src/domain/study-cycle.ts`.

Ao carregar um plano existente ou criar um novo, a aplicação materializa em lote somente os `StudyPlanItem`s ausentes desses 16 `SUBJECT`s. O bootstrap é idempotente, usa proveniência `USER_STRATEGY` / `canonical_subject_plan_bootstrap`, mantém `study_cycle = null` e nunca sobrescreve inclusão, ciclo, estado, dificuldade, volume, prioridade ou proveniência já existentes. Tópicos e subtópicos não são criados pelo bootstrap.

## Distribuição canônica

**Dia A:** Direito Constitucional; Direito Administrativo; Raciocínio Lógico e Matemática Financeira; Administração Financeira e Orçamentária (AFO); Língua Portuguesa; Lei Orgânica do TCDF e Regimento Interno; Conhecimentos do Distrito Federal e Política para Mulheres; e Noções de Primeiros Socorros.

**Dia B:** Regime Jurídico dos Servidores Públicos Civis do Distrito Federal (LC 840/2011); Gestão de Contratos; Análise de Dados, Noções de Estatística e Inteligência Artificial (incluindo Excel no conteúdo); Administração Geral e Pública; Direito Previdenciário; Noções de Direito Tributário; Lei Orgânica do Distrito Federal; e Noções de Direito Civil.

Discursiva é um treinamento separado do catálogo, disponível em ambos os ciclos nas modalidades Questão discursiva e Peça técnica — Informação, e nunca cria `StudyPlanItem` ou nó artificial. O calendário provisório apenas a sugere em 12, 15, 18, 21, 24 e 27/09/2026.

## Semântica e precedência

`studyCycle` (`A | B`) é o grupo operacional usado nas novas escolhas de planejamento. Ele é independente de `topicPriority` (`A | B | C`), que expressa prioridade. Também é independente de `includedInPlan`: inclusão apenas informa se o conteúdo faz parte da preparação atual.

O ciclo efetivo é resolvido somente para leitura, sem persistir herança, nesta ordem:

1. ciclo explícito do próprio item;
2. ciclo explícito do ancestral mais próximo;
3. ciclo canônico da disciplina `SUBJECT` ancestral;
4. sem ciclo (`null`) quando nenhuma regra resolve.

Assim, uma configuração explícita no tópico vence a disciplina canônica, um filho explícito vence o ancestral e um filho sem configuração herda o ancestral explícito mais próximo.

## Tela Hoje

O seletor **Dia A / Dia B / Todos** é somente um filtro de interface para novas escolhas em **Planejar bloco** e **Iniciar cronômetro sem bloco**. Ele nunca altera plano, itens, inclusão, ciclo ou fatos históricos e nunca escreve no Supabase.

A seleção começa em **Todos** e é persistida no AsyncStorage pela chave `tcdf-study:<user-id>:today-study-cycle`; portanto, é uma preferência local isolada por conta. Não há inferência pelo calendário nem alternância automática.

O calendário sugerido e o filtro são independentes: a referência 12/09/2026 inicia a alternância diária A/B somente como sugestão de grade; ela não muda o filtro. Em 30/09 prevalece diagnóstico/transição sem grade regular, e fora de setembro nenhuma grade é sugerida automaticamente.

Itens não incluídos nunca são oferecidos. Conteúdo defensivamente sem ciclo aparece em **Todos**, não em A/B, acompanhado de aviso. Para evitar listas extensas, cada fluxo usa um seletor compacto em dois níveis: primeiro a disciplina e depois somente os `StudyPlanItem`s persistidos daquela disciplina, mantendo o caminho hierárquico de tópicos e subtópicos.

A Agenda, o próximo bloco e o cronômetro ativo representam fatos e **nunca são filtrados** pelo seletor. Uma mudança posterior de ciclo só afeta novas escolhas; não reescreve blocos, sessões, questões, revisões, simulados ou discursivas.

## Roteiro manual

1. Abra Hoje, selecione Dia A e confirme as matérias A.
2. Selecione Dia B e confirme as matérias B; selecione Todos e confirme ambos os grupos.
3. Em Dia A, crie um bloco; mude para Dia B e confirme que o bloco A continua na Agenda.
4. Teste a seleção de conteúdo em “Iniciar cronômetro sem bloco” nos três filtros.
5. Feche e reabra o app e confirme a restauração do filtro.
6. Entre com uma segunda conta e confirme que ela começa em Todos (ou restaura apenas sua própria preferência).
