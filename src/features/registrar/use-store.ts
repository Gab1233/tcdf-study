// Acesso aos registros da v2 a partir das telas.
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { activeContest } from '@/contests';
import {
  checkGoals,
  currentGoals,
  GOALS_KEY,
  goalsVersion,
  setGoals,
  subscribeGoals,
  type Goals,
} from '@/contests/goals';
import { openStore } from '@/data/v2/open-store';
import type { Store } from '@/data/v2/store';
import { useAuth } from '@/providers/auth-provider';

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.';

/** Registros do usuário conectado no concurso ativo, ou o motivo de não haver. */
export function useStore(): { store: Store | null; error: string | null } {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const value = useMemo(() => {
    if (!userId) return { store: null, error: 'Entre na sua conta para registrar.' };
    try {
      return { store: openStore(userId, activeContest.id), error: null };
    } catch (error) {
      return { store: null, error: messageOf(error) };
    }
  }, [userId]);
  const store = value.store;
  useEffect(() => {
    if (!store || !userId || goalsLoadedFor === userId) return;
    goalsLoadedFor = userId;
    store.getSetting<unknown>(GOALS_KEY).then(
      (saved) => {
        const goals = checkGoals(saved, activeContest.fases.length);
        if (goals) setGoals(goals);
      },
      () => {
        goalsLoadedFor = null;
      },
    );
  }, [store, userId]);
  return value;
}

/** Conta cujas metas editadas já foram carregadas (uma vez por sessão do app). */
let goalsLoadedFor: string | null = null;

/** Muda quando as metas mudam (carregadas da conta ou editadas): serve de key para refazer a tela. */
export function useGoalsVersion(): number {
  return useSyncExternalStore(subscribeGoals, goalsVersion, goalsVersion);
}

/** Metas em vigor (as do plano ou as editadas em Mais › Metas e faixas). */
export function useGoals(): Goals {
  return useSyncExternalStore(subscribeGoals, currentGoals, currentGoals);
}

interface AsyncState<T> {
  key: string | null;
  data: T | undefined;
  error: string | null;
}

/**
 * Carrega dados assíncronos. `key` descreve o que é carregado (ex.: `fila:${refs}`): quando muda,
 * carrega de novo e os dados antigos deixam de valer. `null` não carrega nada.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<AsyncState<T>>({ key: null, data: undefined, error: null });
  const [tick, setTick] = useState(0);
  const start = useEffectEvent(() => load());

  useEffect(() => {
    if (key === null) return;
    let alive = true;
    start().then(
      (data) => {
        if (alive) setState({ key, data, error: null });
      },
      (error) => {
        if (alive) setState({ key, data: undefined, error: messageOf(error) });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = key !== null && state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: key !== null && !current,
    reload,
  };
}
