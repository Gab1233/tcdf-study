import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

function getConfigurationError() {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY para habilitar sua conta.';
  }

  try {
    const parsedUrl = new URL(supabaseUrl);
    if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname.endsWith('.supabase.co')) {
      return 'EXPO_PUBLIC_SUPABASE_URL deve ser a URL HTTPS do projeto Supabase.';
    }
  } catch {
    return 'EXPO_PUBLIC_SUPABASE_URL não contém uma URL válida.';
  }

  if (!supabasePublishableKey.startsWith('sb_publishable_')) {
    return 'Use a publishable key do Supabase no cliente (sb_publishable_...), nunca uma chave secreta.';
  }

  return null;
}

export const supabaseConfigurationError = getConfigurationError();

// Static route rendering runs in Node, where SDK 57 evaluates route modules.
// The authenticated client belongs in the browser/native runtime, never in SSG.
const isStaticWebRendering = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase: SupabaseClient | null =
  supabaseConfigurationError || isStaticWebRendering
    ? null
    : createClient(supabaseUrl!, supabasePublishableKey!, {
        auth: {
          ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });
