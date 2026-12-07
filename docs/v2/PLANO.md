# Plano v2 — app enxuto, concurso como pacote de dados

Esboço em revisão na branch `confef`. Nada aqui entra na `main` sem aprovação.

## Decisões tomadas (07/12/2026)

| Tema | Decisão |
| --- | --- |
| Banco | **Supabase enxuto**: banco novo e pequeno; o edital vive no app, não no banco. |
| Cortes | Discursivas complexas, atividades transversais, grades de duração, domínio declarado e estados de estudo. |
| TCE-GO | Exportar tudo em JSON, arquivar e começar o CONFEF limpo ("não misturar concursos"). |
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

| Aba | Mostra | Origem no manual |
| --- | --- | --- |
| **Hoje** | Tipo do dia (Folga A/B, Plantão A/B), as frentes do dia com minutos planejados × feitos, botão grande de cronômetro, revisões vencidas | pp. 2–4 |
| **Registrar** | Sessão (frente, item do edital, minutos) e questões (inéditas / repetidas / IA; acertos, erros, brancos) num só formulário | pp. 9–11 |
| **Revisões** | Fila D0 → D1 → D3 → D7 → D14 → D30 gerada automaticamente; falha encurta, acerto amplia | p. 9 |
| **Progresso** | Horas previstas × reais por frente e bloco; acurácia, acerto bruto e líquido com a faixa de intervenção; projeção líquida por bloco × mínimos; contagem regressiva | pp. 5, 8, 11 |
| **Mais** | Edital verticalizado, Simulados (as 7 avaliações), Diário, Relatório semanal para IA, Conta | pp. 10–12 |

O cronômetro ativo vira uma barra fixa visível em todas as abas.

### Como o app sabe se hoje é Folga A ou B

Folgas e plantões seguem a sua escala real, não o calendário. Ao abrir o app, a tela
Hoje pergunta uma vez "Hoje é folga ou plantão?". O app alterna A/B sozinho a cada folga
e o plantão herda a variante da folga anterior. Na reta final, com folgas seguidas,
basta marcar "folga" todos os dias.

## Banco enxuto (rascunho, ainda não aplicado)

Um único arquivo de migração, sete tabelas, todas com `user_id` e RLS
`user_id = auth.uid()`. Todas levam `contest_id` (ex.: `confef-412-2026`).

| Tabela | Campos principais |
| --- | --- |
| `day_log` | data, tipo (`FOLGA`/`PLANTAO`/`LIVRE`), variante (`A`/`B`) |
| `study_sessions` | data, frente, item do edital (opcional), minutos, tipo (estudo/revisão/correção), nota |
| `question_logs` | data, frente, item (opcional), origem (`INEDITA`/`REPETIDA`/`IA`), acertos, erros, brancos, caderno/banca |
| `reviews` | frente, item, intervalo (D0…D30), data prevista, data feita, resultado |
| `mock_exams` | data, nome, resultados por bloco (C/E/B), líquido, minutos, discursiva (nota) |
| `journal` | data, texto livre |
| `edital_progress` | item do edital, marcado em, observação |

Hoje são 13 migrações e várias funções no banco; a v2 fica com 1 migração. Edital,
frentes e metas não vão para o banco, só os seus registros.

## O que sai do app atual

- Catálogos TCDF e TCE-GO em TypeScript (17 mil linhas) e as migrações de catálogo.
- Grades de duração por variante, atividades transversais, cronômetro de discursiva.
- Domínio declarado, estados de estudo, IPE e "proveniência" item a item.
- Sobras do modelo do Expo (`animated-icon`, `web-badge`, `hint-row`, `collapsible`,
  `theme.ts`, `reset-project`).
- Telas avulsas (`metas`, `questoes`, `revisoes`, `simulados`, `discursivas`) passam a
  ser abas ou seções de "Mais".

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
3. ⏳ Esboço visual das 5 abas para aprovação:
   [canvas do esboço](https://claude.ai/artifact/LvtdHubDjLjsbfZ7MZCsX1) (privado; abre na
   conta do Claude).
   Visual: fundo cinza-claro, tinta quase preta, verde-petróleo para a Folga A e ações,
   laranja-queimado para a Folga B e alertas; Space Grotesk nos números, Inter no texto.
4. Exportar e arquivar os dados do TCE-GO.
5. Limpeza + ferramentas (lint, Prettier, Vitest, `npm run check`).
6. Banco enxuto (migração única) + camada de dados.
7. Telas novas, uma aba por vez, cada uma aprovada antes da próxima.
8. Publicar Web e gerar APK.
