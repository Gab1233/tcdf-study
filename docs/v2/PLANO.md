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
- Estudo extra conta no Progresso e no Diagnóstico como "extra", fora do plano do dia.

### Período e fases

- Progresso e Diagnóstico usam o mesmo seletor de período: **8 dias** (dois ciclos completos:
  2 folgas A, 2 folgas B e 4 plantões, para A e B pesarem igual), **Fase** (a fase atual, do
  início dela até ontem), **Tudo** (desde 07/12) e **Personalizado** (campos De e Até).
- As opções prontas contam só dias fechados, até ontem, para um dia pela metade não puxar a
  porcentagem para baixo. O dia de hoje aparece na aba Hoje.
- Horas **previstas** = minutos do Plano A/B nas folgas (e plantões) do período; horas
  **feitas** = minutos registrados com dia do estudo dentro do período.
- O gráfico da trajetória e a barra das fases mostram sempre o plano inteiro (07/12 a 07/03).
- Fases (nomes do guia): I Aquisição 07/12–16/01 (41 dias), II Consolidação 17/01–05/02
  (20), III Precisão 06/02–20/02 (15), IV Reta final 21/02–06/03 (14). Tocar numa fase mostra
  as datas e o que ela pede. No `contest.json` os nomes ainda seguem o manual A/B (Primeira
  passagem, Transferência); acertar para os do guia quando o código for mexido.

### Tempo e questões por período (só números do plano)

- **Tempo por matéria** (pizza): tudo o que foi registrado no período (folgas, plantões e
  extra). A cor é o bloco; tocar numa fatia ou matéria mostra horas e %. Cada bloco mostra o
  seu peso no plano (29%, 24%, 47% = 174, 144 e 282 das 600h).
- **Orçamento de horas**: feito ÷ previsto no período. Previsto = minutos do Plano A/B nas
  folgas e plantões do período (os slots de erros antigos do plantão ficam fora dos blocos).
  Em **Tudo**, previsto = o plano inteiro (174h, 144h, 282h; 600h nas disciplinas).
- **Questões**, metas que existem no plano:
  - meta inicial do manual A/B: 150–230 inéditas por ciclo de 4 dias (60–90 por folga,
    15–25 por plantão). O app mostra a **média por ciclo** do período, sem multiplicar a
    faixa (o manual pede para não multiplicá-la pelos 90 dias);
  - plano inteiro: 3.500–4.500 questões distintas (simulados incluídos) e 5.000–7.000
    tentativas com retestes (aparece em **Tudo**).
- **Faltam no plano** (a definir por você antes de entrar no app): até quando vale a meta
  inicial, a meta de questões das fases II, III e IV, se "excelência" é o topo das faixas e
  se há divisão de questões por bloco ou matéria. Até lá, a fase mostra "meta a definir".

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
- Referência de acerto do manual A/B: 75% na aquisição, depois 85 → 95 → 98%+ em inéditas. O
  manual não amarra cada degrau a uma fase ou data.
- A **situação** (Iniciado, Consolidado, Dominado) é a sua avaliação, marcada à mão;
  não é calculada a partir do acerto.

### Como o app sabe se hoje é Folga A ou B

Folgas e plantões seguem a sua escala real, não o calendário. Ao abrir o app, a tela
Hoje pergunta uma vez "Hoje é folga ou plantão?". O app alterna A/B sozinho a cada folga
e o plantão herda a variante da folga anterior. Na reta final, com folgas seguidas,
basta marcar "folga" todos os dias.

## Banco enxuto (rascunho, ainda não aplicado)

Um único arquivo de migração, oito tabelas, todas com `user_id` e RLS
`user_id = auth.uid()`. Todas levam `contest_id` (ex.: `confef-412-2026`).

| Tabela | Campos principais |
| --- | --- |
| `day_log` | data, tipo (`FOLGA`/`PLANTAO`), variante (`A`/`B`) |
| `study_sessions` | data, frente, tópico, subtópicos cobertos (lista), minutos, atividade (teoria/questões/revisão/misto), extra (sim/não), o que você fez (texto) |
| `question_logs` | registro de estudo, data, frente, subtópico (um por lote, opcional), origem (`INEDITA`/`REPETIDA`/`IA`), acertos, erros, brancos, caderno/banca |
| `reviews` | frente, subtópico, intervalo (D0…D30), data prevista, data feita, como revisou, certas/erradas/brancos, explicou a regra, resultado |
| `mock_exams` | data, título (livre: prova existente ou gerada por IA), minutos, resultados por bloco (C/E/B), líquido, erros por causa |
| `essays` | data, tema, minutos, linhas, CAC, OT, DLP, nota, quem corrigiu, texto |
| `journal` | data, texto livre |
| `edital_progress` | subtópico, situação (`INICIADO`/`CONSOLIDADO`/`DOMINADO`), marcado em |

Hoje são 13 migrações e várias funções no banco; a v2 fica com 1 migração. Edital,
frentes e metas não vão para o banco, só os seus registros.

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
3. ⏳ Esboço visual das 5 abas e das telas internas para aprovação (2ª rodada):
   [canvas do esboço](https://claude.ai/artifact/LvtdHubDjLjsbfZ7MZCsX1) (privado; abre na
   conta do Claude).
   Visual: fundo cinza-claro, tinta quase preta, verde-petróleo para a Folga A e ações,
   laranja-queimado para a Folga B e alertas; Space Grotesk nos números, Inter no texto.
4. Exportar e arquivar os dados do TCE-GO.
5. Limpeza + ferramentas (lint, Prettier, Vitest, `npm run check`).
6. Banco enxuto (migração única) + camada de dados.
7. Telas novas, uma aba por vez, cada uma aprovada antes da próxima.
8. Publicar Web e gerar APK.
