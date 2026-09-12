const requiredVariables = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];

const missing = requiredVariables.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`Configuração de build ausente: ${missing.join(', ')}.`);
  process.exitCode = 1;
  return;
}

let url;
try {
  url = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL.trim());
} catch {
  console.error('EXPO_PUBLIC_SUPABASE_URL não é uma URL válida.');
  process.exitCode = 1;
  return;
}

if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co')) {
  console.error('EXPO_PUBLIC_SUPABASE_URL deve usar HTTPS e o domínio supabase.co.');
  process.exitCode = 1;
  return;
}

if (!process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.trim().startsWith('sb_publishable_')) {
  console.error('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY deve ser uma chave pública sb_publishable_.');
  process.exitCode = 1;
  return;
}

console.log('Configuração pública do Supabase válida para o build.');
