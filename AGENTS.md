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
| `src/app` | Rotas (Expo Router). `(tabs)/` são as abas; as telas soltas viram seções na etapa 7. Nas telas da v2 a rota é fina e chama `src/features`. |
| `src/features/<aba>/` | Telas da v2 por aba (ex.: `registrar/`): componentes e um `logic.ts` só com regras de texto, testado em `tests/`. |
| `src/ui` | Peças de tela da v2 (`kit.tsx`, `date-field.tsx`, `icons.tsx`) e o tema (`theme.ts`: cores, fontes). |
| `src/contests/` | `index.ts` monta o concurso ativo (frentes, tópicos, itens, pontuação). Em `<id>/`: `edital-conteudo.txt` (fonte), `edital.json` (gerado), `contest.json` (frentes, ciclo, fases, pontuação). |
| `src/domain` | Regras sem interface. As da v2 ficam em `src/domain/v2/` (ex.: intervalos de revisão). |
| `src/data` | Acesso ao Supabase. A v2 usa só `src/data/v2/` (`createStore`/`openStore`); `repositories/` é do app TCE-GO. |
| `src/constants/design.ts` | Paleta e medidas das telas antigas (as da v2 usam `src/ui/theme.ts`). |
| `supabase/migrations` | Banco. As tabelas da v2 estão em `20261208001400_v2_registros.sql`; as anteriores são do TCE-GO. |
| `scripts` | Verificadores (`check-*.mjs`), gerador do edital e testes antigos (`test-*.js`). |
| `tests` | Testes com Vitest. Todo teste novo vai aqui. Mudança no banco: teste no PGlite como `tests/v2-migration.test.ts`. |

## Comandos

- `npm run check`: TypeScript, ESLint, Prettier, Vitest e os testes antigos. Rode antes de cada commit.
- `npm test`: só o Vitest. `npm run lint`: só o ESLint. `npm run format`: formata o código novo.
- `npm run contest:build` gera `edital.json` a partir do texto. `npm run contest:check` confere o pacote.
- `npm run export:check -- <arquivo>` confere uma exportação JSON sem mostrar o conteúdo.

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
  - passa no ESLint sem erros. Ao reescrever uma tela antiga, tire-a de `LEGACY_SCREENS` no `eslint.config.js`;
  - tem testes em `tests/`.
- Não apague tabelas nem dados do Supabase sem exportação conferida e ok do dono.
