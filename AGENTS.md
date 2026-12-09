# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Guia para agentes (Claude, Gemini e outros)

App de estudos pessoal em Expo SDK 57 + Expo Router + Supabase. Ele está sendo refeito do
concurso TCE-GO para o **CONFEF, cargo 412 Controlador** (banca Quadrix, prova em 07/03/2027).
As decisões e as etapas estão em [`docs/v2/PLANO.md`](docs/v2/PLANO.md): leia antes de mudar algo.

- A v2 é feita na branch `confef`. A `main` não muda sem aprovação do dono.
- Uma etapa do PLANO por vez, e cada uma só começa com o ok do dono.

## Estrutura

| Pasta | O que tem |
| --- | --- |
| `src/app` | Rotas (Expo Router). `(tabs)/` são as abas e `historico.tsx` é o histórico de registros. As rotas chamam `src/features`. |
| `src/features/<aba>/` | Telas da v2 por aba (`hoje`, `registrar`, `edital`, `progresso`, `mais`, `conta`): componentes e `logic.ts` com regras de texto, testado em `tests/`. |
| `src/ui` | Peças de tela da v2 (`kit.tsx`, `date-field.tsx`, `icons.tsx`, `auth-loading-screen.tsx`) e o tema por React Context (`theme.ts`, `palette.ts`, `scheme.ts`). |
| `src/contests/` | `index.ts` monta o concurso ativo (frentes, tópicos, itens, pontuação). Em `<id>/`: `edital-conteudo.txt` (fonte), `edital.json` (gerado), `contest.json` (frentes, ciclo, fases, pontuação). |
| `src/domain` | Regras sem interface (`v2/` para a v2 e `auth-initial-state.ts` para o boot de autenticação). |
| `src/data` | Acesso ao Supabase em `src/data/v2/` (`createStore`/`openStore` e paginação). |
| `supabase/migrations` | Banco. As tabelas e RPCs da v2 estão em `20261208001400_v2_registros.sql` e `20261209001500_v2_security_rpcs.sql`. |
| `scripts` | Verificadores (`check-*.mjs`, `validate-*.js`, `test-*.js`) e gerador do edital (`edital-to-json.mjs`). |
| `tests` | Testes com Vitest. Todo teste novo vai aqui. Mudança no banco: teste no PGlite como `tests/v2-migration.test.ts`. |

## Comandos

- `npm run check`: TypeScript, ESLint, Prettier, Vitest, integridade do pacote e verificadores de build/export Web. Rode antes de cada commit.
- `npm test`: só o Vitest. `npm run lint`: só o ESLint. `npm run format`: formata o código.
- `npm run contest:build` gera `edital.json` a partir do texto. `npm run contest:check` confere o pacote.
- `npm run export:check -- <arquivo>` confere uma exportação JSON (v1 ou v2) sem mostrar o conteúdo.
- `npm run update:android -- --message "..."`: envia atualização OTA pelo EAS Update para o canal
  `production` (só Android, com as variáveis do ambiente production do EAS). Só JS: mudança de
  pacote nativo pede APK novo com outra `version`.

## Regras

- Escreva em português do Brasil: telas, mensagens, documentos e commits.
- Antes de mudar o app (telas, banco, comportamento), descreva a mudança e espere a autorização do dono.
- Metas e números só com fonte nos documentos do plano (PDF de metas, manual A/B, guias). Se a
  fonte não existir, diga que falta em vez de estimar.
- Não mostre a numeração do edital (ex.: 18.2.3) nas telas.
- O repositório é **público**: nunca faça commit de exportações (`tcdf-study-export-*.json`), senhas
  ou chaves. O `.env` só leva valores públicos do cliente.
- Código novo:
  - é liberado no `.prettierignore` e passa no Prettier;
  - passa no ESLint sem erros nem avisos;
  - tem testes em `tests/`.
- Não apague tabelas nem dados do Supabase sem exportação conferida e ok do dono.
