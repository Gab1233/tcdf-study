// Cronômetro da aba Hoje: um por vez, guardado em user_settings para valer em qualquer aparelho.
// O tempo é contado pelo relógio (início e pausas), não por um contador que precisa ficar aberto.

/** O que está sendo cronometrado. */
export interface TimerTarget {
  /** Rótulo no cartão (ex.: "RLM" ou "AFO · Governança/Riscos · Relatórios"). */
  label: string;
  /** Frente para o Registrar já abrir escolhida; null quando são várias ou nenhuma. */
  frenteId: string | null;
  topicRef: string | null;
  /** Estudo extra, fora do roteiro do dia. */
  extra: boolean;
}

export interface TimerState extends TimerTarget {
  /** Identifica este cronômetro (instante do primeiro início). */
  id: string;
  /** Instante em que voltou a correr; null quando pausado. */
  runningSince: string | null;
  /** Tempo acumulado até a última pausa, em ms. */
  elapsedMs: number;
}

export const TIMER_KEY = 'cronometro';

/** Teto do registro de estudo (minutos). */
export const MAX_MINUTES = 1440;

export function startTimer(target: TimerTarget, now: Date): TimerState {
  const at = now.toISOString();
  return { ...target, id: at, runningSince: at, elapsedMs: 0 };
}

export function elapsedMs(state: TimerState, now: Date): number {
  const running = state.runningSince ? now.getTime() - Date.parse(state.runningSince) : 0;
  return state.elapsedMs + Math.max(0, running);
}

export function pauseTimer(state: TimerState, now: Date): TimerState {
  if (!state.runningSince) return state;
  return { ...state, runningSince: null, elapsedMs: elapsedMs(state, now) };
}

export function resumeTimer(state: TimerState, now: Date): TimerState {
  if (state.runningSince) return state;
  return { ...state, runningSince: now.toISOString() };
}

/** Minutos para o registro: arredonda; menos de 30 s dá 0; passa de 24 h fica em 1440. */
export function timerMinutes(state: TimerState, now: Date): number {
  return Math.min(MAX_MINUTES, Math.round(elapsedMs(state, now) / 60_000));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 10_690_000 ms → "02:58:10". */
export function clock(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

/** Confere o que veio do banco (pode ser de uma versão antiga ou estar corrompido). */
export function parseTimer(value: unknown): TimerState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const str = (x: unknown) => typeof x === 'string';
  const strOrNull = (x: unknown) => x === null || typeof x === 'string';
  if (
    !str(v.id) ||
    !str(v.label) ||
    !strOrNull(v.frenteId) ||
    !strOrNull(v.topicRef) ||
    typeof v.extra !== 'boolean' ||
    !strOrNull(v.runningSince) ||
    typeof v.elapsedMs !== 'number' ||
    !Number.isFinite(v.elapsedMs)
  ) {
    return null;
  }
  return {
    id: v.id as string,
    label: v.label as string,
    frenteId: v.frenteId as string | null,
    topicRef: v.topicRef as string | null,
    extra: v.extra,
    runningSince: v.runningSince as string | null,
    elapsedMs: v.elapsedMs,
  };
}
