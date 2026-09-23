# Diário geral e organização de Meu Plano

A área antes chamada Metas agora é **Diário geral**: uma data e um campo livre para registrar onde parou, como pretende continuar e o que planeja. Não calcula metas, projeções, rendimento esperado ou avaliações do texto. O diagnóstico factual e a análise manual com a IA continuam separados.

## Uso

- A data inicial é o dia atual em America/Fortaleza. É possível escolher uma data, voltar, avançar e retornar a Hoje.
- Há uma observação por plano e dia, com até 8.000 caracteres. O salvamento é explícito.
- Rascunhos permanecem ao trocar de data enquanto a tela continua aberta. Não são apresentados como salvos nem enviados no diagnóstico antes da confirmação do banco.
- As observações gerais são independentes das notas de sessões/cronometragem.
- **Meu Plano** e o botão antes identificado pela engrenagem abrem o diário. A rota técnica `/metas` permanece para preservar links e exportação estática.

## Relação com o diagnóstico

O diagnóstico semanal ou por intervalo lista as observações diárias salvas dentro das datas selecionadas, em ordem cronológica. O mesmo conteúdo entra em **Copiar diagnóstico**. Notas de intervalos maiores continuam separadas das observações de cada dia.

No diagnóstico de um único dia, o campo **Observação geral do dia** é a mesma anotação do Diário geral; não aparece duas vezes no relatório. O campo Dificuldades desse diagnóstico é preservado ao salvar pelo diário.

O Diagnóstico e o Diário recarregam suas observações quando recebem foco. Rascunhos existentes são preservados. Falhas de leitura mostram indisponibilidade, em vez de fingir ausência de dados. Se outra tela/dispositivo alterou a anotação, o usuário compara as versões antes de escolher qual texto manter.

## Dados e escopo

Reutiliza `diagnostic_notes` da migration 00900 com `period_start = period_end = data`, no fuso America/Fortaleza; o campo livre corresponde a `adjustments`. O `difficulties` existente não é apagado. A RPC existente `save_diagnostic_note` fornece controle otimista e operações idempotentes. Após alterar um texto já tentado, usa-se nova operação; retry sem alteração preserva a operação.

A tabela já faz parte da exportação JSON, com suas políticas de acesso por proprietário. Nenhuma migration, dependência ou SQL remoto é necessário para este incremento, se a 00900 já estiver aplicada. Não há integração com IA.

As metas quantitativas de fase que estavam em preparação não foram publicadas. A interface não mostra a cobrança Meta × resultado nem as antigas cotas automáticas nos detalhes do Plano/Diagnóstico. Metas de tempo previamente persistidas não são apagadas: permanecem nos dados e na exportação. O cronograma, ciclos A/B, durações editáveis, registros de estudo e métricas factuais continuam funcionando.

## Meu Plano

A organização de tópicos e subtópicos agora usa a mesma árvore de leitura e numeração do Edital, com busca dentro da disciplina e filtros A/B. A divisão é editorial: não cria nós, IDs, estados ou progresso artificiais.

Quando vários trechos compartilham o mesmo item cadastrado, **Configurar conjunto** abre uma única configuração e mostra o texto integral do item. Quando existem registros distintos, a escolha é explícita. Busca preserva numeração/contexto; filtro respeita sobrescritas de ciclo. Alterar outros campos preserva dificuldade 4,5 e volume 3,5.

## Verificação e roteiro

- `npm run test:daily-journal` verifica datas, preservação de dificuldades, parâmetros da RPC, retry/conflito, leitura paginada, falhas e relatórios diário/semanal. Também integra `test:diagnostic` e o CI existente.
- Confira Meu Plano em CASP/Administração Pública: numeração, busca, configuração do conjunto real e preservação de dificuldade/volume.
- No Diário, escreva e salve; alterne datas e volte. Reabra a tela para verificar a persistência.
- No Diagnóstico, selecione um período com essas datas e copie o texto. Para um único dia, confira que a observação aparece apenas uma vez.
- Em dois clientes, altere o mesmo dia e confira a comparação de versões sem sobrescrita silenciosa.

Os testes locais com fixtures não acessam uma conta Supabase de produção. Exportação Android valida o bundle; não equivale a instalação ou teste em aparelho. Merge, deploy Web e novo APK são etapas posteriores.
