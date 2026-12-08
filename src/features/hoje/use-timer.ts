// Cronômetro da aba Hoje: lido e gravado em user_settings ("cronometro"), um por vez.
import { useFocusEffect } from 'expo-router';
import { useEffect, useState } from 'react';

import type { Store } from '@/data/v2/store';
import {
  parseTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  TIMER_KEY,
  type TimerState,
  type TimerTarget,
} from '@/domain/v2/timer';
import { messageOf, useAsync } from '@/features/registrar/use-store';

export function useTimer(store: Store | null) {
  const loaded = useAsync(store ? TIMER_KEY : null, () =>
    store ? store.getSetting<unknown>(TIMER_KEY) : Promise.resolve(null),
  );
  const { reload } = loaded;
  // Outro aparelho pode ter mexido: relê ao voltar para a aba.
  useFocusEffect(reload);

  // O que acabou de ser gravado aparece na hora; quando o banco responde, vale o do banco.
  const [override, setOverride] = useState<{ base: unknown; value: TimerState | null } | null>(
    null,
  );
  const timer =
    override && override.base === loaded.data ? override.value : parseTimer(loaded.data);

  const [now, setNow] = useState(() => Date.now());
  const running = Boolean(timer?.runningSince);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const [error, setError] = useState<string | null>(null);

  async function save(next: TimerState | null) {
    if (!store) return;
    setOverride({ base: loaded.data, value: next });
    setNow(Date.now());
    setError(null);
    try {
      await store.setSetting(TIMER_KEY, next);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      reload();
    }
  }

  return {
    timer,
    loading: loaded.loading,
    error: error ?? loaded.error,
    /** Relógio para a tela (atualiza a cada segundo enquanto corre). */
    now: new Date(Math.max(now, timer?.runningSince ? Date.parse(timer.runningSince) : 0)),
    start: (target: TimerTarget) => save(startTimer(target, new Date())),
    pause: () => timer && save(pauseTimer(timer, new Date())),
    resume: () => timer && save(resumeTimer(timer, new Date())),
    discard: () => save(null),
    /** Pausa e devolve o estado pausado (para levar os minutos ao Registrar). */
    stop: async () => {
      if (!timer) return null;
      const paused = pauseTimer(timer, new Date());
      await save(paused);
      return paused;
    },
  };
}
