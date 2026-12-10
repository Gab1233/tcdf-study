// Acesso aos registros da v2 a partir das telas, com as metas da conta conectada.
import { useFocusEffect } from 'expo-router';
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

import { failedLoad, type AsyncState } from './async-state';

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.';

/** Conta conectada e conta cujas metas editadas já foram carregadas. */
let goalsOwner: string | null = null;
let goalsLoadedFor: string | null = null;
/** Conta cujas metas estão sendo buscadas agora: várias telas pedem juntas ao voltar para o app. */
let goalsFetching: string | null = null;

/** Ao trocar de conta, volta às metas do plano até carregar as da conta nova. */
function switchAccount(userId: string | null) {
  if (goalsOwner === userId) return;
  goalsOwner = userId;
  goalsLoadedFor = null;
  setGoals(PLAN_GOALS);
}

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

  const syncGoals = useCallback(() => {
    if (!store || !userId || goalsFetching === userId) return;
    goalsFetching = userId;
    store
      .getSetting<unknown>(GOALS_KEY)
      .then(
        (saved) => {
          if (goalsOwner !== userId) return;
          const goals = checkGoals(saved, activeContest.fases.length);
          setGoals(goals ?? PLAN_GOALS);
          goalsLoadedFor = userId;
        },
        () => {
          if (goalsOwner === userId) goalsLoadedFor = null;
        },
      )
      .finally(() => {
        if (goalsFetching === userId) goalsFetching = null;
      });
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
        if (alive) setState((prev) => failedLoad(prev, key, messageOf(error)));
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

/**
 * Recarrega ao voltar para a tela. O primeiro foco é pulado: ao abrir a tela, o `useAsync` já
 * carregou, e recarregar junto repetia todas as consultas.
 */
export function useReloadOnFocus(reload: () => void) {
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return;
      }
      reload();
    }, [reload]),
  );
}
