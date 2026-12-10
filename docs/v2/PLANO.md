# Plano v2 — app enxuto, concurso como pacote de dados

Esboço em revisão na branch `confef`. Nada aqui entra na `main` sem aprovação.

## Decisões tomadas (07/12/2026)

| Tema | Decisão |
| --- | --- |
| Banco | **Supabase enxuto**: banco novo e pequeno; o edital vive no app, não no banco. |
| Cortes | Discursivas complexas, atividades transversais e grades de duração. |
| Simulados | Sem lista fixa de avaliações no app: você registra cada simulado com o título que quiser (prova existente ou gerada por IA). |
| Revisto após o 1º esboço | A situação de cada subtópico (Iniciado, Consolidado, Dominado) **fica**, marcada à mão ao registrar. O IPE fica como referência no Progresso. Nenhuma tela mostra a numeração interna do edital (18.2.x): só o número do tópico e do subtópico, como no edital. |
| TCE-GO | Exportar tudo em JSON e guardar fora do app; o CONFEF começa limpo ("não misturar concursos"). |
| Trabalho | Branch `confef` no GitHub; a `main` só muda com aprovação. |

## Princípio central

**Trocar de concurso = trocar uma pasta de dados.** Nenhuma tela, regra ou tabela cita
um concurso pelo nome. Tudo o que é específico do concurso fica em
`src/contests/<id>/`:

| Arquivo | O que é | Quem escreve |
| --- | --- | --- |
| `edital-conteudo.txt` | Conteúdo programático copiado do edital, um parágrafo por matéria | Você (colar do PDF) |
| `edital.json` | Árvore matéria → tópico → item | Gerado por `scripts/edital-to-json.mjs` |
| `contest.json` | Banca, pontuação, blocos, frentes, ciclo, fases, revisões, avaliações | Você + IA, a partir do seu plano |

`scripts/check-contest.mjs` garante que todo tópico do edital pertence a uma frente,
que folgas e plantões fecham a carga e que o IPE bate com a fórmula.

Para um concurso futuro: nova pasta, colar o edital, montar `contest.json`, rodar o
verificador. Zero alteração de código ou de banco.

## Navegação: 5 abas

| Aba | Mostra |
| --- | --- |
| **Hoje** | Folga ou Plantão, ciclo e dia, horas feitas × previstas, cronômetro, frentes do dia (cada uma com ▶) e **estudo extra**: conhecimento → matéria → tópico, para cronometrar fora do roteiro |
| **Registrar** | Quatro registros manuais: **Estudo** (dia do estudo, conhecimento, matéria, tópico, os subtópicos que você cobriu com a situação de cada um, minutos, atividade Teoria/Questões/Revisão livre/Misto, questões inéditas/repetidas/IA com certas, erradas e brancos em lotes por subtópico, e "O que você fez" em texto livre), **Revisão** (fila D0→D30 com reteste e veredito), **Simulado** (título livre escrito por você, 120 itens por bloco, causa dos erros) e **Discursiva** (CAC, OT, DLP). O botão **Histórico** lista tudo o que foi registrado, dia a dia |
| **Edital** | Blocos → matérias → tópicos; toque no tópico para ver os subtópicos. Só leitura |
| **Progresso** | **Visão geral** (o antigo dashboard: tempo, questões, revisões, simulados, discursivas, trajetória aspiracional, nota líquida por bloco, ritmo, orçamento de horas, cobertura, IPE × tempo), **Por matéria** (frente → tópico → subtópico com situação, acerto e n) e **Diagnóstico** (texto para colar na conversa com a IA, aberto por um botão redondo no topo) |
| **Mais** | Concurso e datas, Plano A/B, metas e faixas, diário, exportar, conta |

O cronômetro ativo vira uma barra fixa visível em todas as abas.

### Cronômetro, registro e revisões

- O cronômetro fica em **Hoje** (um por vez): ▶ numa frente do dia, num item do plantão ou no
  estudo extra. "Finalizar e registrar" abre Registrar › Estudo com os minutos preenchidos.
  Sem cronômetro, basta digitar os minutos.
- Esqueceu de registrar? O registro tem o campo **dia do estudo** (padrão: hoje). Um estudo
  lançado depois entra no Histórico no dia certo, e a revisão D1 conta a partir desse dia:
  se a data já passou, ela aparece na fila como revisão para hoje.
- Um registro de estudo pode cobrir **vários subtópicos** do mesmo tópico (ex.: 3h de RLM
  em 1.2, 1.3 e 1.4). Cada subtópico marcado mostra se já está na fila de revisão e recebe a
  sua situação.
- As questões entram em **lotes**, cada um ligado a um subtópico (ou "Vários"), para o acerto
  por subtópico sair certo.
- **O que você fez**: texto livre opcional (o que estudou, onde travou). Aparece no
  Histórico e nas anotações do Diagnóstico.
- A revisão é **por subtópico**, não por frente. O **primeiro** registro de um subtópico cria
  a revisão D1 (dia seguinte). Registros seguintes do mesmo subtópico não criam revisão nova.
- **Revisão livre** (em Estudo) soma tempo e questões, mas não cria nem muda revisões. As
  revisões marcadas (D1, D3, D7, D14, D30) se registram em Registrar › Revisão.
- **Como revisou**: *De memória* (fecha o material, explica a regra, confere na fonte; sem
  questões), *Questões* (resolve questões do subtópico, de preferência novas, e refaz as que
  errou; entram em lotes com origem Inéditas/Repetidas/IA) ou *Áudio* (pergunta, pausa,
  resposta de memória, conferência).
- **Avaliação** que você dá: Forte (avança um intervalo), Bom (repete o intervalo com outra
  pergunta), Parcial (volta um intervalo), Fraco (volta para D1). O app sugere pela revisão:
  85%+ nas novas e explicou = Forte; 85%+ sem explicar, ou só refeitas = Bom; 65–84% =
  Parcial; abaixo de 65% = Fraco. Base: "se acertar e justificar, amplie o intervalo"; "um
  acerto por reconhecimento pede outra pergunta"; "falha encurta o intervalo"; "desconhece a
  regra: reconstrua um exemplo guiado" (manual A/B p. 10, guia pp. 20 e 22). As quatro palavras
  e o "volta um intervalo" do Parcial são a tradução proposta dessas regras.
- O Progresso mostra revisões feitas × previstas, a contagem por avaliação e por modo.
- Estudo extra conta no Progresso e no Diagnóstico como "extra", fora do plano do dia.

### Período e fases

- Progresso e Diagnóstico usam o mesmo seletor de período (decidido em 08/12/2026):
  - **8 dias** = a **semana** do plano: blocos fixos de 8 dias contados desde 07/12 (07–14/12,
    15–22/12…), dois ciclos (2 folgas A, 2 folgas B e 4 plantões). Mostra a semana atual, do
    1º dia dela até hoje ("Semana 1 · 07/12 a 14/12 · dia 2 de 8, hoje em andamento"). As setas
    ‹ › mostram as semanas anteriores, inteiras. "Semana" para não confundir com o ciclo de 4
    dias da aba Hoje.
  - **Fase** (a fase atual, do início dela até hoje), **Tudo** (desde 07/12, até hoje) e
    **Personalizado** (campos De e Até).
- As opções prontas incluem o dia de hoje, em andamento: enquanto o dia não acaba, o tempo
  feito de hoje ainda puxa a porcentagem para baixo.
- Horas **previstas** = minutos do Plano A/B nas folgas (e plantões) do período; horas
  **feitas** = minutos registrados com dia do estudo dentro do período.
- O gráfico da trajetória e a barra das fases mostram sempre o plano inteiro (07/12 a 07/03).
- Fases (nomes do PDF de metas por fase): I Aquisição 07/12–16/01 (41 dias), II Consolidação e
  transferência 17/01–05/02 (20), III Saturação adversarial 06/02–20/02 (15), IV Lapidação final
  21/02–06/03 (14). O cartão das fases fica fixo no topo do Progresso ("onde você está"):
  dias até a prova, barra das fases e a fase atual com as metas dela. As metas de todas as
  fases ficam em Mais › Metas e faixas. Nomes e
  metas de cada fase estão no `contest.json` (o verificador confere que somam os totais).

### Tempo e questões por período (só números do plano)

- **Tempo por matéria** (pizza): tudo o que foi registrado no período (folgas, plantões e
  extra). A cor é o bloco; tocar numa fatia ou matéria mostra horas e %. Cada bloco mostra o
  seu peso no plano (29%, 24%, 47% = 174, 144 e 282 das 600h).
- **Orçamento de horas**: feito ÷ previsto no período. Previsto = minutos do Plano A/B nas
  folgas e plantões do período (os slots de erros antigos do plantão ficam fora dos blocos).
  Em **Tudo**, previsto = o plano inteiro (174h, 144h, 282h; 600h nas disciplinas).
- **Questões**: metas do PDF "Metas de Questões e Pontuação por Fase" (07/12/2026), cadastradas
  como metas iniciais **editáveis** (Mais › Metas):

  | Fase | Inéditas | Repetidas | Resoluções | Líquidos nas inéditas | Acerto | Aproveitamento |
  | --- | --- | --- | --- | --- | --- | --- |
  | I Aquisição | 1.600 | 400 | 2.000 | 800 | 75% | 50% |
  | II Consolidação e transferência | 1.100 | 600 | 1.700 | 770 | 85% | 70% |
  | III Saturação adversarial | 600 | 500 | 1.100 | 510 | 92,5% | 85% |
  | IV Lapidação final | 700 | 500 | 1.200 | 665 | 97,5% | 95% |
  | Total | 4.000 | 2.000 | 6.000 | 2.745 | | |

  Marcos acumulados: 16/01 1.600 inéditas (2.000 resoluções, 800 líquidos); 05/02 2.700
  (3.700, 1.570); 20/02 3.300 (4.800, 2.080); 06/03 4.000 (6.000, 2.745). Meta imediata: 70
  inéditas por folga e 20 por plantão (180 por ciclo; 290 em 7 dias com 3 folgas, 340 com 4).
- Como o Progresso usa as metas: **8 dias** e **Personalizado** somam 70 por folga e 20 por
  plantão do intervalo, e o líquido esperado = inéditas × aproveitamento da fase (mesma conta
  do PDF); **Fase** usa a tabela acima; **Tudo** usa o total e mostra o próximo marco.
- Questões de simulado entram nas inéditas, sem contar duas vezes; o líquido dos simulados fica
  à parte (trajetória). Questões de IA ficam à parte. Questões novas feitas numa revisão contam
  como inéditas; refeitas, como repetidas.

### Projeção e trajetória

- **Nota líquida projetada** = líquido por questão nas inéditas do período × itens que cada
  matéria deve ter na prova (estimativa do plano); soma por bloco e no total. Tocar no bloco
  mostra as matérias.
- No gráfico da trajetória aspiracional, **Sua trajetória** ganha um ponto por semana com a
  mesma conta, feita só com as questões daquela semana. Simulados entram como pontos à parte.

### Como o acerto é calculado

- **Acerto** = certas ÷ (certas + erradas), só nas questões **inéditas** registradas em
  Registrar › Estudo. Brancos não entram. Repetidas e de IA aparecem à parte.
- **Bruto** = certas ÷ total; **líquido** = certas − erradas (regra Quadrix).
- Cada número mostra a base: o período e o **n** (quantas questões respondidas). No
  Progresso › Por matéria, o acerto aparece por frente, por tópico e por subtópico.
- Referências por fase (PDF de metas): acerto 75 / 85 / 92,5 / 97,5% e aproveitamento líquido
  50 / 70 / 85 / 95%. Aproveitamento líquido = (certas − erradas) ÷ inéditas.
- A **situação** (Iniciado, Consolidado, Dominado) é a sua avaliação, marcada à mão;
  não é calculada a partir do acerto.

### Como o app sabe se hoje é Folga A ou B

Folgas e plantões seguem a sua escala real, não o calendário. Ao abrir o app, a tela
Hoje pergunta uma vez "Hoje é folga ou plantão?". O app alterna A/B sozinho a cada folga
e o plantão herda a variante da folga anterior. Na reta final, com folgas seguidas,
basta marcar "folga" todos os dias.

## Banco enxuto

Migração `supabase/migrations/20261208001400_v2_registros.sql`: nove tabelas, todas com
`user_id`, `contest_id` (ex.: `confef-412-2026`) e RLS `user_id = auth.uid()`. Ela só
**acrescenta**: nenhuma tabela do TCE-GO é alterada ou apagada. Três nomes do rascunho já
existiam no banco antigo e mudaram (`study_sessions` → `study_logs`, `reviews` →
`spaced_reviews`, `mock_exams` → `practice_exams`).

| Tabela | Campos principais |
| --- | --- |
| `day_log` | data, tipo (`FOLGA`/`PLANTAO`), variante (`A`/`B`) |
| `study_logs` | data, frente, tópico, subtópicos cobertos (lista), minutos, atividade (teoria/questões/revisão livre/misto), extra (sim/não), o que você fez (texto) |
| `question_logs` | registro de estudo ou revisão, subtópico (um por lote, opcional), origem (`INEDITA`/`REPETIDA`/`IA`), certas, erradas, brancos, caderno/banca; data e frente vêm do registro de origem |
| `spaced_reviews` | frente, subtópico, intervalo (D1…D30), data prevista, data feita, minutos, como revisou (memória/questões/áudio), explicou a regra, avaliação (`FRACO`/`PARCIAL`/`BOM`/`FORTE`); a próxima revisão aponta para a anterior; só uma pendente por subtópico |
| `practice_exams` | data, título livre, minutos, resultado por bloco (C/E/B), erros por causa; o líquido é calculado |
| `essays` | data, tema, minutos, linhas, CAC, OT, DLP, nota, quem corrigiu, texto |
| `journal` | data, texto livre (um por dia) |
| `edital_progress` | subtópico, situação (`INICIADO`/`CONSOLIDADO`/`DOMINADO`), marcado em |
| `user_settings` | ajustes seus sobre o pacote do concurso, como as metas editadas em Mais › Metas, para valerem no celular e na Web |

No banco ficam só três gatilhos pequenos: `updated_at`, a cópia da data e da frente para os
lotes de questões, e a proteção que impede reabrir uma revisão que já tem questões. As regras
(D1 no primeiro estudo, próximo intervalo pela avaliação) ficam no app, em
`src/domain/v2/reviews.ts` e `src/data/v2/store.ts`. Edital, frentes e metas iniciais não vão
para o banco, só os seus registros.

**Aplicar no Supabase** (uma vez, antes da etapa 7): Supabase › SQL Editor › New query, colar o
conteúdo da migração e rodar. O app atual continua funcionando, porque nada dele muda.

## O que sai do app atual

- Catálogos TCDF e TCE-GO em TypeScript (17 mil linhas) e as migrações de catálogo.
- Grades de duração por variante, atividades transversais, cronômetro de discursiva.
- Estados de estudo antigos e "proveniência" item a item (a situação manual substitui).
- Sobras do modelo do Expo (`animated-icon`, `web-badge`, `hint-row`, `collapsible`,
  `theme.ts`, `reset-project`).
- Telas avulsas (`metas`, `questoes`, `revisoes`, `simulados`, `discursivas`) passam a
  ser seções de Registrar, Progresso ou Mais.

## O que fica

Expo + Expo Router + Supabase (auth e sincronização), relatório para IA (Diagnóstico),
exportação JSON, publicação Web (EAS Hosting) e APK (EAS Build).

## Ferramentas

- `npm run check` = TypeScript + ESLint + Prettier + Vitest + verificador do pacote.
- Testes com **Vitest** no lugar dos scripts que transpilam TypeScript à mão.
- `AGENTS.md` com a arquitetura e as regras (vale para Claude e Gemini).
- Nome genérico do app e do pacote Android (ex.: "Study"), para não renomear a cada
  concurso. Mudar o pacote Android instala como um app novo no celular.

## Etapas

1. ✅ Branch `confef`.
2. ✅ Pacote CONFEF: edital (75 itens), 12 frentes, ciclo, fases, avaliações + verificador.
   As 7 avaliações saíram do `contest.json` na etapa 7 (os simulados agora têm título livre).
   Na etapa 7 o `contest.json` passou a usar os nomes de fase e as metas do PDF de metas
   (por fase, totais e 70/20 inéditas por folga/plantão). Falta: deixar as metas editáveis
   (Mais › Metas), junto com a aba Mais. Feito em 08/12/2026: Mais › Metas e faixas › Editar
   metas (questões por fase e meta do dia), salvas em `user_settings`; "Voltar aos números do
   plano" apaga o ajuste.
3. ✅ Esboço visual das 5 abas e das telas internas, fechado em 08/12/2026:
   [canvas do esboço](https://claude.ai/artifact/LvtdHubDjLjsbfZ7MZCsX1) (privado; abre na
   conta do Claude).
   Visual: fundo cinza-claro, tinta quase preta, verde-petróleo para a Folga A e ações,
   laranja-queimado para a Folga B e alertas; Space Grotesk nos números, Inter no texto.
4. ✅ Exportar e arquivar os dados do TCE-GO, concluída em 08/12/2026: exportação gerada
   no app atual e salva no Android. O app já exportava tudo (formato 1.2.0, planos
   arquivados incluídos). Ficaram o verificador `npm run export:check -- <arquivo>`, que
   confere formato, concurso e contagens sem mostrar o conteúdo, e a regra no `.gitignore`
   para o arquivo nunca entrar no repositório, que é público.
5. ✅ Limpeza + ferramentas, concluída em 08/12/2026:
   - `npm run check` (TypeScript, ESLint, Prettier, Vitest e os testes antigos) e `AGENTS.md`
     com a estrutura e as regras;
   - removidas as sobras do modelo do Expo, `goal-repository.ts` (sem uso) e `expo-device`;
   - Prettier só no código novo (`.prettierignore`); as telas antigas têm as regras do React
     Compiler como aviso até serem refeitas (`LEGACY_SCREENS` no `eslint.config.js`);
   - os testes antigos (`test-*.js`) saem junto com o código que testam nas etapas 6 e 7;
   - o catálogo TCDF sai na etapa 6, com o seed do banco;
   - o nome genérico do app fica para a etapa 8, porque muda o pacote Android.
6. ✅ Banco enxuto + camada de dados, concluída em 08/12/2026 (veja "Banco enxuto"):
   - migração com as nove tabelas, testada num Postgres local (PGlite) com RLS, restrições e
     gatilhos;
   - camada de dados em `src/data/v2/` com testes;
   - migração aplicada no Supabase em 08/12/2026 (SQL Editor), conferida: 9 tabelas com RLS,
     uma regra "só as minhas linhas" em cada, gatilhos, e sem acesso anônimo;
   - as tabelas e funções antigas do TCE-GO só saem depois, com o seu ok, junto com o catálogo
     TCDF e os testes antigos.
7. Telas novas, uma aba por vez, cada uma aprovada antes da próxima.
   - Registrar: feita e aprovada em 08/12/2026. Estudo, Revisão, Simulado, Discursiva e o
     Histórico (corrigir e apagar registros). Peças de tela em `src/ui/`, a aba em
     `src/features/registrar/`. Grava nas tabelas da etapa 6, já aplicadas no Supabase.
     Ficaram de fora por falta de fonte nos documentos: a trajetória 60/75 do simulado, as
     "16h de escrita" e o "tema dos conhecimentos específicos" da discursiva.
   - Hoje: feita e aprovada em 08/12/2026. Folga ou plantão (A/B automático,
     com "É B? Trocar" para corrigir), ciclo e dia, fase atual, feito × previsto (750 min na
     folga, 210 no plantão), inéditas do dia × meta 70/20, revisões vencidas, cronômetro (um
     por vez, pausa, descarte em dois toques) e estudo extra. "Finalizar e registrar" abre
     Registrar › Estudo com minutos, matéria e tópico; o cronômetro só fecha quando o estudo é
     salvo. A aba fica em `src/features/hoje/`; o cronômetro, em `src/domain/v2/timer.ts`.
     O subtítulo do dia mostra a fase atual, porque os subtítulos do esboço não têm fonte.
   - Edital: feita e aprovada em 08/12/2026. Blocos com os itens na prova,
     matérias (tópicos e subtópicos), tópicos com a folga A/B e a frente que os estuda; toque
     abre os subtópicos. Só leitura, a partir do `edital.json`. Fica em `src/features/edital/`.
   - Progresso › Visão geral: feita e aprovada em 08/12/2026. Período (8 dias,
     Tudo, Personalizado), barra das fases, cartões de tempo, questões, revisões,
     simulados e discursivas, nota líquida projetada por bloco e frente, ritmo diário, tempo por
     matéria, orçamento de horas, questões × metas, revisões, cobertura do edital, prioridade
     (IPE) × tempo e trajetória aspiracional. Fica em `src/features/progresso/`.
     O `contest.json` ganhou o envelope de horas (manual A/B: 174/144/282h por bloco e o que
     fica fora) e a trajetória (guia visual, V4: marco competitivo 60→105 e excelência 75→118);
     o verificador confere as somas. Os itens por frente da projeção são a estimativa do manual
     (matriz de prioridade), não a distribuição oficial.
   - Progresso › Por matéria e Diagnóstico: feitos em 08/12/2026, aguardando sua aprovação.
     Por matéria: frentes por IPE ou pior acerto; cada frente abre os tópicos e cada tópico os
     subtópicos, com situação, acerto e n das inéditas desde o início do plano e a próxima
     revisão. Diagnóstico (botão redondo no topo): mesmo seletor de período, seções que você
     liga e desliga, pergunta opcional, prévia e botão de copiar; o texto vai sem nome nem e-mail.
   - Ajustes do Progresso em 08/12/2026: semana de 8 dias com setas, fases fixas no topo, nota
     projetada com meta 115, superação 117–119, mínimo 34 e o próximo marco (competitivo e
     excelência), e o aviso das frentes sem questões no período.
   - Mais: feita em 08/12/2026, aguardando sua aprovação. Concurso ativo com as datas, Plano A/B
     (os 4 dias do ciclo, com os minutos), Metas e faixas (fases, faixas de acerto, mínimos e
     metas, trajetória, com as fontes), Diário (um texto por dia) e Conta (e-mail e sair). Fica
     em `src/features/mais/`.
   - Mais, 2ª entrega (08/12/2026, aguardando sua aprovação): Exportar dados (todas as tabelas
     da v2 num JSON `tcdf-study-export-v2-AAAA-MM-DD.json`, sem user_id) e Editar metas. As
     metas editadas valem no Progresso, no Diagnóstico e na meta do dia da aba Hoje.
   - Nota projetada: em cada barra de bloco, linhas do próximo marco competitivo, da excelência e
     do alvo, com os valores pequenos embaixo; pontinho claro no mínimo; mínimos numa nota
     discreta. O guia dá os marcos só para a nota total: por bloco, o marco é dividido pelo peso
     do alvo de cada bloco (38, 29 e 48 de 115), referência derivada e dita assim na tela.
     Setas ‹ › trocam o marco (anteriores e seguintes); o padrão é o próximo, automático.
   - Trajetória aspiracional: o valor de cada marco aparece junto do ponto, em cada data, e todas
     as datas aparecem embaixo (a que ficaria colada desce uma linha).
     O Simulado também põe a meta 115 e a superação no lugar do mínimo.
   - Barra de abas nova (08/12/2026, aguardando sua aprovação): Hoje, Registrar, Edital,
     Progresso e Mais com os ícones do esboço; sem login, Edital e Conta. As telas antigas
     (Plano, Dashboard, Diagnóstico) saíram da barra. Com um cronômetro ativo, uma faixa escura
     em cima das abas mostra a matéria e o tempo, com pausar/continuar; tocar nela abre Hoje.
     Na aba Hoje a faixa some, porque o cartão do cronômetro já está lá. Hoje e a faixa usam o
     mesmo estado, então pausar num lugar aparece no outro na hora.
8. ✅ Publicar Web e gerar APK, em 08/12/2026:
   - nome visível **CONFEF Study**; o pacote Android continua `com.tcdfstudy.app`, para o APK
     novo atualizar o app instalado (versionCode 4);
   - `confef` entrou na `main` pelo PR #16 (merge aprovado pelo dono);
   - Web publicada no EAS Hosting: https://tcdf-study-gab12324.expo.app
     (`npm run export:web:production` e depois `eas deploy --prod`);
   - APK gerado no EAS Build (perfil `apk`), link na página de builds do projeto no expo.dev.
9. Modo escuro (combinado na etapa 3 e esquecido na 7; feito em 08/12/2026):
   - botão redondo no topo da aba Hoje (lua/sol) troca entre claro e escuro; sem modo
     automático, a pedido do dono; começa no claro e a escolha fica guardada no aparelho;
   - cores escuras com os mesmos tons do esboço (`src/ui/palette.ts`), contraste conferido;
     todas as telas leem as cores pelo tema (`useTheme`/`createThemedStyles`); avisos e
     seletores do sistema acompanham o modo;
   - desde a auditoria de 09/12, trocar o modo repinta as telas na hora, sem voltar para Hoje;
     a tela de login e a de carregamento também seguem o modo.

## Pendências combinadas e auditoria (09/12/2026)

10. ✅ **Auditoria técnica, limpeza do legado e EAS Update** (`09/12/2026`, branch `confef`):
   - **Banco e segurança (`supabase/migrations/20261209001500_v2_security_rpcs.sql`)**: trigger cross-tenant `v2_spaced_reviews_guard` (impede referenciar `previous_id` ou `source_study_log_id` de outro usuário/concurso), imutabilidade de `user_id`/`contest_id` e 3 RPCs transacionais (`v2_register_study`, `v2_edit_study`, `v2_complete_review`) com fallback seguro no `store.ts`.
   - **Limpeza do legado TCE-GO**: removidas as rotas, catálogos (`17 mil` linhas), repositórios, componentes e scripts antigos; criada a tela v2 de login/cadastro (`src/features/conta/conta-view.tsx`) e `AuthLoadingScreen` v2 (`src/ui/auth-loading-screen.tsx`).
   - **EAS Update (SDK 57)**: `expo-updates` configurado com `runtimeVersion: { policy: "appVersion" }`, `updates.url`, canal `production` no `eas.json` e script `npm run update:android` + botão manual em `Mais › Conta`.
   - **Tema e metas**: tema migrado para React Context (`ThemeProvider` + `createThemedStyles`, sem Proxy nem desmontar a árvore ao trocar claro/escuro e sem divergence na Web SSR); metas voltam às do plano ao trocar de conta. (A memória das telas entre abas que veio junto foi desfeita na etapa 11.)
   - **Correções funcionais**: trajetória semanal alinhada a blocos de 8 dias (`WEEK_DAYS`), consulta de Progresso/Diário incluindo datas anteriores ao `inicioPlano`, cronômetro serializado que bloqueia navegação se falhar offline, reset de `nextDue` ao trocar avaliação na Revisão, remoção de lotes órfãos no Estudo, preservação do valor `0` em Simulado/Discursiva e campo de observações/anotações.
11. ✅ Revisão da auditoria pelo Claude, com ok do dono (09/12/2026):
   - desfeito a pedido do dono:
     - a memória das telas entre abas: cada aba volta a recarregar ao ser aberta (cada toque no
       cronômetro apagava essa memória inteira, então ela não ajudava);
     - a atividade volta a ser limpa depois de salvar um estudo;
     - sai a linha "Sem marcação" do Diagnóstico;
   - corrigido: estudo novo voltou a tirar a situação do subtópico desmarcado no formulário (a
     auditoria só fazia isso ao corrigir um estudo);
   - `npm run update:android` passa a pegar as variáveis do ambiente production do EAS (as mesmas
     do APK) e a mandar só para Android.
   - `@expo/ui`, `expo-sharing` e `expo-splash-screen` nas versões esperadas do SDK 57 e versão do
     app 1.0.1 (runtime novo do EAS Update). O dono não chegou a instalar o APK 6; o APK novo
     (chamado por ele de 6.1) sai com versionCode 7.
12. ✅ Revisão final do Claude (visual e desempenho), com ok do dono (09/12/2026):
   - ícone e tela de abertura próprios, no verde do app (anel de progresso com um visto), no
     lugar dos padrões do Expo; favicon da Web igual. Pede APK novo, mesma versão 1.0.1;
   - Hoje: "É A? Trocar" vira botão com contorno; o aviso "Marque uma vez por dia…" só aparece
     antes de marcar; o "Estudo extra" vai para depois das frentes do dia;
   - Registrar: "Complementares" abreviado como "Complem." nos botões lado a lado (cortava na
     tela); sai o aviso de escrita suspensa da Discursiva;
   - Progresso: as explicações longas (trajetória, projeção, questões, IPE e Por matéria) ficam
     em "Como ler", que abre ao tocar;
   - Mais: títulos dos cartões em letra normal, como no resto do app; Web com título na aba;
   - desempenho: a primeira abertura de cada aba não repete as consultas (a Hoje fazia 11 em vez
     de 6); ao voltar para o app, as metas são buscadas uma vez só; se recarregar falhar, a tela
     mantém o que mostrava, com o aviso; o formulário de Estudo atualiza fila e situação ao
     voltar para a aba;
   - ficam como estão, de propósito: o cinza claro do mínimo do edital (nota discreta, pedido do
     dono) e as fontes da Web (o navegador guarda depois do primeiro acesso). Continua de fora:
     gravar estudo e situação numa operação só no banco (pede migração nova).

## Pendências combinadas (não esquecer)

- Testar no celular pelo Expo Go antes de publicar.
- Um comando só para publicar: check, Web e atualização do celular.
