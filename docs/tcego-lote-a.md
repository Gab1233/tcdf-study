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
