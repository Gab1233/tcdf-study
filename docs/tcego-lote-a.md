# Lote A — TCE-GO A01

## Fonte e recorte

O catálogo foi transcrito do Edital 01/2026 consolidado em 15/09/2026, Anexo II, páginas impressas 21–23, desde **Conhecimentos Gerais** até o fim de **Gestão de Pessoas**, antes do cargo B02. A cópia auditável está em `docs/TCEGO_A01_conteudo_programatico_consolidado_2026.txt`; o gerador registra o SHA-256, as linhas de origem, IDs determinísticos e stableKeys. Resultado após segmentação contextual: **2 grupos, 14 disciplinas e 179 nós**. O teste recompõe o texto integral de cada disciplina, confere hashes e protege números de leis, abreviações e os contextos de Receita/Despesa; o total de nós é consequência da estrutura, não uma meta do parser. A prova prevista é 17/01/2027; a fase pessoal termina em 02/10/2026.

Fonte oficial: <https://www.concursosfcc.com.br/concursos/tcego125/edital_de_abertura_versaex771_o_15_09_2026_-_consolidado_com_retificacoes__1_.pdf>

## Banco preparado (não aplicado)

Aplicar, após revisão, exatamente nesta ordem:

1. confirmar que as migrations legadas `00100` a `00900` já constam no ambiente (não reaplicá-las);
2. aplicar `20260919001000_tcego_a01_catalog.sql`;
3. aplicar `20260919001100_tcego_transverse_rpc.sql`.

As migrations `01000` e `01100` são aditivas: preservam catálogo/UUIDs TCDF, aceitam avaliações em meios pontos, incluem metadados FCC/CEBRASPE e de origem, modalidade de redação, categoria transversal e fazem upsert idempotente do catálogo A01. RLS e RPCs legadas não são removidas. Enquanto elas não forem aplicadas, o catálogo local permanece consultável e operações dependentes do esquema novo informam o erro do Supabase em vez de simularem sucesso.

## Regras do plano

- A seleção de concurso é por conta e compartilhada pelo navegador do app. A árvore de navegação é remontada na troca, cancelando leituras antigas; a troca é recusada quando há cronômetro comum ou discursivo ativo no plano atual.
- O bootstrap persiste somente os SUBJECTs ausentes. Ciclo explícito começa `null`; resolução: item, ancestral, disciplina canônica, `null`.
- A grade é sugestão, não execução. 19/09–02/10 alterna A/B pela data civil; 25/09 e 02/10 substituem a grade. São 10.245 min disciplinares + 675 min transversais = 182 h. Não há Redação automática.
- Tempo realizado tem como fonte canônica `study_sessions.actual_duration_seconds`/alocações. Duração de simulado é metadado e não deve ser somada novamente como sessão.
- Referências de IPE, cotas e desempenho têm proveniência `USER_STRATEGY`; não são exigências oficiais nem domínio.
- FCC usa acertos e percentual bruto (brancos no denominador); TCDF continua CEBRASPE acerto menos erro. Percentuais só são calculados depois de somar as contagens.

## Roteiro manual após aplicação da migration

1. Entrar, alternar TCE-GO/TCDF e confirmar que dados e catálogo mudam sem cruzar históricos.
2. Abrir TCE-GO pela primeira vez e confirmar 14 disciplinas, 7 A e 7 B; editar uma delas e recarregar para confirmar preservação.
3. Iniciar um cronômetro e tentar trocar: a troca deve ser recusada; finalize e repita.
4. Conferir 19/09, 25/09, 30/09, 01/10 e 02/10; dias especiais totalizam 780 min sem grade duplicada.
5. Registrar 15 acertos, 4 erros e 1 branco: TCE-GO deve representar 75% total e 78,95% respondidas, sem “11 líquidos”; TCDF mantém 11 líquidos.
6. Exportar e verificar os dois `official_notice_id`, políticas de pontuação, estrutura dos simulados e categorias transversais.

## Publicação posterior (fora deste lote)

```bash
# após aplicar/revisar o banco no lote seguinte
npm ci
npm run test:tcego
npm run export:web:production
npx --yes eas-cli@latest deploy # prévia; validar a URL antes de promover
npx --yes eas-cli@latest deploy:alias --prod --id=DEPLOYMENT_VALIDADO
npx --yes eas-cli@latest build --platform android --profile apk
```

Os comandos de deploy/build acima são somente roteiro: não foram executados neste lote. Exports locais validam empacotamento, não equivalem a teste em dispositivo. A aplicação das migrations e a publicação permanecem pendentes para o lote posterior aprovado.
