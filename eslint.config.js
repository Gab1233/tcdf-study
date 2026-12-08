// https://docs.expo.dev/guides/using-eslint/
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

// Telas do app TCE-GO que serão refeitas na etapa 7 do PLANO. Até lá, as regras do React
// Compiler valem como aviso só nelas. Ao reescrever uma tela, tire-a desta lista.
const LEGACY_SCREENS = [
  'src/app/(tabs)/conta.tsx',
  'src/app/(tabs)/dashboard.tsx',
  'src/app/(tabs)/diagnostico.tsx',
  'src/app/(tabs)/index.tsx',
  'src/app/(tabs)/plano.tsx',
  'src/app/(tabs)/registrar.tsx',
  'src/app/discursivas.tsx',
  'src/app/metas.tsx',
  'src/app/questoes.tsx',
  'src/app/revisoes.tsx',
  'src/app/simulados.tsx',
  'src/hooks/use-official-catalog.ts',
];

module.exports = defineConfig([
  globalIgnores(['dist/*', '.expo/*', 'android/*', 'ios/*', 'supabase/*']),
  expoConfig,
  {
    files: ['scripts/**/*.js'],
    languageOptions: { globals: { __dirname: 'readonly', __filename: 'readonly' } },
  },
  {
    files: LEGACY_SCREENS,
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
  // O Prettier cuida da formatação; desliga as regras de estilo que brigariam com ele.
  prettierConfig,
]);
