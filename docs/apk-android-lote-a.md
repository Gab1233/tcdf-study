# Lote A — APK Android independente

Documento conferido em **11/09/2026**. O Lote B (hospedagem Web) não foi
configurado nem publicado.

## Estado desta entrega

| Item | Estado |
| --- | --- |
| Commit-base da `main` recebida | `a9f53084d1ab99c45428797b181a923b45edf522` |
| Branch de entrega | `codex/lote-a-apk-android` |
| Configuração Android/EAS | preparada |
| Build EAS e APK | não iniciados: este ambiente não está autenticado nem vinculado a uma conta/projeto EAS |
| Instalação e teste em aparelho | pendentes do APK e do usuário |
| Web hospedada | fora do escopo; não iniciada |

Não há `owner` nem `extra.eas.projectId` no commit-base. Isso é intencional:
esses valores pertencem à conta Expo real e não podem ser deduzidos. A
configuração preserva o `slug` `tcdf-study` e o scheme `tcdfstudy`, apresenta o
nome **TCDF Study** e fixa o pacote Android novo em `com.tcdfstudy.app`. Não foi
encontrado pacote anterior no histórico disponível. Antes do primeiro build,
confirme que nenhum APK já distribuído usava outro pacote; se usava, restaure
exatamente o identificador e a assinatura anteriores.

O perfil `apk` de `eas.json` é distribuição interna, sem development client,
gera APK release e seleciona o ambiente EAS `production`. A versão visível vem
de `expo.version`; `versionCode` tem fonte **remota** e incremento automático.
Não há Gradle debug, EAS Submit, EAS Update/OTA ou configuração iOS.

## Auditoria de prontidão

### Verificado no repositório

- O SDK principal permaneceu no Expo 57. `expo install --check` detectou patches
  incompatíveis com a matriz atual do próprio SDK; somente esses patches Expo
  57 foram alinhados com `npx expo install --fix` e registrados no lockfile. Não
  houve upgrade de SDK, React ou React Native. Foram consultadas as
  [referências versionadas do SDK 57](https://docs.expo.dev/versions/v57.0.0/),
  inclusive [app config](https://docs.expo.dev/versions/v57.0.0/config/app/),
  [FileSystem](https://docs.expo.dev/versions/v57.0.0/sdk/filesystem/),
  [Sharing](https://docs.expo.dev/versions/v57.0.0/sdk/sharing/) e
  [Clipboard](https://docs.expo.dev/versions/v57.0.0/sdk/clipboard/).
- Rotas pessoais são protegidas pela sessão. A autenticação existente é somente
  email/senha e criação de conta; sessão nativa usa AsyncStorage, restauração e
  auto-refresh conforme o estado do app. Logout existe.
- Não há recuperação de senha, callback de deep link nem login social. O cliente
  usa `detectSessionInUrl: false`. Portanto, **não se deve anunciar recuperação
  de senha dentro do APK**. Confirmação de cadastro ocorre por email, mas o app
  não processa hoje um callback `tcdfstudy://`; o link deve terminar em uma URL
  Web HTTPS autorizada que confirme o email, ou esse fluxo deverá ser tratado em
  um lote próprio antes de prometer retorno direto ao app. Definir somente o
  scheme não implementa o callback.
- Dashboard, ciclos A/B, Diagnóstico e cópia, exportação JSON e telas dos demais
  fluxos têm implementações e repositórios reais, não apenas rotas vazias.
  Clipboard, FileSystem, Sharing, AsyncStorage e SVG constam no lockfile. A
  exportação Android cria arquivo temporário e abre o compartilhamento.
- O cronômetro remoto usa timestamps e segmentos persistidos; ao voltar ao
  primeiro plano, a tela recarrega o estado. Isso não equivale a teste em um
  Android real.
- As migrations presentes e imutáveis vão de
  `20260910000100_lote_a_foundation.sql` a
  `20260911000900_diagnostic_notes.sql`. Nenhuma migration, seed ou reset foi
  executado nesta entrega.
- Preferências locais inventariadas: filtro de ciclo A/B por usuário e grades de
  duração por usuário/plano em AsyncStorage. A exportação JSON inclui as chaves
  locais permitidas, mas **não há importação/restauração automática**.
- Os assets atuais (`icon.png`, foreground/background/monochrome e splash) são
  os assets do template Expo, inclusive símbolos/marca Expo. Eles são
  placeholders e não constituem identidade visual própria do TCDF Study. Não
  foram redesenhados neste lote, conforme a proibição de criar identidade nova.
- `npm audit --omit=dev` reportou 15 vulnerabilidades moderadas, nenhuma alta ou
  crítica. Todas aparecem na cadeia Expo/CLI (incluindo `query-string`, `uuid` e
  `xcode`) e as correções sugeridas pelo npm exigiriam versões principais
  incompatíveis/downgrades. Não foi aplicado `npm audit fix --force`; isso
  violaria a matriz do SDK 57. Reavaliar quando o Expo publicar correção
  compatível.

### Pendente ou não verificável aqui

- Aplicação das migrations no projeto Supabase cotidiano, RLS efetiva e
  isolamento com uma segunda conta não são comprováveis pela presença dos SQLs.
  Verifique o histórico no Supabase antes do teste; a migration `00900` é
  necessária para salvar notas do Diagnóstico e a `00800` para domínio declarado.
- Credenciais e valores do Supabase, conta/owner Expo, vínculo/projectId EAS,
  cota disponível e assinatura Android não estavam acessíveis. Não foi criado
  outro projeto Supabase nem EAS.
- A validação completa de `eas config` também depende desse login/vínculo. A
  sintaxe do JSON, o app config público e os comandos do EAS CLI 24.3.0 foram
  verificados localmente; valide novamente após vincular.
- Login real, leitura/gravação, persistência de sessão, segundo plano, troca de
  conta, clipboard, compartilhamento e layout em celular/tablet precisam ser
  validados no APK assinado.
- Uma instalação nova não herda automaticamente o AsyncStorage do Expo Go.
  Registros remotos reaparecem ao entrar na mesma conta; filtro A/B e grades
  locais podem exigir reconfiguração. JSONs já compartilhados continuam sendo
  arquivos externos e não são importados pelo app.

## Procedimento único — primeira geração (PowerShell/Windows)

Execute tudo na raiz `tcdf-study`, a pasta que contém `package.json`. Não é
necessário Android Studio, emulador, Docker, Expo Go nem Metro para o build EAS
em nuvem.

```powershell
cd C:\caminho\para\tcdf-study
git fetch --all --prune
git switch codex/lote-a-apk-android
git pull --ff-only

# Se houver um Expo/Metro aberto no terminal, encerre-o com Ctrl+C.
npm ci
npx eas-cli@latest --version
npx eas-cli@latest whoami
```

1. Se `whoami` mostrar a conta correta, **não execute login**. Se disser que não
   há autenticação, execute `npx eas-cli@latest login` e autentique-se sem enviar
   senha ou token a terceiros.
2. Confira no painel Expo se já existe um projeto EAS para este app. Se existir,
   vincule **esse mesmo projeto** com `npx eas-cli@latest init` e selecione-o; não
   crie uma duplicata. Se não existir, use o mesmo comando para criar o primeiro
   vínculo na conta/owner correto. Aceite a gravação do `projectId` real no app
   config e versione essa alteração. `npx eas-cli@latest build:configure` é uma
   configuração **inicial**; execute-a uma vez se o projeto ainda não estiver
   configurado e preserve o perfil `apk` deste repositório.
3. Cadastre no escopo desse projeto e no ambiente `production` os dois valores
   públicos do projeto Supabase cotidiano. O CLI pede o valor interativamente,
   evitando deixá-lo no histórico do PowerShell:

```powershell
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_URL --environment production --visibility sensitive
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --environment production --visibility sensitive
npx eas-cli@latest env:list --environment production
npx eas-cli@latest env:exec production "npm run validate:build-env"
```

Também é possível cadastrá-las em **Project > Environment variables** no painel
Expo, marcando `production`. A validação deve terminar com “Configuração pública
do Supabase válida” antes de gastar uma tentativa. Não use `.env` como fonte do
build remoto.

`EXPO_PUBLIC_*` é substituída e incorporada ao cliente. Uma
`sb_publishable_*` é própria para cliente, mas ainda é pública. Visibilidade
“Sensitive” oculta alguns acessos/logs; não transforma em segredo algo incluído
no APK. Nunca cadastre `service_role`, `sb_secret_*`, senha de banco, tokens de
sessão, Expo/GitHub ou credenciais administrativas. Alterar a variável no painel
não modifica APK já produzido: gere outro APK.

4. Inspecione a assinatura com `npx eas-cli@latest credentials --platform
   android`. Se já houve APK com `com.tcdfstudy.app`, selecione/reutilize sua
   keystore. Em primeira versão, deixe o EAS gerar e gerenciar a keystore no
   primeiro fluxo. **Nunca gere outra em cada atualização.** Use o próprio menu
   `credentials` para baixar uma cópia de recuperação; guarde `.jks` e senhas em
   cofre seguro, fora do Git, nuvem pública e conversas. `*.jks`, `*.keystore` e
   `credentials.json` são ignorados neste repositório.
5. Gere uma única vez e investigue qualquer falha antes de repetir:

```powershell
npx eas-cli@latest build --platform android --profile apk
```

O comando acompanha a fila e entrega a página do resultado. Depois também é
possível consultar com `npx eas-cli@latest build:list --platform android --limit
5`. Somente um job concluído com artefato `.apk` é um APK entregue; `expo export`
não compila nem assina APK.

## Instalação e teste manual obrigatório

Na página real do build, copie o link do APK e abra-o no celular/tablet (ou
transfira o arquivo). Links de distribuição interna dão acesso ao artefato a
quem os possuir: não publique o link junto de dados pessoais. No Android,
autorize **somente o navegador/gerenciador de arquivos usado** em “Instalar apps
desconhecidos” quando solicitado, instale e abra pelo ícone. Não desative o Play
Protect globalmente. Isso é instalação direta, não publicação na Play Store.

Em 11/09/2026, a documentação Android anuncia novas proteções de verificação de
desenvolvedor no Brasil a partir de **30/09/2026**, inicialmente para instalações
por lojas participantes em dispositivos certificados Android 7+. A expansão
global para apps em dispositivos certificados está prevista para 2027. Antes de
distribuir após essas datas, consulte o
[estado oficial da verificação](https://developer.android.com/developer-verification)
e o caminho “Android Developer Console” para distribuição exclusivamente fora
do Google Play; não presuma que o procedimento atual será permanente.

Roteiro, sem apagar dados:

1. Pare Metro e desligue/desconecte o notebook; instale e abra o APK pelo ícone.
2. Entre na conta existente e confira os registros reais.
3. Crie/edite um registro claramente identificado como teste, reabra o app e
   confirme a persistência; depois remova-o pelo fluxo normal se aplicável.
4. Inicie, pause e retome um cronômetro; mande o app ao segundo plano, volte,
   feche/reabra, finalize e confira duração e persistência.
5. Confira planejamento/ciclos A/B, Dashboard e Diagnóstico.
6. Copie o diagnóstico e gere/compartilhe a exportação JSON.
7. Desligue a rede, confirme mensagem de indisponibilidade sem falso sucesso,
   restaure a conexão e tente novamente sem duplicação. Faça logout e entre com
   uma segunda conta para confirmar que nenhum dado da primeira aparece.
8. No próximo APK, instale **por cima** do anterior e confirme dados remotos e
   preferências locais. Desinstalar não é procedimento normal de atualização.

O APK é independente do notebook, mas os dados do Supabase continuam dependentes
de internet. Não existe sincronização offline. Formulários preservam entradas em
alguns fluxos após erro, mas fechar o app pode perder rascunhos somente em memória.

## Atualizações e recuperação

Para cada versão: trabalhe a partir da branch aprovada, mantenha
`com.tcdfstudy.app` e a mesma assinatura, ajuste `expo.version` quando mudar a
versão visível, execute os testes e rode novamente o build `apk`. O EAS incrementa
o `versionCode` remoto. Instale sobre a anterior. Um push no GitHub **não atualiza
APK instalado** e OTA não foi configurado.

Se uma versão tiver defeito, interrompa seu compartilhamento, corrija no código,
gere um APK com `versionCode` maior e instale-o sobre a versão ruim. Android pode
bloquear downgrade de `versionCode`; não se promete downgrade simples nem
restauração automática de armazenamento local. Preserve exportações e a
keystore, mas lembre que exportação JSON ainda não tem importador.

## Custos e cotas consultados

Segundo a [tabela oficial do EAS](https://expo.dev/pricing), em 11/09/2026 o
plano Free custa US$ 0/mês, inclui até **15 builds Android e 15 iOS** e usa fila
de baixa prioridade, que em pico pode aguardar 90+ minutos. O plano gratuito é a
primeira opção para este uso pessoal. Planos pagos usam créditos/uso excedente e
fila prioritária; worker grande requer plano pago. Não foi contratado nada.
Essa é a cota publicada, não o saldo real da conta: confira Billing/Usage antes
do build. O perfil `apk` usa o worker padrão, não força recurso pago.

Fontes operacionais: [APK instalável](https://docs.expo.dev/build-reference/apk/),
[configuração de perfis](https://docs.expo.dev/build/eas-json/),
[variáveis EAS](https://docs.expo.dev/eas/environment-variables/), e
[credenciais de assinatura](https://docs.expo.dev/app-signing/app-credentials/).
