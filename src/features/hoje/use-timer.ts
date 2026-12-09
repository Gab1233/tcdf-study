// Cronômetro: um por vez, gravado em user_settings ("cronometro"). Hoje e a faixa acima das abas
// usam o mesmo estado (timer-store), então pausar num lugar aparece no outro na hora.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { Store } from '@/data/v2/store';
import {
  parseTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  type TimerState,
  type TimerTarget,
} from '@/domain/v2/timer';
import { useAuth } from '@/providers/auth-provider';

import { refreshTimer, saveTimer, sharedTimer, subscribeTimer } from './timer-store';

function useTimerState(store: Store | null) {
  const { user } = useAuth();
  const owner = user?.id ?? null;
  const snap = useSyncExternalStore(subscribeTimer, sharedTimer, sharedTimer);
  const mine = snap.owner === owner;
  const timer = mine ? parseTimer(snap.data) : null;

  const [now, setNow] = useState(() => Date.now());
  const running = Boolean(timer?.runningSince);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const refresh = useCallback(() => {
    if (store) void refreshTimer(store, owner);
  }, [store, owner]);

  async function save(next: TimerState | null): Promise<boolean> {
    if (!store) return false;
    setNow(Date.now());
    return saveTimer(store, owner, next);
  }

  return {
    timer,
    loading: Boolean(store) && !(mine && snap.loaded),
    error: mine ? snap.error : null,
    refresh,
    /** Relógio para a tela (atualiza a cada segundo enquanto corre). */
    now: new Date(Math.max(now, timer?.runningSince ? Date.parse(timer.runningSince) : 0)),
    start: (target: TimerTarget) => save(startTimer(target, new Date())),
    pause: () => (timer ? save(pauseTimer(timer, new Date())) : Promise.resolve(false)),
    resume: () => (timer ? save(resumeTimer(timer, new Date())) : Promise.resolve(false)),
    discard: () => save(null),
    /** Pausa e devolve o estado pausado, ou null se falhar ao salvar no servidor. */
    stop: async () => {
      if (!timer) return null;
      const paused = pauseTimer(timer, new Date());
      const ok = await save(paused);
      return ok ? paused : null;
    },
  };
}

/** Na aba Hoje: relê ao voltar para a aba. */
export function useTimer(store: Store | null) {
  const t = useTimerState(store);
  useFocusEffect(t.refresh);
  return t;
}

/** Na faixa acima das abas: relê a cada troca de aba (`routeKey`). */
export function useTimerBar(store: Store | null, routeKey: string) {
  const t = useTimerState(store);
  const { refresh } = t;
  useEffect(() => {
    refresh();
  }, [refresh, routeKey]);
  return t;
}
