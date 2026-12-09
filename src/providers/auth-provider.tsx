import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';

import { shouldInitiallyRestoreSession } from '@/domain/auth-initial-state';
import { supabase, supabaseConfigurationError } from '@/lib/supabase';

type AuthResult = { error: string | null; message: string | null };

type AuthContextValue = {
  configurationError: string | null;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function unavailableResult(): AuthResult {
  return {
    error: supabaseConfigurationError ?? 'O serviço de autenticação não está disponível.',
    message: null,
  };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(() =>
    shouldInitiallyRestoreSession({
      clientAvailable: Boolean(supabase),
      configurationError: supabaseConfigurationError,
      isStaticWebRendering: Platform.OS === 'web' && typeof window === 'undefined',
    }),
  );
  const [initializationError, setInitializationError] = useState<string | null>(null);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let isMounted = true;
    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (isMounted) {
        setSession(nextSession);
        setIsLoading(false);
      }
    });

    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        setSession(error ? null : data.session);
        setInitializationError(
          error ? 'Não foi possível restaurar a sessão. Tente novamente.' : null,
        );
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setSession(null);
        setInitializationError('Não foi possível restaurar a sessão. Verifique sua conexão.');
        setIsLoading(false);
      });

    const appStateSubscription =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (state) => {
            if (state === 'active') {
              client.auth.startAutoRefresh();
            } else {
              client.auth.stopAutoRefresh();
            }
          });

    if (Platform.OS !== 'web' && AppState.currentState === 'active') {
      client.auth.startAutoRefresh();
    }

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
      appStateSubscription?.remove();
      if (Platform.OS !== 'web') client.auth.stopAutoRefresh();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return unavailableResult();
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      return error
        ? { error: translateAuthError(error.message), message: null }
        : { error: null, message: 'Login realizado com sucesso.' };
    } catch {
      return {
        error: 'Não foi possível conectar ao serviço. Verifique sua conexão.',
        message: null,
      };
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return unavailableResult();
    try {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (error) return { error: translateAuthError(error.message), message: null };
      return data.session
        ? { error: null, message: 'Conta criada e login realizado com sucesso.' }
        : {
            error: null,
            message: 'Conta criada. Verifique seu email para confirmar o cadastro antes de entrar.',
          };
    } catch {
      return {
        error: 'Não foi possível conectar ao serviço. Verifique sua conexão.',
        message: null,
      };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return unavailableResult();
    try {
      const { error } = await supabase.auth.signOut();
      return error
        ? { error: translateAuthError(error.message), message: null }
        : { error: null, message: 'Você saiu da sua conta.' };
    } catch {
      return {
        error: 'Não foi possível conectar ao serviço. Verifique sua conexão.',
        message: null,
      };
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configurationError: supabaseConfigurationError ?? initializationError,
      isLoading,
      session,
      user: session?.user ?? null,
      signIn,
      signUp,
      signOut,
    }),
    [initializationError, isLoading, session, signIn, signOut, signUp],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return context;
}

function translateAuthError(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) return 'Email ou senha inválidos.';
  if (normalized.includes('email not confirmed')) return 'Confirme seu email antes de entrar.';
  if (normalized.includes('user already registered')) return 'Já existe uma conta com este email.';
  if (normalized.includes('password should be at least'))
    return 'A senha deve ter pelo menos 6 caracteres.';
  if (normalized.includes('valid email')) return 'Informe um endereço de email válido.';
  if (normalized.includes('rate limit'))
    return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  return 'Não foi possível concluir a autenticação. Tente novamente.';
}
