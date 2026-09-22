# Configuração individual de tópicos e subtópicos

Meu Plano acompanha a mesma divisão editorial do Edital. Cada item selecionável corresponde a um nó real e distinto do catálogo, com StudyPlanItem próprio quando o usuário salva. Tópicos sem subdivisão usam o botão “Configurar item”; somente os subtópicos têm a caixa ✓. Essa marca seleciona o subtópico para configurar; não marca início, conclusão, domínio ou inclusão no plano.

Títulos com filhos apenas expandem/recolhem. O formulário abre junto ao item escolhido. Um segundo toque em “Configurar item”, “Configurar disciplina inteira” ou na caixa do subtópico fecha os ajustes; não é necessário selecionar outro conteúdo. Fechar não salva alterações: a gravação continua dependendo de “Salvar alterações”. O botão “Configurar disciplina inteira” fica antes dos tópicos, separado das configurações individuais. Conteúdos compactos, como “valores, atitudes e satisfação no trabalho”, continuam sendo um só item. Não há separação automática em toda vírgula.

## Catálogo e atualização do banco

A migration aditiva `20260922001200_tcego_individual_study_items.sql` prepara 79 novas identidades de catálogo e acrescenta `active_for_study`. Essa versão tem 251 nós no banco, dos quais 245 integram sua divisão: 2 grupos, 14 disciplinas, 195 tópicos e 34 subtópicos. Seis agrupamentos substituídos permanecem disponíveis para consulta histórica.

A atualização `20260922001300_tcego_legislation_items.sql` acrescenta somente dez subtópicos reais em Legislação Institucional, com a mesma organização em Edital e Meu Plano:

- Constituição Federal: Administração Pública; fiscalização contábil, financeira, orçamentária, operacional e patrimonial; controle interno e externo.
- Políticas institucionais: uma entrada para cada uma das sete resoluções já citadas no edital.

Os oito tópicos da disciplina e seus IDs permanecem intactos. As outras seis entradas não recebem subdivisões artificiais, e nenhuma disposição legal externa foi acrescentada. A versão 01300 tem 261 nós totais e 255 ativos: 2 grupos, 14 disciplinas, 195 tópicos e 44 subtópicos. Os dez novos filhos não recebem automaticamente o estado ou domínio que já estava registrado nos pais.

Os 172 registros originais preservam IDs, texto, parentesco e demais dados; somente a nova indicação de disponibilidade para estudo muda nos seis agrupamentos. Nenhum StudyPlanItem pessoal é criado ou atualizado pela migration. As migrations anteriores não foram modificadas.

Novos IDs e chaves são determinísticos. O gerador verifica a reconstrução integral do texto e o escopo antes de reaproveitar um ID. A posição física dos novos nós usa uma faixa livre para não alterar os caminhos antigos; a apresentação usa a numeração editorial compartilhada e estável, calculada antes dos filtros.

Os textos continuam baseados na fonte oficial; divisão, títulos de leitura e numeração são editoriais. Não representam novos assuntos acrescentados pela banca. O gerador preserva o checksum da fonte original e valida os hashes dos trechos importados e sua reconstrução integral.

O gerador só escreve arquivos locais. Não conecta ao Supabase:

```sh
node scripts/generate-tcego-study-catalog.js --check
node scripts/generate-tcego-legislation-items.js --check
```

O aplicativo reconhece explicitamente três versões completas do catálogo: anterior à 01200, 01200 e 01300. Antes da 01200, os novos itens aparecem na hierarquia, mas sua seleção individual fica indisponível com explicação. Com a 01200 aplicada, os itens dessa versão continuam funcionando e somente os novos subtópicos de Legislação Institucional aguardam a 01300. O aviso indica a atualização que ainda falta, somente após carregar do Supabase uma versão anterior; não é exibido durante a carga nem usado para explicar falhas de conexão. O app não cria IDs virtuais para salvá-los no registro anterior. Catálogo parcial ou divergente gera erro explícito. O fallback local é referência de leitura, sem salvamento em Meu Plano.

Esta entrega não executa SQL no banco de produção. Para usar a revisão, primeiro atualizar a branch do PR no GitHub Desktop e executar o código atualizado. No Supabase usado pelo app, aplicar a 01200 caso ainda esteja pendente e depois a 01300. Se a 01200 já está aplicada, executar somente a 01300; não reaplicar migrations antigas sobre uma versão posterior. Usar somente os arquivos de `supabase/migrations`, nunca os testes. Depois, tocar em “Atualizar” no topo de Meu Plano para recarregar o catálogo. Atualizar apenas o código não aplica as migrations. Aplicar SQL não publica uma nova Web nem atualiza o APK instalado.

## Histórico e métricas

- Configurações pessoais anteriores ficam em seção recolhida própria. Alterá-las não distribui estados ou domínio entre os novos itens.
- O histórico conserva tempo, questões, revisões e vínculos nos IDs em que foram registrados; não há rateio fictício.
- Novos planejamentos usam os itens ativos incluídos. Edição de registro ou execução de bloco antigo preserva o vínculo original explicitamente.
- Cobertura considera a divisão ativa, sem contar novamente os seis agrupamentos substituídos. O denominador muda pela nova granularidade, não por aumento do edital.
- Domínio considera os itens ativos mais específicos. Não é inferido do estado dos pais.
- O diagnóstico identifica registros anteriores agrupados. A exportação JSON 1.2.0 inclui a indicação ativa/histórica e as referências à origem.
- Ciclos A/B e orçamento da disciplina permanecem compartilhados; subtópicos não multiplicam a duração prevista.

## Verificação

Testes de domínio/repository: `npm run validate:edital`, `npm run test:study-unit-reporting`, `npm run test:data-export` e as regressões existentes. O workflow `tcego-database.yml` verifica a 01200 e sua reaplicação em Supabase descartável, depois aplica a 01300 e valida os novos subtópicos e sua reaplicação. Os testes cobrem independência, RLS, preservação de dados e planejamento vinculado ao subtópico. O reset até a versão 01200 é exclusivo do banco descartável de CI; não integra a atualização do usuário. A exportação Web/Android apenas valida o bundle.

Roteiro manual:

1. Em CASP, expandir MCASP. A seta não seleciona conteúdo nem abre o formulário.
2. Marcar a Parte II e salvar estado/domínio; a Parte I permanece igual. Reabrir a tela e conferir o valor salvo.
3. Em Comportamento Organizacional, configurar Liderança; conferir que os demais oito tópicos não mudaram.
4. Buscar um subtópico e conferir a numeração idêntica ao Edital. Alternar A/B/Todos preservando as sobrescritas de ciclo.
5. Planejar/registrar o item incluído; conferir seu nome próprio no fluxo e ausência de duplicação nos totais.
6. Conferir um registro anterior agrupado e as observações do diagnóstico. Alterar somente o estado de um item com dificuldade 4,5/volume 3,5 preserva esses valores.
7. Em Legislação Institucional, abrir Constituição Federal e Políticas institucionais; conferir respectivamente três e sete subtópicos, com a mesma numeração do Edital. Salvar uma resolução não altera outra nem seu tópico pai.
8. Abrir “Configurar item” e tocar novamente no mesmo botão; confirmar que o formulário fecha sem salvar. Repetir com a configuração da disciplina.

As interações automatizadas em Chromium usam catálogo real e respostas controladas. Não equivalem a uma conta autenticada em produção nem a teste em aparelho Android.
