# Supabase — Prompt 5, Lote B (autenticação)

Este lote implementa somente autenticação. Nenhuma tela grava disciplinas,
tópicos, estados, sessões, questões, revisões ou metas no banco.

## 1. Ações no painel Supabase

1. Abra o projeto no [Supabase Dashboard](https://supabase.com/dashboard).
2. Acesse **Authentication > Providers > Email**.
3. Mantenha **Enable Email provider** ativado.
4. Para o fluxo recomendado, mantenha **Confirm email** ativado e salve. O app
   informará que a confirmação é necessária quando o cadastro não criar sessão.
5. Acesse **Authentication > URL Configuration**.
6. Para testar na Web localmente, adicione `http://localhost:8081` em
   **Redirect URLs**. Defina o **Site URL** para a URL Web real quando houver
   deploy. Este lote não implementa deep link de confirmação dentro do Android;
   o link pode ser confirmado no navegador e, depois, o usuário entra no app.
7. Acesse **Project Settings > API Keys** e use somente a **Project URL** e a
   chave **Publishable** (`sb_publishable_...`). Nunca copie uma secret key,
   `service_role` ou senha do banco para o app.

## 2. Arquivo local do VS Code

Crie `.env.local` na raiz a partir de `.env.example`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUBSTITUA_PELA_SUA_CHAVE
```

O arquivo é ignorado pelo Git. Depois de alterar variáveis de ambiente, encerre
o Expo e inicie-o novamente com limpeza do cache. Sem esse arquivo, o projeto
continua compilando e a tela de conta mostra uma orientação de configuração.

## 3. Comandos no terminal

```bash
npm install
npx expo start --clear
```

Pressione `w` para Web. Para Android, pressione `a` com emulador configurado ou
leia o QR code pelo Expo Go compatível com o SDK 57.

## 4. Testes manuais

### Sem configuração

1. Inicie o app sem `.env.local`.
2. Abra **Conta**.
3. Confirme que o app não fecha, explica quais variáveis faltam e desabilita o
   envio do formulário.

### Cadastro, login e proteção

1. Com `.env.local` configurado, abra **Conta > Criar conta**.
2. Informe um email controlado por você e uma senha de pelo menos 6 caracteres.
3. Aguarde a confirmação exibida pelo app; não considere o cadastro concluído
   antes da resposta do Supabase.
4. Se a confirmação de email estiver ativa, abra a mensagem recebida e confirme
   o endereço; volte ao app e faça login.
5. Confirme que **Hoje**, **Registrar**, **Dashboard** e **Diagnóstico** aparecem
   somente com uma sessão autenticada. **Edital** permanece público.
6. Em **Conta**, confirme o email exibido e pressione **Sair da conta**. Confirme
   que as áreas pessoais deixam de aparecer.

### Restauração multiplataforma

1. Faça login no Android, feche completamente e reabra o app; confirme que a
   sessão foi restaurada.
2. Faça login na Web, atualize a página e feche/reabra o navegador; confirme que
   a sessão foi restaurada naquele navegador.
3. O Android usa `AsyncStorage`; a Web usa o armazenamento persistente padrão
   do `supabase-js`. Tokens nunca são registrados em logs pelo aplicativo.

Pare após estes testes. A persistência funcional de dados pessoais pertence ao
Lote C e ainda não foi implementada.
