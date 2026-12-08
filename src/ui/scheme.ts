// Modo claro ou escuro, escolhido no botão do topo da aba Hoje e guardado no aparelho.
// Começa no claro. Não segue o tema do celular (pedido do dono).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { Scheme } from './theme';

export const SCHEME_KEY = 'tema';

export const parseScheme = (value: unknown): Scheme => (value === 'dark' ? 'dark' : 'light');

/** Na Web o valor sai na hora do localStorage (sem piscar claro antes do escuro). */
function readWeb(): Scheme | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') {
    return Platform.OS === 'web' ? 'light' : null;
  }
  return parseScheme(localStorage.getItem(SCHEME_KEY));
}

let chosen: Scheme | null = readWeb();
let loading = false;
const listeners = new Set<() => void>();

function publish(next: Scheme) {
  chosen = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const snapshot = () => chosen;

/** Modo escolhido; `null` enquanto o aparelho ainda não respondeu. */
export function useChosenScheme(): Scheme | null {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (chosen !== null || loading) return;
    loading = true;
    AsyncStorage.getItem(SCHEME_KEY).then(
      (v) => publish(parseScheme(v)),
      () => publish('light'),
    );
  }, []);
  return value;
}

/** Troca o modo e guarda no aparelho. */
export function setChosenScheme(next: Scheme) {
  publish(next);
  void AsyncStorage.setItem(SCHEME_KEY, next).catch(() => undefined);
}
