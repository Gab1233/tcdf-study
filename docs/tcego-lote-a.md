# Substituir a preparação TCDF pelo TCE-GO

## Produto e fonte

O produto visível é exclusivamente **TCE-GO Study**, para Técnico de Controle Externo — Técnico Administrativo (A01), FCC. Os identificadores técnicos do aplicativo instalado (`tcdf-study`, `tcdfstudy`, `com.tcdfstudy.app`, projeto Expo/Supabase e hospedagem) permanecem inalterados.

O catálogo foi transcrito do Edital 01/2026 consolidado em 15/09/2026, Anexo II, páginas impressas 21–23, desde Conhecimentos Gerais até o fim de Gestão de Pessoas, antes do cargo B02. A cópia auditável está em `docs/TCEGO_A01_conteudo_programatico_consolidado_2026.txt`; o gerador preserva o texto, SHA-256, linhas de origem, IDs e stableKeys determinísticos. A estrutura atual resulta em 2 grupos, 14 disciplinas e 172 nós; a contagem é consequência da segmentação contextual, não uma meta.

Fonte: <https://www.concursosfcc.com.br/concursos/tcego125/edital_de_abertura_versaex771_o_15_09_2026_-_consolidado_com_retificacoes__1_.pdf>

## Banco preparado, não aplicado

Migrations `00100`–`00900` são histórico já aplicado e não devem ser modificadas ou reaplicadas. Após revisão:

1. confirmar `00100`–`00900` no histórico do ambiente;
2. aplicar `20260919001000_tcego_a01_catalog.sql`;
3. aplicar `20260919001100_tcego_transverse_rpc.sql`;
4. validar as RPCs autenticadas e RLS antes da publicação.

`01000` usa a chave única real `syllabus_nodes.stable_key`; `reviewed_by` permanece nulo. `01100` contém planejamento/realização transversal, origem atômica de baterias e escopo declarado de simulados. Nada foi aplicado remotamente neste lote.

Não é necessária limpeza para o funcionamento: o app e a exportação filtram exclusivamente o plano TCE-GO e não mostram dados TCDF. Caso o proprietário decida apagar legado posteriormente, isso deve ser objeto de script separado, transacional e parametrizado por conta — não faz parte desta entrega.

## Regras verificáveis

- Bootstrap idempotente: apenas 14 SUBJECTs ausentes, 7 A/7 B, `NOT_STARTED`, domínio não avaliado, V/D `USER_STRATEGY`; edições existentes não são sobrescritas.
- 19/09–02/10 alterna por data civil. 25/09 e 02/10 substituem a grade normal. Total: 10.245 min disciplinares + 675 min transversais = 182h.
- Blocos transversais têm categoria, orçamento/distribuído/restante e vínculo opcional na realização. Sessões/alocações são a fonte canônica de tempo; duração informativa do simulado não é somada.
- FCC usa acertos, percentual total e acurácia entre respondidas. Simulados são Gerais/Específicos e guardam escopo declarado independentemente do título.
- Redação é dissertativo-argumentativa. Na fase até 02/10 a sugestão é zero e qualquer prática é explícita; após 06/10 a modalidade está disponível sem carga ou frequência inventada.

## Roteiro manual após as migrations

1. Entrar com duas contas e confirmar que cada uma abre somente seu plano TCE-GO e mantém configurações próprias.
2. Confirmar 14 disciplinas, 7 A/7 B; editar V/D e duração, recarregar e confirmar preservação.
3. Em 25/09, planejar TEST 100 min e depois 65 min; conferir distribuído 165/restante zero.
4. Registrar 60 min vinculados e depois 105 min: o bloco deve passar de parcial para concluído. Excluir a segunda realização deve voltar a parcial.
5. Registrar 15 acertos, 4 erros e 1 branco: 75% total e aproximadamente 78,95% entre respondidas.
6. Criar simulados com título livre e escopos T1/T2/outro; diagnóstico deve usar o escopo declarado, nunca o prefixo do título.
7. Exercitar Redação planejada e sem bloco, pausa/retomada/finalização e registro pendente.
8. Exportar e confirmar escopo `TCEGO_A01_2026`, atividades transversais, referências e preferências do plano.

## Distribuição posterior — fora deste lote

```bash
npm ci
npm run export:web:production
npx --yes eas-cli@latest deploy # preview; validar URL e comportamento
npx --yes eas-cli@latest deploy:alias --prod --id=DEPLOYMENT_VALIDADO
npx --yes eas-cli@latest build --platform android --profile apk
```

Exports locais validam empacotamento, não equivalem a teste em dispositivo. Nenhum deploy ou build remoto foi executado nesta entrega.

## Interface e recuperação da UX — PR #15

A atualização textual foi reconciliada com o commit publicado `77a35d438133b8dbfa0c01c9a01b228770a4ca98`. As cinco partes da transferência foram verificadas: GZIP SHA-256 `696f6135621a1259f0c1913a842af291cdbe11a448d38d4ad8c0e9bc58724c5c`; patch original SHA-256 `c13d0ff1bccbf3565cf8bcb1b7cd553f9039db11ed7b7a666062448fbeb44ebf`. O patch original usa uma referência anterior e não deve ser aplicado diretamente sobre o PR atual.

- Edital: 2 grupos, 14 disciplinas e 156 tópicos reais, sem criar subtópicos. Numeração editorial calculada no catálogo completo, ordenada por `orderPath`, antes da busca. Referências oficiais existentes são preservadas; a numeração editorial não altera IDs, texto ou cobertura.
- Busca e disciplinas expansíveis mantêm contexto, texto selecionável e indicação de estado; é possível recolher os resultados da busca.
- Meu Plano: navegação por disciplina e conteúdo, filtro A/B/Todos pelo ciclo efetivo, ajustes avançados recolhidos e referências estratégicas separadas. Sobrescritas explícitas de tópicos continuam válidas mesmo quando diferem do ciclo da disciplina.
- Dificuldade e volume: cinco categorias textuais. Valores fracionados existentes são preservados ao editar outro campo; somente uma escolha explícita grava o inteiro correspondente. Volume representa extensão, não quantidade de tópicos nem dificuldade.
- Hoje: cronômetros, registros pendentes, resumo e Agenda precedem os formulários. Planejamento, cronômetro sem bloco, sugestão da data e Redação abrem por ações explícitas. Recolher um formulário não desmonta seus controles.
- Os seletores usam itens persistidos, mantêm caminhos hierárquicos e acompanham uma seleção válida feita externamente. A troca de filtro corrige uma seleção que deixou de estar disponível.

Não há alteração de migrations, autenticação, RLS, catálogo oficial ou dados remotos nesta recuperação. As correções anteriores de transversais, FCC, duração observada e idempotência foram preservadas. As capturas de revisão ficam fora do versionamento; ícones e demais assets do aplicativo permanecem no repositório.

Validação local da versão reconciliada: `npm ci`, `test:tcego`, `test:study-cycle`, `test:study-remodel`, `test:transverse`, `test:diagnostic`, `test:data-export`, `tsc --noEmit`, exports Web/Android e `git diff --check`. Os exports não constituem APK nem teste em dispositivo. O roteiro autenticado abaixo permanece necessário antes do merge e da distribuição.

Interações com Chromium e fixtures locais: formulário recolhido preserva o estado do componente filho; seleção externa do picker A→B permanece; filtros corrigem e limpam seleções inválidas; salvar apenas o estado no Meu Plano envia dificuldade 4,5 e volume 3,5 intactos; escolha explícita de “Muito alta” envia 5 e preserva o outro campo. As gravações foram interceptadas por um repository de teste, sem acessar contas ou dados do Supabase. Isso não substitui login real ou teste Android.

### Conferência manual curta

1. Em Edital, buscar um conteúdo, recolher/expandir resultados e limpar a busca; a numeração deve continuar igual.
2. Em Meu Plano, testar A/B/Todos, selecionar tópico e salvar apenas o estado de estudo: V/D fracionados devem permanecer intactos. Escolher explicitamente outra categoria deve salvar seu inteiro.
3. Em Hoje, preencher um planejamento, recolher e reabrir; confirmar valores e seleção. Repetir no cronômetro sem bloco e nos ajustes da grade.
4. Conferir uma data futura, 25/09 e 02/10; nenhuma realização deve surgir automaticamente. Testar os fluxos autenticados e Android real antes de publicar.

## Divisão editorial da leitura do Edital

A aba Edital possui uma hierarquia de leitura própria, definida em `src/domain/notice-reading-outline.ts`. O importador e o catálogo persistido continuam intactos. As referências desta visualização são editoriais; não são numeração da FCC nem novos IDs de itens de estudo. As contagens visíveis dizem explicitamente “tópicos de leitura”. Meu Plano, cronômetros, histórico, cobertura e domínio continuam usando os mesmos nós cadastrados.

Foram revisadas somente seis disciplinas: Administração Pública, CASP, Administração Geral, Administração Estratégica, Comportamento Organizacional e Gestão de Pessoas. As outras oito mantêm a divisão anterior. As regras são curadas por disciplina e preservam os trechos literais, inclusive a pontuação; não existe um corte global por ponto, vírgula ou ponto e vírgula.

- Administração Pública: títulos com dois pontos identificam os assuntos, descrições curtas permanecem juntas, e o bloco Gestão da Qualidade ganha 14 subdivisões. Princípios Básicos da Administração Pública é um tópico independente. O agrupamento sob Gestão da Qualidade acompanha a disposição textual, sem afirmar que todos esses assuntos sejam conceitualmente subordinados à qualidade.
- CASP: preservados os cinco tópicos; as NBC TSP são separadas por grupos normativos, sem expandir os intervalos nem inventar seus nomes. O prefixo NBC TSP é repetido na apresentação para dar contexto aos números. O MCASP mostra as quatro partes expressamente citadas; nenhuma Parte III foi acrescentada.
- Administração Geral e demais listas extensas: separação dos assuntos autônomos por ponto e vírgula e agrupamentos explícitos onde existe título introdutório. Pares e enumerações explicativas permanecem juntos.

Cada trecho editorial referencia o(s) nó(s) real(is) de origem; não pode ser usado como StudyPlanItem. Um eventual acompanhamento individual dessas subdivisões exigirá outro ajuste, com persistência aditiva e tratamento explícito da cobertura, sem redistribuir registros antigos automaticamente.

A numeração é calculada antes da busca; resultados mantêm seus títulos ancestrais. A busca ignora acentos e caixa. Cada disciplina permite abrir o texto original completo. Fonte remota cuja estrutura não corresponda às regras curadas volta à apresentação original, evitando perda de conteúdo.

Validação: `npm run test:notice-reading` reconstrói o texto das 14 disciplinas a partir dos trechos, confere as divisões das seis revisadas, as oito intactas, referências normativas, origem dos trechos, busca e fallback. O teste integra `validate:edital`. Conferência manual: abrir Administração Pública e CASP em desktop e celular, buscar um subtópico, conferir numeração e abrir/recolher o texto original. Nenhuma migration ou ação no Supabase é necessária para esta divisão de leitura.
