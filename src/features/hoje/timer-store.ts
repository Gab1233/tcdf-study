// Cronômetro guardado num só lugar do app: a aba Hoje e a faixa acima das abas leem o mesmo
// estado. O banco (user_settings, "cronometro") continua sendo a fonte; aqui fica a última
// leitura ou gravação, por conta.
import type { Store } from '@/data/v2/store';
import { TIMER_KEY } from '@/domain/v2/timer';

export interface SharedTimer {
  /** Conta dona da leitura; outra conta não vê este cronômetro. */
  owner: string | null;
  /** Valor cru do banco (conferido com parseTimer por quem usa). */
  data: unknown;
  loaded: boolean;
  error: string | null;
}

let shared: SharedTimer = { owner: null, data: null, loaded: false, error: null };
const listeners = new Set<() => void>();
/** Cada gravação ou leitura nova invalida as leituras que ainda estão a caminho. */
let seq = 0;
let writeChain: Promise<unknown> = Promise.resolve();

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';

function update(next: SharedTimer) {
  shared = next;
  listeners.forEach((l) => l());
}

export function subscribeTimer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const sharedTimer = () => shared;

/** Relê do banco (outro aparelho pode ter mexido). Sem `owner`, vale a conta da última leitura. */
export async function refreshTimer(
  store: Store,
  owner: string | null = shared.owner,
): Promise<void> {
  const id = ++seq;
  try {
    const data = await store.getSetting<unknown>(TIMER_KEY);
    if (id === seq) update({ owner, data, loaded: true, error: null });
  } catch (e) {
    if (id === seq) {
      update({
        owner,
        data: shared.owner === owner ? shared.data : null,
        loaded: true,
        error: messageOf(e),
      });
    }
  }
}

/** Mostra na hora o que vai ser gravado, serializa escritas e relê no fim. Retorna false se falhar. */
export async function saveTimer(
  store: Store,
  owner: string | null,
  next: unknown,
): Promise<boolean> {
  const id = ++seq;
  update({ owner, data: next, loaded: true, error: null });
  const runWrite = async (): Promise<boolean> => {
    try {
      await store.setSetting(TIMER_KEY, next);
      if (id === seq) await refreshTimer(store, owner);
      return true;
    } catch (e) {
      const msg = messageOf(e);
      if (id === seq) {
        await refreshTimer(store, owner);
        update({ ...shared, error: msg });
      }
      return false;
    }
  };
  const pending = writeChain.then(runWrite, runWrite);
  writeChain = pending.catch(() => undefined);
  return pending;
}
