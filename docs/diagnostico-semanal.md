# Diagnóstico semanal — Lote B

Base da implementação: `995b50c85b3832c91aa11422da0ffac7b36a0194` (a `main` não havia avançado). O relatório é somente leitura; apenas as duas anotações são salvas por ação explícita.

## Fórmulas e limites

- Questões: somente baterias `ACTIVE` + `PRACTICE`, por `study_date` civil inclusiva. Líquido = acertos − erros; bruto = acertos ÷ total; líquido percentual = líquido ÷ total; acurácia respondida = acertos ÷ (acertos + erros). As contagens são somadas antes dos percentuais e denominador zero é `—`.
- Tempo comum usa exclusivamente alocações civis. O tempo discursivo usa alocações observadas e práticas manuais ativas, excluindo práticas vinculadas/operações de execução. O planejamento mantém a contribuição consumida de reagendados parciais.
- O limiar de 20 questões é operacional v1, não uma garantia estatística. Exposição não é cruzada artificialmente com resultado; atribuição apenas à disciplina não é distribuída; nota ausente, duração ausente e retenção ausente não viram zero.
- Cobertura e domínio são situação atual e usam os helpers vigentes. Não são reconstrução histórica, desempenho nem retenção.
- Todas as coleções usadas nos totais são percorridas em páginas com ordenação única. Metas, Dashboard e Diagnóstico incluem tempo discursivo sem duplicar prática vinculada; uma falha interrompe o snapshot completo.
- Anotações usam uma identidade estável por operação. Repetir a mesma criação/atualização confirma o resultado sem reaplicar conteúdo antigo; outra operação sobre uma revisão obsoleta permanece conflito real.
- O cliente mantém a identidade somente para retries do mesmo payload. Editar após qualquer envio cria outra operação; respostas atrasadas são comparadas com o contexto atualmente aberto. Conflitos exibem lado a lado as versões local e persistida, com escolhas explícitas para manter, combinar ou adotar.
- O diálogo de conflito também pertence à chave completa do contexto. Sua “versão local” é sempre o rascunho mais recente — inclusive texto digitado durante o salvamento ou durante a consulta remota — e não o payload antigo que encontrou o conflito. Ações de um diálogo obsoleto são rejeitadas.
- Simulados e discursivas são ordenados por data civil e ID, nunca pelo UUID isolado. Revisões canceladas/reagendadas são contadas no relatório apenas quando sua data prevista persistida pertence ao período e recebem esse rótulo.

## Exemplo sintético completo do texto

> **Dados abaixo são inteiramente sintéticos.**

```text
Período 2026-09-07 a 2026-09-13 (datas inclusivas, America/Fortaleza). Planejado 10h; realizado 8h; questões: 40 questões; 25 acertos, 10 erros, 5 brancos; líquido 15 (37,5%), bruto 62,5%; inéditas 30, repetidas 10. Revisões concluídas: 2. SITUAÇÃO ATUAL: 1 revisão atrasada e 1 registro discursivo pendente.
Coleta dos fatos: 2026-09-11T14:00:00Z. Geração do texto: 2026-09-11T14:02:00Z.
Plano: Plano sintético.

METAS E EXECUÇÃO
- 07/09 a 13/09: meta 10h, realizado 8h, diferença −2h, atingimento 80%; ID sintético meta-1; status ACTIVE; versão usada na comparação.
- Constitucional: 6h. Discursiva: 2h.

QUESTÕES POR DISCIPLINA E CONTEÚDO
- Constitucional: 40 questões; líquido 15 (37,5%); inéditas 30; repetidas 10; amostra 40.
- Constitucional › Direitos fundamentais: 25 questões; atribuição direta.
- Constitucional: 15 questões atribuídas somente à disciplina, sem tópico.

MENORES RESULTADOS LÍQUIDOS NO PERÍODO
- Constitucional: 37,5%, amostra 40, período 2026-09-07 a 2026-09-13.

TIPOS DE ERRO
- C 2; CC 1; L 2; I 1; A 1; CAL 0; EX 1; T 0.
- Erros totais 10; classificados 8; não classificados 2.

REVISÕES E PENDÊNCIAS
- Previstas 3; concluídas 2 (Bom 1, Parcial 1); atualmente atrasadas 1.

SIMULADOS
- 10/09; fonte Curso X; PARTIAL; P1 total 15/acertos 10/erros 2/brancos 3/líquido 8; P2 total 20/acertos 14/erros 4/brancos 2/líquido 10; P3 total 0; consolidado total 35/acertos 24/erros 6/brancos 5/líquido 18; percentuais com denominadores exibidos; duração 1h.

DISCURSIVAS
- Questão discursiva; tema Controle; 09/09; 60 min; 30 linhas; 7/10 (70%), corretor Curso X.
- Informação técnica; tema Auditoria; 11/09; duração desconhecida; sem correção.
- Registros discursivos pendentes — SITUAÇÃO ATUAL: questão discursiva, 08/09, 45 min, dentro do período.

COBERTURA E DOMÍNIO — SITUAÇÃO ATUAL
- Iniciados 12/100. Mede início, não conhecimento.
- Domínio declarado 3/100. Declaração explícita, sem propagação.
- Retenção não medida.

PRÓXIMA AÇÃO SUGERIDA
Regularizar revisões atrasadas (1). Regra 1.

CONFIGURAÇÃO ATUAL DO PLANO — NÃO REPRESENTA NECESSARIAMENTE A CONFIGURAÇÃO VIGENTE NO PERÍODO
- Constitucional: incluído; ciclo A (origem canônica); prioridade Alta; dificuldade 4; volume Não informado.

ANOTAÇÕES MANUAIS — RASCUNHO NÃO SALVO
Dificuldades: controle concentrado.
Ajustes: revisar mapa mental.

LIMITAÇÕES
- 15 questões estão somente na disciplina; 2 erros não classificados; 1 duração desconhecida; 1 prática sem correção.
- 20 é limiar operacional v1, sem garantia estatística ou de representatividade.
```

## Roteiro manual único (Android e Web)

1. Após atualizar o projeto, execute `npm install`. Aplique a migration `00900` no ambiente desejado pelo processo habitual do Supabase (ela **não** foi aplicada remotamente por esta entrega).
2. Entre com a conta de teste, abra **Diagnóstico**, confirme a semana atual e navegue anterior/seguinte; use Personalizado, tente `2026-02-31` e uma ordem invertida.
3. Compare o mesmo intervalo em Dashboard, Metas e Diagnóstico; confira tempo comum, discursiva pendente e prática posteriormente vinculada sem duplicação.
4. Expanda cada seção, confira baterias apenas de disciplina, 19/20 questões, erros parciais, revisões, simulados e notas/escalas discursivas.
5. Edite anotações, troque o período (o rascunho deve permanecer na sessão), volte, salve e recarregue. Em dois clientes, provoque conflito e confirme que o texto digitado permanece.
6. No conflito, confira as versões local/persistida e teste “Manter local”, “Combinar” e “Adotar persistida”; as duas primeiras só ficam salvas após novo comando explícito.
7. Copie com seções fechadas e confira todos os detalhes; negue/indisponibilize o clipboard e use a visualização selecionável. Confirme marcação de rascunho não salvo.
8. Repita com segunda conta para confirmar isolamento. Teste antes da `00900` para confirmar fatos acessíveis, aviso de indisponibilidade e ausência de falso sucesso.

Os testes automatizados locais cobrem o controlador efetivamente chamado pela tela para calendário inválido, mudança de modo sem invalidar snapshot, identificação do contexto atual, identidade nova após edição de payload enviado, isolamento de chaves e reconciliação com o rascunho mais recente. Os cenários incluem manter/combinar texto editado após o envio, adoção remota explícita e rejeição de diálogo de outra conta/plano/período. Também cobrem 19/20, UUID portátil, paginação simulada, ordem cronológica, recorte de revisão, sugestão por inclusão da disciplina e diferença negativa. O SQL do workflow cobre retry de criação/atualização, conflito, replay tardio, intervalos e RLS. Respostas de repository são controladas nos testes de estado; troca visual de conta/período, clipboard indisponível e interação em dispositivo continuam no roteiro manual e não são declarados como testes de dispositivo ou concorrência real.

## Implantação e dependências

- Dependência adicionada: `expo-clipboard`, instalada com `npx expo install expo-clipboard` para o SDK 57.
- Código e migration estão no repositório/PR. A aplicação da migration no Supabase remoto continua necessária e não foi executada nem verificada aqui.
- O CI usa Supabase descartável, aplica todas as migrations reais em ordem e executa RLS/conflito. Isso não equivale a uma interação autenticada real no aplicativo Android/Web; o roteiro acima cobre essa validação manual.
