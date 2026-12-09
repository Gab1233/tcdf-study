// Acesso aos registros da v2 a partir das telas, com cache compartilhado e metas por conta.
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppState, Platform } from 'react-native';

import { activeContest } from '@/contests';
import {
  checkGoals,
  currentGoals,
  GOALS_KEY,
  goalsVersion,
  PLAN_GOALS,
  setGoals,
  subscribeGoals,
  type Goals,
} from '@/contests/goals';
import { openStore } from '@/data/v2/open-store';
import type { Store } from '@/data/v2/store';
import { useAuth } from '@/providers/auth-provider';

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.';

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { data: unknown; at: number }>();
let cacheOwner: string | null = null;
let cacheVersion = 0;
const cacheListeners = new Set<() => void>();

const subscribeCache = (l: () => void) => {
  cacheListeners.add(l);
  return () => {
    cacheListeners.delete(l);
  };
};
const getCacheVersion = () => cacheVersion;

/** Limpa o cache de leituras e notifica hooks ativos para recarregar. */
export function invalidateStoreCache() {
  cache.clear();
  cacheVersion += 1;
  cacheListeners.forEach((l) => l());
}

/** Conta cujas metas editadas já foram carregadas. */
let goalsLoadedFor: string | null = null;

function switchAccount(userId: string | null) {
  if (cacheOwner === userId) return;
  cacheOwner = userId;
  goalsLoadedFor = null;
  invalidateStoreCache();
  setGoals(PLAN_GOALS);
}

/** Registros do usuário conectado no concurso ativo, ou o motivo de não haver. */
export function useStore(): { store: Store | null; error: string | null } {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const value = useMemo(() => {
    if (!userId) return { store: null, error: 'Entre na sua conta para registrar.' };
    try {
      return { store: openStore(userId, activeContest.id, invalidateStoreCache), error: null };
    } catch (error) {
      return { store: null, error: messageOf(error) };
    }
  }, [userId]);
  const store = value.store;

  const syncGoals = useCallback(() => {
    if (!store || !userId) return;
    store.getSetting<unknown>(GOALS_KEY).then(
      (saved) => {
        if (cacheOwner !== userId) return;
        const goals = checkGoals(saved, activeContest.fases.length);
        setGoals(goals ?? PLAN_GOALS);
        goalsLoadedFor = userId;
      },
      () => {
        if (cacheOwner === userId) goalsLoadedFor = null;
      },
    );
  }, [store, userId]);

  useEffect(() => {
    switchAccount(userId);
    if (!store || !userId || goalsLoadedFor === userId) return;
    goalsLoadedFor = userId;
    syncGoals();
  }, [store, userId, syncGoals]);

  useEffect(() => {
    if (!store || !userId || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncGoals();
    });
    return () => sub.remove();
  }, [store, userId, syncGoals]);

  return value;
}

/** Muda quando as metas mudam (carregadas da conta ou editadas): serve de key para refazer a tela. */
export function useGoalsVersion(): number {
  return useSyncExternalStore(subscribeGoals, goalsVersion, goalsVersion);
}

/** Metas em vigor (as do plano ou as editadas em Mais › Metas e faixas). */
export function useGoals(): Goals {
  return useSyncExternalStore(subscribeGoals, currentGoals, currentGoals);
}

interface AsyncState<T> {
  scopedKey: string | null;
  data: T | undefined;
  error: string | null;
}

/**
 * Carrega dados assíncronos com cache em memória compartilhado entre abas.
 * Toda mutação via Store invalida o cache automaticamente; `reload()` força nova leitura e
 * `refreshIfStale()` só recarrega se o dado tiver mais de 60s ou não estiver em cache.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const { user } = useAuth();
  const version = useSyncExternalStore(subscribeCache, getCacheVersion, getCacheVersion);
  const scopedKey = key === null ? null : `${user?.id ?? ''}:${key}`;
  const cached = scopedKey
    ? (cache.get(scopedKey) as { data: T; at: number } | undefined)
    : undefined;

  const [state, setState] = useState<AsyncState<T>>({
    scopedKey: null,
    data: undefined,
    error: null,
  });
  const [tick, setTick] = useState(0);
  const start = useEffectEvent(() => load());
  const forceNext = useRef(false);

  useEffect(() => {
    if (scopedKey === null) return;
    const hit = cache.get(scopedKey) as { data: T; at: number } | undefined;
    if (hit && !forceNext.current) return;
    forceNext.current = false;
    let alive = true;
    start().then(
      (data) => {
        cache.set(scopedKey, { data, at: Date.now() });
        if (alive) setState({ scopedKey, data, error: null });
      },
      (error) => {
        if (alive) setState({ scopedKey, data: undefined, error: messageOf(error) });
      },
    );
    return () => {
      alive = false;
    };
  }, [scopedKey, version, tick]);

  const reload = useCallback(() => {
    if (scopedKey) cache.delete(scopedKey);
    forceNext.current = true;
    setTick((t) => t + 1);
  }, [scopedKey]);

  const refreshIfStale = useCallback(() => {
    if (!scopedKey) return;
    const hit = cache.get(scopedKey);
    if (!hit || Date.now() - hit.at >= CACHE_TTL_MS) {
      forceNext.current = true;
      setTick((t) => t + 1);
    }
  }, [scopedKey]);

  if (cached) {
    return { data: cached.data, error: null, loading: false, reload, refreshIfStale };
  }
  const current = scopedKey !== null && state.scopedKey === scopedKey;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: scopedKey !== null && !current,
    reload,
    refreshIfStale,
  };
}
