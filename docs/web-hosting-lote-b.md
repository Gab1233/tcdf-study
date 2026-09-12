# Lote B — publicação Web manual no EAS Hosting

## Escopo conferido

- Commit-base real: `4eb0373` (`Merge pull request #13 from Gab1233/codex/gerar-apk-android-do-tcdf-study`).
- Projeto Expo existente: `@gab12324/tcdf-study`, `projectId` `2b371eb5-6dfd-437d-aee9-d371e57bde65`.
- Foram preservados `com.tcdfstudy.app`, o scheme `tcdfstudy`, o perfil Android `apk`, seu versionamento remoto e `expo.web.output: static`.
- As migrations `00100` a `00900` permanecem intactas. **Não** executar migrations, SQL, seed ou reset neste lote; `00800` e `00900` já foram aplicadas.

O EAS Hosting aceita `single`, `static` e `server`; portanto não há motivo para trocar o output `static`. A exportação gera um HTML por rota, e o Hosting serve esse output sem um rewrite genérico para `index.html`. Com configuração válida, tanto o HTML estático quanto a primeira renderização do navegador mostram o mesmo estado neutro “Restaurando sua sessão”; só depois da restauração no cliente o navegador de rotas é apresentado. As rotas protegidas continuam guardadas. Na geração estática não há sessão pessoal e nenhuma consulta de dados pessoais é pré-renderizada. Se a configuração estiver ausente, o tratamento de erro existente continua disponível em vez de aguardar uma sessão impossível.

## O que a oferta atual significa

O [guia oficial do Hosting](https://docs.expo.dev/eas/hosting/get-started/) diz que o serviço está disponível inclusive no plano Free. Em 12/09/2026, a [tabela oficial de preços — seção Hosting](https://expo.dev/pricing#host) informa para o Free: 100.000 requests/mês, 1.000.000 CPU-ms, 1 GB, 10 CPU-ms/request, 10 subrequests, 5 aliases, logs por 7 dias e deployments por 30 dias. A conta Free não gera excedentes pagos; estes limites são de **Hosting**, não de Build nem Update. Confira novamente a tabela antes de publicar, pois preços e cotas podem mudar.

Cada deployment é imutável e ganha URL HTTPS exclusiva `https://<subdominio>--<deployment-id>.expo.app/`. O primeiro deploy pede que o usuário escolha um subdomínio ainda disponível; por isso este documento não presume o nome nem a URL. A produção será `https://<subdominio>.expo.app/`. Um domínio próprio é opcional e pago, não necessário. Conforme a [documentação de deployments e aliases](https://docs.expo.dev/eas/hosting/deployments-and-aliases/), promover ou voltar uma versão apenas reposiciona o alias de produção enquanto o deployment ainda está retido.

## Publicação (Windows CMD no terminal do VS Code)

No GitHub Desktop, selecione **Current Branch → `codex/preparar-hospedagem-web-do-lote-b` → Fetch origin → Pull origin** (quando o botão estiver disponível). Depois abra o CMD integrado do VS Code **na pasta que contém `package.json`**.

Se `git` não for encontrado nesse CMD e o Git veio com GitHub Desktop, descubra a instalação existente e ajuste **somente o terminal atual**:

```cmd
for /d %G in ("%LOCALAPPDATA%\GitHubDesktop\app-*") do @if exist "%~G\resources\app\git\cmd\git.exe" set "PATH=%~G\resources\app\git\cmd;%PATH%"
git --version
```

O comando procura a versão `app-*` realmente instalada; não grave um caminho versionado no PATH permanente.

### 1. Atualizar, instalar e conferir identidade

Após o PR ser revisado, use a branch indicada no PR (não publique a `main` antiga):

```cmd
git fetch origin
git switch codex/preparar-hospedagem-web-do-lote-b
git pull --ff-only origin codex/preparar-hospedagem-web-do-lote-b
npm.cmd ci
npx.cmd --yes eas-cli@latest whoami
npx.cmd --yes eas-cli@latest project:info
npx.cmd expo config --type public
```

Confirme visualmente `gab12324`, `@gab12324/tcdf-study` e o projectId acima. Não execute `eas init`, pois o vínculo já existe.

### 2. Obter production, validar e exportar sem contaminar o resultado

```cmd
npm.cmd run test:build-env
npm.cmd run test:web-export
npm.cmd run export:web:production
```

O helper chama o entrypoint JavaScript do npm pelo Node para executar `eas env:pull --environment production` em um diretório temporário fora do projeto, sem tocar em `.env` ou `.env.local`. Ele chama também o entrypoint JavaScript local do Expo pelo Node; assim não tenta executar um arquivo `.cmd` como binário, não concatena argumentos e preserva caminhos com espaços/códigos de saída. Em seguida remove do subprocesso todas as variáveis `EXPO_PUBLIC_*` herdadas, injeta apenas URL e publishable key recém-obtidas, define `EXPO_NO_DOTENV=1`, reutiliza o validador, exporta e valida as rotas/assets. O temporário é apagado mesmo em erro. Os valores não são impressos.

Isso é deliberadamente diferente de `eas deploy --environment production`: `EXPO_PUBLIC_*` é incorporada ao JavaScript durante `expo export`, e selecionar ambiente somente no deploy não conserta um bundle já exportado. Nunca use no cliente `service_role`, `sb_secret_`, senha ou token administrativo. Não abra nem cole credenciais no chat. Os `.env*` locais continuam ignorados pelo Git.

### 3. Criar a prévia e registrar os identificadores reais

```cmd
npx.cmd --yes eas-cli@latest deploy
```

No primeiro uso, escolha no prompt um preview subdomain disponível. Copie da saída **a URL HTTPS da prévia e o deployment ID** para o registro da publicação. Não use `--prod` ainda. O comando envia o `dist` já validado; ele não gera APK e não precisa de servidor local.

Teste a prévia com o roteiro abaixo. Depois promova exatamente o mesmo ID, sem exportar novamente:

```cmd
npx.cmd --yes eas-cli@latest deploy:alias --prod --id=COLE_O_DEPLOYMENT_ID_TESTADO
```

A CLI informa a URL estável real. Não anuncie uma URL antes dessas duas saídas.

### Atualização futura e retorno

Para atualizar: sincronize a branch aprovada, execute `npm.cmd ci`, `npm.cmd run export:web:production`, `npx.cmd --yes eas-cli@latest deploy`, teste a nova URL e só então use `deploy:alias --prod --id=NOVO_ID`.

Para retornar, obtenha no painel Hosting o ID anterior (a prévia antiga também registra o ID) e, enquanto estiver nos 30 dias de retenção do Free:

```cmd
npx.cmd --yes eas-cli@latest deploy:alias --prod --id=ID_ANTERIOR
```

Não há automação em push e nenhuma contratação ou build Android faz parte deste procedimento.

## Supabase Auth depois de conhecer a URL

No painel Supabase do mesmo projeto, abra **Authentication > URL Configuration**:

1. defina **Site URL** como a URL HTTPS estável de produção realmente emitida;
2. adicione explicitamente a URL estável e, apenas durante a revisão, a URL HTTPS exata da prévia testada à lista de Redirect URLs;
3. preserve entradas Android necessárias (por exemplo, as baseadas no scheme existente) e não use curingas amplos;
4. depois da promoção, remova a prévia se não houver mais fluxo de confirmação sendo testado nela.

Login e logout por email/senha não redirecionam. Confirmação de cadastro por email pode depender da Site URL/allow-list gerada pelo Supabase. Este aplicativo **não** implementa recuperação de senha, callback de autenticação nem login social; `detectSessionInUrl` permanece `false`. Se a confirmação exigir retorno tratado dentro do app, registre isso como pendência em vez de anunciar suporte inexistente ou afrouxar as rotas protegidas.

## Matriz de validação manual da prévia

Execute com o servidor de desenvolvimento desligado:

1. Abra `/`, `/conta`, `/edital`, `/metas`, `/diagnostico`, `/dashboard`, `/plano`, `/registrar`, `/questoes`, `/revisoes`, `/simulados` e `/discursivas` diretamente e com F5. Sem sessão, as protegidas devem desviar conforme o Expo Router, sem revelar dados; conta/edital continuam acessíveis.
2. Teste também `/registrar?plannedBlockId=valor-inexistente` e uma URL inexistente. O parâmetro não pode quebrar a página, e a inexistente deve retornar a página 404 do output/provedor, não um rewrite cego.
3. Entre com a mesma conta do APK e confirme leitura dos registros remotos e da meta semanal. Grave um registro, recarregue e confirme a recuperação.
4. Pause/inicie o cronômetro, mude de página, retorne e confira seu estado. Faça logout, recarregue uma rota protegida e confirme acesso anônimo correto.
5. Entre com uma segunda conta e confirme isolamento por RLS (nenhum registro da primeira conta).
6. Em Diagnóstico, copie o diagnóstico. Em Conta, baixe o JSON e confira que o download não contém dados de outra conta. A exportação JSON ainda **não possui importação**.
7. Feche o processo Expo/Metro no notebook e repita abertura direta e F5 pela URL HTTPS hospedada.

Registros remotos reaparecem ao entrar na mesma conta porque usam o mesmo Supabase e RLS. Preferências locais do APK, de `localhost` e do domínio hospedado pertencem a armazenamentos distintos e não migram entre si. O acesso e a persistência remota no Supabase continuam exigindo internet; este lote não adiciona sincronização offline.

## Evidência local versus pendências do usuário

- Automatizável localmente: TypeScript, edital, testes de domínio/configuração, presença das páginas/destinos estáticos, busca limitada por formatos proibidos nos arquivos textuais publicados e exports Web/Android. Essa busca não é uma auditoria de segurança.
- Exportação não é publicação: gerar `dist` ou um bundle Android não prova Hosting, login nem acesso ao Supabase.
- O CI executa o fluxo controlado do helper em Linux e em `windows-latest`; isso verifica a estratégia real de subprocessos Node no Windows sem login Expo. Não comprova a configuração particular do computador do usuário.
- Interação real: URL/F5/404, autenticação, RLS, gravação, cronômetro, Clipboard e download exigem navegador na prévia.
- Dependente do usuário autenticado: escolher o subdomínio, publicar a prévia, registrar URL/ID, configurar URLs no Supabase, promover e eventualmente retornar.
