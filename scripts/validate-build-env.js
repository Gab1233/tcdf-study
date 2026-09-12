const REQUIRED_VARIABLES = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];

const PLACEHOLDER_MARKERS = [
  'example',
  'seu_project_ref',
  'substitua',
  'your_project',
  'your-project',
];

function validateBuildEnvironment(environment = process.env) {
  const missing = REQUIRED_VARIABLES.filter((name) => !environment[name]?.trim());
  if (missing.length > 0) {
    return `Configuração de build ausente: ${missing.join(', ')}.`;
  }

  const rawUrl = environment.EXPO_PUBLIC_SUPABASE_URL.trim();
  const publishableKey = environment.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.trim();
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return 'EXPO_PUBLIC_SUPABASE_URL não é uma URL válida.';
  }

  if (url.protocol !== 'https:') {
    return 'EXPO_PUBLIC_SUPABASE_URL deve usar HTTPS.';
  }
  if (url.username || url.password) {
    return 'EXPO_PUBLIC_SUPABASE_URL não pode conter credenciais embutidas.';
  }
  if (containsPlaceholder(rawUrl)) {
    return 'EXPO_PUBLIC_SUPABASE_URL ainda contém um valor de exemplo ou placeholder.';
  }
  if (!/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname)) {
    return 'EXPO_PUBLIC_SUPABASE_URL deve usar um subdomínio de projeto em supabase.co.';
  }

  if (/^(?:sb_secret_|service_role|eyJ)/i.test(publishableKey)) {
    return 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY contém um tipo de chave proibido para o cliente.';
  }
  if (!publishableKey.startsWith('sb_publishable_')) {
    return 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY deve usar o prefixo público sb_publishable_.';
  }
  if (publishableKey === 'sb_publishable_' || containsPlaceholder(publishableKey)) {
    return 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY está incompleta ou ainda contém um placeholder.';
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    return 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY contém caracteres incompatíveis com uma chave pública.';
  }

  return null;
}

function containsPlaceholder(value) {
  const normalized = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker));
}

if (require.main === module) {
  const error = validateBuildEnvironment();
  if (error) {
    console.error(error);
    process.exitCode = 1;
  } else {
    console.log('Formato local válido. Isso não comprova existência do projeto, vínculo entre URL e chave, acesso ao Supabase ou login funcional.');
  }
}

module.exports = { validateBuildEnvironment };
