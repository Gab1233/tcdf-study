// Modo claro ou escuro, escolhido no botão do topo da aba Hoje e guardado no aparelho.
// Começa no claro. Não segue o tema do celular (pedido do dono).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { parseScheme, type Scheme } from './palette';

export { parseScheme };

const SCHEME_KEY = 'tema';

// Na Web inicia em 'light' para bater com o HTML estático do SSG e ler o valor salvo após montar.
let chosen: Scheme | null = Platform.OS === 'web' ? 'light' : null;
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

/** Modo escolhido; `null` enquanto o aparelho ainda não respondeu no nativo. */
export function useChosenScheme(): Scheme | null {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (loading) return;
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
  loading = true;
  publish(next);
  void AsyncStorage.setItem(SCHEME_KEY, next).catch(() => undefined);
}
